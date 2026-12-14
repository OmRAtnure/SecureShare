import { setTimeout as sleep } from "node:timers/promises";
import { Contract, ContractFactory, Wallet, ZeroAddress, formatEther, getAddress,
  getCreateAddress, keccak256, parseEther, toQuantity } from "ethers";

function address(value) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value) || getAddress(value) === ZeroAddress) throw Error();
  return getAddress(value);
}

export function deploymentConfig(network, env) {
  const url = env.BLOCKCHAIN_RPC_URL;
  const id = env.BLOCKCHAIN_CHAIN_ID;
  if (network === "hardhat") {
    if (id !== "31337" || url !== "http://127.0.0.1:8545") throw Error();
  } else if (network === "sepolia") {
    if (id !== "11155111" || !/^https:\/\/eth-sepolia\.g\.alchemy\.com\/v2\/[A-Za-z0-9_-]+$/.test(url)) throw Error();
  } else throw Error();
  const writer = new Wallet(env.BLOCKCHAIN_PRIVATE_KEY);
  if (network === "sepolia" && address(env.BLOCKCHAIN_REGISTRAR_ADDRESS) !== writer.address) throw Error();
  const existing = env.BLOCKCHAIN_CONTRACT_ADDRESS;
  return { url, chainId: BigInt(id), writer, existing: existing && address(existing) };
}

// Poll directly. ethers waitForTransaction logs raw provider errors on failed reads.
async function confirmedReceipt(provider, hash) {
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const receipt = await provider.getTransactionReceipt(hash);
    if (receipt) {
      if (receipt.status !== 1) throw Error();
      if (await provider.getBlockNumber() >= receipt.blockNumber + 1 &&
          (await provider.getBlock(receipt.blockNumber))?.hash === receipt.blockHash) return receipt;
    }
    await sleep(3000);
  }
  throw Error();
}

export async function runDeployment(config, provider, artifact, checkOnly, recordIntent) {
  const { chainId, writer, existing } = config;
  const local = chainId === 31337n;
  async function checkNetwork() {
    if ((!local && chainId !== 11155111n) || BigInt(await provider.send("eth_chainId", [])) !== chainId)
      throw Error();
  }
  async function verify(target) {
    const contract = new Contract(target, artifact.abi, provider);
    if (await provider.getCode(target) === "0x" || await contract.registrar() !== writer.address) throw Error();
  }

  await checkNetwork();
  if (existing && (!local || await provider.getCode(existing) !== "0x")) {
    await verify(existing);
    console.log("Verified existing registry", existing);
    return;
  }
  if (local) {
    await provider.send("hardhat_setBalance", [writer.address, toQuantity(parseEther("100"))]);
    const factory = new ContractFactory(artifact.abi, artifact.bytecode, await provider.getSigner(0));
    const registry = await factory.deploy(writer.address);
    await registry.waitForDeployment();
    const target = await registry.getAddress();
    await verify(target);
    return target;
  }

  const from = writer.address;
  const factory = new ContractFactory(artifact.abi, artifact.bytecode);
  const { data } = await factory.getDeployTransaction(from);
  const nonce = await provider.getTransactionCount(from, "pending");
  if (nonce !== await provider.getTransactionCount(from, "latest")) throw Error();
  const target = getCreateAddress({ from, nonce });
  if (await provider.getCode(target) !== "0x") throw Error();
  const balance = await provider.getBalance(from);
  const gas = await provider.estimateGas({ from, data });
  const gasLimit = gas * 120n / 100n;
  const { maxFeePerGas, maxPriorityFeePerGas } = await provider.getFeeData();
  if (!maxFeePerGas || maxPriorityFeePerGas == null || gas <= 0n) throw Error();
  console.log("Sepolia chain", Number(chainId), "deployer and registrar", from);
  console.log("Balance", formatEther(balance), "Sepolia ETH. Estimated gas", gas.toString());
  console.log("Estimated cost at fee cap", formatEther(gas * maxFeePerGas),
    "Sepolia ETH. Buffered maximum", formatEther(gasLimit * maxFeePerGas), "Sepolia ETH.");
  if (balance < gasLimit * maxFeePerGas) throw Error();
  if (checkOnly) {
    console.log("Preflight passed. No transaction signed or sent.");
    return;
  }

  await checkNetwork();
  const raw = await writer.signTransaction({ chainId, type: 2, data, nonce, gasLimit, maxFeePerGas, maxPriorityFeePerGas });
  const hash = keccak256(raw);
  await recordIntent(target, hash);
  console.log("Expected deployment transaction", hash, "contract", target);
  if (await provider.send("eth_sendRawTransaction", [raw]) !== hash) throw Error();
  const receipt = await confirmedReceipt(provider, hash);
  if (receipt.hash !== hash || receipt.from !== from ||
      receipt.contractAddress !== target || receipt.to !== null) throw Error();
  await checkNetwork();
  await verify(target);
  return target;
}
