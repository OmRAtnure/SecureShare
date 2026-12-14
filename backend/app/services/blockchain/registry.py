import json
import logging
from pathlib import Path
import re
from time import monotonic, sleep

from eth_keys.constants import SECPK1_N
from requests.exceptions import RequestException
from web3 import Web3
from web3.exceptions import TransactionIndexingInProgress, TransactionNotFound, Web3RPCError

from app.core.config import ConfigurationError, blockchain_rpc, required

# These libraries include the endpoint (and therefore the Alchemy key) in debug output.
for logger in ("web3.providers.HTTPProvider", "web3._utils.http_session_manager.HTTPSessionManager",
               "urllib3.connectionpool"):
    logging.getLogger(logger).setLevel(logging.WARNING)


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
        key = required("BLOCKCHAIN_PRIVATE_KEY")
        if not re.fullmatch(r"(?:0x)?[0-9a-fA-F]{64}", key) or not 0 < int(key, 16) < SECPK1_N:
            raise ConfigurationError("Invalid blockchain signer")
        self.signer = self.web.eth.account.from_key(key)
        if self.chain_id == 11155111:
            if self.signer.address != address_setting("BLOCKCHAIN_REGISTRAR_ADDRESS"):
                raise ConfigurationError("Unexpected Sepolia registrar")
            self.confirmations, self.timeout, self.poll = 2, 180, 3
        else:
            self.confirmations, self.timeout, self.poll = 1, 45, 0.25
        abi = Path(__file__).with_name("IntegrityRegistry.abi.json")
        self.contract = self.web.eth.contract(address=self.address, abi=json.loads(abi.read_text(encoding="utf-8")))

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
        nonce = self.web.eth.get_transaction_count(self.signer.address, "pending")
        if self.chain_id == 11155111 and nonce != self.web.eth.get_transaction_count(self.signer.address, "latest"):
            raise ChainError("Sepolia signer already has a pending transaction")
        tx = fn.build_transaction({"from": self.signer.address, "chainId": self.chain_id, "nonce": nonce})
        if self.chain_id == 11155111:
            max_cost = tx["gas"] * (tx.get("maxFeePerGas") or tx["gasPrice"])
            if self.web.eth.get_balance(self.signer.address, "pending") < max_cost:
                raise ChainError("Insufficient Sepolia signer balance")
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
