"""Offline registry tests. Only ephemeral signer material and stubbed RPC calls."""
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from eth_account import Account
from requests.exceptions import Timeout
from web3 import Web3
from web3.datastructures import AttributeDict
from web3.exceptions import TransactionNotFound

from app.core import config
from app.services.blockchain import registry
from app.services.blockchain.registry import ChainError, Registry

LOCAL = "http://127.0.0.1:8545"
SEPOLIA = "https://eth-sepolia.g.alchemy.com/v2/mock"
TX = b"\x11" * 32
HASH = Web3.to_hex(TX)


def configure(monkeypatch, network, chain, url):
    monkeypatch.setattr(config, "NETWORK", network)
    monkeypatch.setenv("BLOCKCHAIN_CHAIN_ID", str(chain))
    monkeypatch.setenv("BLOCKCHAIN_RPC_URL", url)


@pytest.mark.parametrize("network,chain,url", [
    ("hardhat", 1, LOCAL), ("hardhat", 137, LOCAL), ("hardhat", 31337, SEPOLIA),
    ("hardhat", 31337, "http://127.0.0.1:8545@other.test"),
    ("sepolia", 31337, SEPOLIA), ("sepolia", 11155111, LOCAL),
    ("sepolia", 11155111, SEPOLIA.replace("https:", "http:")),
    ("sepolia", 11155111, SEPOLIA.replace("sepolia", "mainnet")),
    ("sepolia", 11155111, SEPOLIA + "?redirect=1"),
])
def test_wrong_network(monkeypatch, network, chain, url):
    configure(monkeypatch, network, chain, url)
    with pytest.raises(config.ConfigurationError):
        config.blockchain_rpc()


@pytest.fixture
def settings(monkeypatch):
    configure(monkeypatch, "sepolia", 11155111, SEPOLIA)
    writer = Account.create()
    monkeypatch.setenv("BLOCKCHAIN_PRIVATE_KEY", Web3.to_hex(writer.key))
    monkeypatch.setenv("BLOCKCHAIN_REGISTRAR_ADDRESS", writer.address)
    monkeypatch.setenv("BLOCKCHAIN_CONTRACT_ADDRESS", Account.create().address)
    return writer


@pytest.mark.parametrize("name,value", [
    ("BLOCKCHAIN_CONTRACT_ADDRESS", ""), ("BLOCKCHAIN_CONTRACT_ADDRESS", "0x" + "0" * 40),
    ("BLOCKCHAIN_CONTRACT_ADDRESS", "0x1234"), ("BLOCKCHAIN_PRIVATE_KEY", "00" * 32),
    ("BLOCKCHAIN_PRIVATE_KEY", "ff" * 32), ("BLOCKCHAIN_REGISTRAR_ADDRESS", "0x" + "1" * 40),
])
def test_invalid_settings(settings, monkeypatch, name, value):
    monkeypatch.setenv(name, value)
    with pytest.raises(config.ConfigurationError):
        Registry()


def stub_rpc(r):
    eth = r.web.eth = MagicMock()
    eth.chain_id = r.chain_id
    eth.get_code.return_value = b"\x01"
    eth.get_transaction_count.return_value = 8
    eth.get_balance.return_value = 10**18
    r.contract = MagicMock()
    fn = r.contract.functions
    fn.registrar.return_value.call.return_value = r.signer.address
    fn.latest.return_value.call.return_value = 0
    fn.register.return_value.build_transaction.side_effect = lambda tx: {
        **tx, "gas": 100000, "gasPrice": 12, "to": r.address, "data": b"mock"}
    return eth


