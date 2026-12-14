import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import hre from "hardhat";
import { BrowserProvider, Interface, Transaction, Wallet, ZeroAddress, getCreateAddress } from "ethers";
import { deploymentConfig, runDeployment } from "../scripts/deployment.mjs";

const artifact = JSON.parse(await readFile(new URL(
  "../artifacts/contracts/IntegrityRegistry.sol/IntegrityRegistry.json", import.meta.url)));
const writer = Wallet.createRandom();
const profile = {
  BLOCKCHAIN_CHAIN_ID: "11155111", BLOCKCHAIN_RPC_URL: "https://eth-sepolia.g.alchemy.com/v2/mock",
  BLOCKCHAIN_PRIVATE_KEY: writer.privateKey, BLOCKCHAIN_REGISTRAR_ADDRESS: writer.address,
  BLOCKCHAIN_CONTRACT_ADDRESS: ""
};
const config = deploymentConfig("sepolia", profile);

function simulated() {
  const target = getCreateAddress({ from: writer.address, nonce: 7 });
  const calls = [];
  const provider = {
    async send(method, params) {
      calls.push(method);
      if (method === "eth_chainId") return "0xaa36a7";
      assert.equal(method, "eth_sendRawTransaction");
      const tx = Transaction.from(params[0]);
      assert.equal(tx.chainId, 11155111n);
      assert.equal(tx.from, writer.address);
      assert.equal(tx.nonce, 7);
      assert.equal(tx.gasLimit, 120000n);
      assert.ok(tx.data.startsWith(artifact.bytecode) && tx.data.endsWith(writer.address.slice(2).toLowerCase()));
      return tx.hash;
    },
    getTransactionCount: async () => 7,
    getCode: async () => calls.includes("eth_sendRawTransaction") ? "0x01" : "0x",
    getBalance: async () => 100000000n,
    estimateGas: async () => 100000n,
    getFeeData: async () => ({ maxFeePerGas: 100n, maxPriorityFeePerGas: 2n }),
    getTransactionReceipt: async hash => ({ status: 1, hash, from: writer.address, to: null,
      contractAddress: target, blockNumber: 42, blockHash: "block" }),
    getBlockNumber: async () => 43,
    getBlock: async () => ({ hash: "block" }),
    call: async () => new Interface(artifact.abi).encodeFunctionResult("registrar", [writer.address])
  };
  return { provider, target, calls };
}

test("only the matching network, endpoint, registrar and valid addresses are allowed", () => {
  for (const override of [
    { BLOCKCHAIN_CHAIN_ID: "1" }, { BLOCKCHAIN_CHAIN_ID: "31337" },
    { BLOCKCHAIN_RPC_URL: "https://eth-mainnet.g.alchemy.com/v2/mock" },
    { BLOCKCHAIN_RPC_URL: "http://eth-sepolia.g.alchemy.com/v2/mock" },
    { BLOCKCHAIN_CONTRACT_ADDRESS: ZeroAddress }, { BLOCKCHAIN_CONTRACT_ADDRESS: "malformed" },
    { BLOCKCHAIN_REGISTRAR_ADDRESS: Wallet.createRandom().address }
  ]) assert.throws(() => deploymentConfig("sepolia", { ...profile, ...override }));
  assert.throws(() => deploymentConfig("hardhat", profile));
  assert.throws(() => deploymentConfig("mainnet", profile));
});

test("Sepolia preflight does not sign, send, fund or record a deployment", async t => {
  t.mock.method(console, "log", () => {});
  const { provider, calls } = simulated();
  const sign = t.mock.method(config.writer, "signTransaction", () => assert.fail());
  await runDeployment(config, provider, artifact, true, assert.fail);
  assert.equal(sign.mock.callCount(), 0);
  assert.deepEqual(calls, ["eth_chainId"]);
});

test("Sepolia refuses wrong RPC, pending nonce, insufficient balance and missing existing code", async t => {
  t.mock.method(console, "log", () => {});
  for (const override of [
    { send: async () => "0x1" }, { getBalance: async () => 11999999n },
    { getTransactionCount: async (_, tag) => tag === "pending" ? 8 : 7 }
  ]) {
    const { provider, calls } = simulated();
    await assert.rejects(runDeployment(config, { ...provider, ...override }, artifact, false, assert.fail));
    assert.ok(!calls.includes("eth_sendRawTransaction"));
  }
  const { provider, target, calls } = simulated();
  await assert.rejects(runDeployment({ ...config, existing: target }, provider, artifact, false, assert.fail));
  assert.deepEqual(calls, ["eth_chainId"]);
});

test("simulated Sepolia deployment records intent before sending and verifies registrar and receipt", async t => {
  t.mock.method(console, "log", () => {});
  const { provider, calls, target } = simulated();
  const result = await runDeployment(config, provider, artifact, false, async (address, hash) => {
    assert.equal(address, target);
    assert.match(hash, /^0x[0-9a-f]{64}$/);
    calls.push("record");
  });
  assert.equal(result, target);
  assert.deepEqual(calls, ["eth_chainId", "eth_chainId", "record", "eth_sendRawTransaction", "eth_chainId"]);
  provider.call = async () => new Interface(artifact.abi).encodeFunctionResult("registrar", [ZeroAddress]);
  await assert.rejects(runDeployment({ ...config, existing: target }, provider, artifact, false, assert.fail));
});

test("blocked intent and reverted deployment fail closed", async t => {
  t.mock.method(console, "log", () => {});
  const { provider, calls } = simulated();
  await assert.rejects(runDeployment(config, provider, artifact, false, () => { throw Error(); }));
  assert.ok(!calls.includes("eth_sendRawTransaction"));
  provider.getTransactionReceipt = async () => ({ status: 0 });
  await assert.rejects(runDeployment(config, provider, artifact, false, () => {}));
});

test("local deployment and reuse work on a disposable Hardhat network", async t => {
  t.mock.method(console, "log", () => {});
  const connection = await hre.network.create("hardhatMainnet");
  const provider = new BrowserProvider(connection.provider, undefined, { cacheTimeout: -1 });
  try {
    const local = deploymentConfig("hardhat", { ...profile, BLOCKCHAIN_CHAIN_ID: "31337",
      BLOCKCHAIN_RPC_URL: "http://127.0.0.1:8545" });
    const existing = await runDeployment(local, provider, artifact, false, assert.fail);
    assert.ok(existing);
    assert.equal(await runDeployment({ ...local, existing }, provider, artifact, false, assert.fail), undefined);
  } finally {
    provider.destroy();
    await connection.close();
  }
});
