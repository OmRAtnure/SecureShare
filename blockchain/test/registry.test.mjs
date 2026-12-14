import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import hre from "hardhat";
import { BrowserProvider, ContractFactory, randomBytes, hexlify } from "ethers";

test("local registry enforces writer and sequential immutable versions", async () => {
  const connection = await hre.network.create("hardhatMainnet");
  try {
    const provider = new BrowserProvider(connection.provider);
    const owner = await provider.getSigner(0);
    const other = await provider.getSigner(1);
    const { abi, bytecode } = JSON.parse(await readFile(new URL(
      "../artifacts/contracts/IntegrityRegistry.sol/IntegrityRegistry.json", import.meta.url)));
    const packaged = JSON.parse(await readFile(new URL(
      "../../backend/app/services/blockchain/IntegrityRegistry.abi.json", import.meta.url)));
    assert.deepEqual(packaged, abi, "Refresh the backend ABI after changing the contract");
    const registry = await new ContractFactory(abi, bytecode, owner).deploy(await owner.getAddress());
    await registry.waitForDeployment();
    const file = hexlify(randomBytes(16)), hash = hexlify(randomBytes(32)), next = hexlify(randomBytes(32));
    assert.equal(await registry.verify(file, 0, hash), false);
    await assert.rejects(registry.connect(other).register(file, 1, hash));
    const receipt = await (await registry.register(file, 1, hash)).wait();
    assert.equal(registry.interface.parseLog(receipt.logs[0]).name, "Registered");
    assert.equal(await registry.verify(file, 1, hash), true);
    assert.equal(await registry.verify(file, 1, next), false);
    await assert.rejects(registry.register(file, 1, next));
    await assert.rejects(registry.register(file, 3, next));
    await (await registry.register(file, 2, next)).wait();
    assert.equal(await registry.verify(file, 1, hash), true);
    assert.equal(await registry.verify(file, 2, next), true);
  } finally { await connection.close(); }
});