@pytest.mark.parametrize("network,chain,url", [("hardhat", 31337, LOCAL), ("sepolia", 11155111, SEPOLIA)])
def test_chain_bound_signature_and_pending_nonce(settings, monkeypatch, network, chain, url):
    configure(monkeypatch, network, chain, url)
    r = Registry()
    eth = stub_rpc(r)
    signed = r.prepare(uuid4(), 1, "77" * 32)
    assert (signed.v - 35) // 2 == chain
    assert Account.recover_transaction(signed.raw_transaction) == settings.address
    assert eth.get_transaction_count.call_args_list[0].args == (settings.address, "pending")
    r.contract.functions.latest.return_value.call.return_value = 1
    with pytest.raises(ChainError):
        r.prepare(uuid4(), 1, "88" * 32)
    eth.chain_id = 1
    with pytest.raises(ChainError):
        r.send(signed)
    eth.send_raw_transaction.assert_not_called()


@pytest.fixture
def remote(settings):
    r = Registry()
    eth = stub_rpc(r)
    eth.block_number = 21
    eth.get_block.return_value.hash = b"canonical"
    eth.get_transaction_receipt.return_value = AttributeDict({
        "transactionHash": TX, "status": 1, "to": r.address, "from": settings.address,
        "blockNumber": 20, "blockHash": b"canonical"})
    return r


def test_sepolia_pending_signer(remote):
    remote.web.eth.get_transaction_count.side_effect = [9, 8]
    with pytest.raises(ChainError, match="pending"):
        remote.prepare(uuid4(), 1, "77" * 32)
    remote.web.eth.send_raw_transaction.assert_not_called()


def test_sepolia_insufficient_balance(remote):
    remote.web.eth.get_balance.return_value = 0
    with pytest.raises(ChainError, match="balance"):
        remote.prepare(uuid4(), 1, "77" * 32)


def test_rpc_chain_code_and_registrar_checks(remote):
    eth = remote.web.eth
    eth.chain_id = 31337
    with pytest.raises(ChainError):
        remote.verify(uuid4(), 1, "77" * 32)
    eth.get_code.assert_not_called()
    eth.chain_id = 11155111
    eth.get_code.return_value = b""
    with pytest.raises(ChainError):
        remote.check()
    eth.get_code.return_value = b"\x01"
    remote.contract.functions.registrar.return_value.call.return_value = Account.create().address
    with pytest.raises(ChainError):
        remote.check()


@pytest.mark.parametrize("field,value", [("status", 0), ("to", None), ("from", None), ("transactionHash", b"wrong")])
def test_invalid_receipt(remote, field, value):
    get = remote.web.eth.get_transaction_receipt
    get.return_value = AttributeDict({**get.return_value, field: value})
    with pytest.raises(ChainError):
        remote.receipt(HASH)


@pytest.mark.parametrize("reorg", [False, True])
def test_insufficient_depth_or_reorg_times_out(remote, monkeypatch, reorg):
    eth = remote.web.eth
    if reorg:
        eth.get_block.return_value.hash = b"orphan"
    else:
        eth.block_number = 20
    monkeypatch.setattr(registry, "monotonic", iter([0, 1, 2, 181]).__next__)
    monkeypatch.setattr(registry, "sleep", lambda _: None)
    with pytest.raises(ChainError, match="unconfirmed"):
        remote.receipt(HASH)


def test_lost_response_polls_original_hash_only(remote, monkeypatch):
    eth = remote.web.eth
    monkeypatch.setattr(registry, "sleep", lambda _: None)
    eth.send_raw_transaction.side_effect = Timeout()
    eth.get_transaction_receipt.side_effect = [
        TransactionNotFound("pending"), Timeout(), eth.get_transaction_receipt.return_value]
    signed = MagicMock(hash=TX)
    remote.send(signed)
    assert remote.receipt(HASH) == 20
    eth.send_raw_transaction.assert_called_once()
    assert [c.args for c in eth.get_transaction_receipt.call_args_list] == [(HASH,)] * 3
    eth.send_raw_transaction.side_effect = None
    eth.send_raw_transaction.return_value = b"other"
    with pytest.raises(ChainError):
        remote.send(signed)
