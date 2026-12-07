import json

from web3 import Web3

from app.core.config import BACKEND, ConfigurationError, local_rpc, required


class ChainError(RuntimeError):
    pass


class Registry:
    def __init__(self):
        self.web = Web3(Web3.HTTPProvider(local_rpc(), request_kwargs={"timeout": 10}))
        self.chain_id = 31337
        self.address = Web3.to_checksum_address(required("BLOCKCHAIN_CONTRACT_ADDRESS"))
        self.signer = self.web.eth.account.from_key(required("BLOCKCHAIN_PRIVATE_KEY"))
        artifact = BACKEND.parent / "blockchain/artifacts/contracts/IntegrityRegistry.sol/IntegrityRegistry.json"
        if not artifact.exists():
            raise ConfigurationError("Build the registry contract")
        self.contract = self.web.eth.contract(address=self.address, abi=json.loads(artifact.read_text())["abi"])

    def check(self):
        if self.web.eth.chain_id != self.chain_id or self.contract.functions.registrar().call() != self.signer.address:
            raise ChainError("Local registry configuration mismatch")

    def prepare(self, file_id, version, commitment):
        self.check()
        fn = self.contract.functions.register(file_id.bytes, version, bytes.fromhex(commitment))
        tx = fn.build_transaction({"from": self.signer.address, "chainId": self.chain_id,
                                   "nonce": self.web.eth.get_transaction_count(self.signer.address, "pending")})
        return self.signer.sign_transaction(tx)

    def send(self, signed):
        return self.web.eth.send_raw_transaction(signed.raw_transaction)

    def receipt(self, tx_hash):
        receipt = self.web.eth.wait_for_transaction_receipt(tx_hash, timeout=45, poll_latency=0.25)
        if receipt.status != 1 or receipt.to != self.address:
            raise ChainError("Registration transaction unsuccessful")
        return receipt.blockNumber

    def verify(self, file_id, version, commitment):
        self.check()
        return self.contract.functions.verify(file_id.bytes, version, bytes.fromhex(commitment)).call()
