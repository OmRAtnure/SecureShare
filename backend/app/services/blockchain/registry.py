import json
import re
from time import monotonic, sleep

from requests.exceptions import RequestException
from web3 import Web3
from web3.exceptions import TransactionIndexingInProgress, TransactionNotFound, Web3RPCError

from app.core.config import BACKEND, ConfigurationError, blockchain_rpc, required


class ChainError(RuntimeError):
    pass


def address_setting(name):
    value = required(name)
    if (not re.fullmatch(r"0x[0-9a-fA-F]{40}", value) or not int(value, 16)
            or (value[2:] != value[2:].lower() and value[2:] != value[2:].upper()
                and not Web3.is_checksum_address(value))):
        raise ConfigurationError(f"Invalid {name}")
    return Web3.to_checksum_address(value)


class Registry:
    def __init__(self):
        self.chain_id, url = blockchain_rpc()
        self.web = Web3(Web3.HTTPProvider(url, request_kwargs={"timeout": 10, "allow_redirects": False},
                                          exception_retry_configuration=None))
        self.address = address_setting("BLOCKCHAIN_CONTRACT_ADDRESS")
        try:
            self.signer = self.web.eth.account.from_key(required("BLOCKCHAIN_PRIVATE_KEY"))
        except (ValueError, OverflowError):
            raise ConfigurationError("Invalid blockchain signer") from None
        if self.chain_id == 11155111:
            if self.signer.address != address_setting("BLOCKCHAIN_REGISTRAR_ADDRESS"):
                raise ConfigurationError("Unexpected Sepolia registrar")
            self.confirmations, self.timeout, self.poll = 2, 180, 3
        else:
            self.confirmations, self.timeout, self.poll = 1, 45, 0.25
        artifact = BACKEND.parent / "blockchain/artifacts/contracts/IntegrityRegistry.sol/IntegrityRegistry.json"
        if not artifact.exists():
            raise ConfigurationError("Build the registry contract")
        self.contract = self.web.eth.contract(address=self.address, abi=json.loads(artifact.read_text())["abi"])

    def check_network(self):
        if self.web.eth.chain_id != self.chain_id:
            raise ChainError("RPC chain ID mismatch")

    def check(self):
        self.check_network()
        if (not self.web.eth.get_code(self.address)
                or self.contract.functions.registrar().call() != self.signer.address):
            raise ChainError("Registry configuration mismatch")

    def prepare(self, file_id, version, commitment):
        self.check()
        if self.contract.functions.latest(file_id.bytes).call() + 1 != version:
            raise ChainError("Unexpected commitment version")
        fn = self.contract.functions.register(file_id.bytes, version, bytes.fromhex(commitment))
        tx = fn.build_transaction({"from": self.signer.address, "chainId": self.chain_id,
                                   "nonce": self.web.eth.get_transaction_count(self.signer.address, "pending")})
        return self.signer.sign_transaction(tx)

    def send(self, signed):
        self.check_network()
        try:
            tx_hash = self.web.eth.send_raw_transaction(signed.raw_transaction)
        except (RequestException, Web3RPCError):
            # A lost reply or "already known" can still mean acceptance. The caller
            # polls only the previously persisted hash, without signing a replacement.
            return
        if tx_hash != signed.hash:
            raise ChainError("Unexpected transaction hash")

    def receipt(self, tx_hash):
        self.check_network()
        deadline = monotonic() + self.timeout
        while monotonic() < deadline:
            try:
                receipt = self.web.eth.get_transaction_receipt(tx_hash)
                if (receipt.status != 1 or receipt.to != self.address or receipt["from"] != self.signer.address
                        or Web3.to_hex(receipt.transactionHash) != tx_hash):
                    raise ChainError("Registration transaction unsuccessful")
                if (self.web.eth.block_number >= receipt.blockNumber + self.confirmations - 1
                        and self.web.eth.get_block(receipt.blockNumber).hash == receipt.blockHash):
                    self.check_network()
                    return receipt.blockNumber
            except (TransactionNotFound, TransactionIndexingInProgress, RequestException):
                pass
            sleep(min(self.poll, max(0, deadline - monotonic())))
        raise ChainError("Registration receipt unconfirmed")

    def verify(self, file_id, version, commitment):
        self.check()
        return self.contract.functions.verify(file_id.bytes, version, bytes.fromhex(commitment)).call()
