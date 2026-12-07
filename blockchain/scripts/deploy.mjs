import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { Contract, ContractFactory, JsonRpcProvider, Wallet, parseEther, toQuantity } from "ethers";

async function deploy() {
  const envPath = new URL("../../backend/.env", import.meta.url);
  const raw = await readFile(envPath, "utf8");
  const env = { ...parseEnv(raw), ...process.env };
  if (env.BLOCKCHAIN_RPC_URL !== "http://127.0.0.1:8545" || env.BLOCKCHAIN_CHAIN_ID !== "31337")
    throw Error();
  const provider = new JsonRpcProvider(env.BLOCKCHAIN_RPC_URL);
  try {
    if ((await provider.getNetwork()).chainId !== 31337n) throw Error();
    const writer = new Wallet(env.BLOCKCHAIN_PRIVATE_KEY);
    const artifact = JSON.parse(await readFile(new URL(
      "../artifacts/contracts/IntegrityRegistry.sol/IntegrityRegistry.json", import.meta.url)));
    const existing = env.BLOCKCHAIN_CONTRACT_ADDRESS;
    if (existing && (await provider.getCode(existing)) !== "0x") {
      const contract = new Contract(existing, artifact.abi, provider);
      if ((await contract.registrar()) !== writer.address) throw Error();
      console.log("Configured registry is already deployed at", existing);
      return;
    }
    await provider.send("hardhat_setBalance", [writer.address, toQuantity(parseEther("100"))]);
    const factory = new ContractFactory(artifact.abi, artifact.bytecode, await provider.getSigner(0));
    const registry = await factory.deploy(writer.address);
    await registry.waitForDeployment();
    const address = await registry.getAddress();
    const next = raw.replace(/^BLOCKCHAIN_CONTRACT_ADDRESS=.*$/m, "BLOCKCHAIN_CONTRACT_ADDRESS=" + address);
    if (next === raw && existing !== address) throw Error();
    await writeFile(envPath, next);
    console.log("Local registry deployed at", address);
  } finally { provider.destroy(); }
}
deploy().catch(() => { console.error("Deployment failed. Check local RPC, build artifacts and backend/.env."); process.exitCode = 1; });
