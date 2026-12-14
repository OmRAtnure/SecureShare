import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { FetchRequest, JsonRpcProvider } from "ethers";
import { deploymentConfig, runDeployment } from "./deployment.mjs";

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && !["--check-sepolia", "--deploy-sepolia"].includes(args[0])))
    throw Error();
  const network = args.length ? "sepolia" : "hardhat";
  if (process.env.SECURESHARE_NETWORK && process.env.SECURESHARE_NETWORK !== network)
    throw Error();
  const envPath = new URL(network === "sepolia" ? "../../backend/.env.sepolia" : "../../backend/.env", import.meta.url);
  const raw = await readFile(envPath, "utf8");
  const env = parseEnv(raw);
  for (const [name, value] of Object.entries(process.env)) {
    if (name.startsWith("BLOCKCHAIN_") && env[name] !== value) throw Error();
  }
  const config = deploymentConfig(network, env);
  const intentPath = new URL(".env.sepolia.deployment", envPath);
  if (network === "sepolia" && !config.existing && existsSync(intentPath)) {
    console.error("Check the transaction in backend/.env.sepolia.deployment before continuing.");
    throw Error();
  }
  const artifact = JSON.parse(await readFile(new URL(
    "../artifacts/contracts/IntegrityRegistry.sol/IntegrityRegistry.json", import.meta.url)));
  const request = new FetchRequest(config.url);
  request.timeout = 15000;
  request.retryFunc = () => false;
  const fetch = request.getUrlFunc;
  request.getUrlFunc = async (...args) => {
    const reply = await fetch(...args);
    if (reply.statusCode >= 300 && reply.statusCode < 400) throw Error();
    return reply;
  };
  // Explicit eth_chainId checks in runDeployment avoid unbounded network detection retries.
  const provider = new JsonRpcProvider(request, Number(config.chainId), { staticNetwork: true, cacheTimeout: -1 });
  try {
    const field = /^BLOCKCHAIN_CONTRACT_ADDRESS=.*$/gm;
    if (raw.match(field)?.length !== 1) throw Error();
    const recordIntent = async (address, hash) => {
      // Exclusive creation also prevents a second invocation after an ambiguous broadcast.
      await writeFile(intentPath, JSON.stringify({ address, hash }), { flag: "wx" });
    };
    const address = await runDeployment(config, provider, artifact, args[0] === "--check-sepolia", recordIntent);
    if (address) {
      console.log("Verified deployed registry", address);
      if (await readFile(envPath, "utf8") !== raw) throw Error();
      await writeFile(envPath, raw.replace(field, "BLOCKCHAIN_CONTRACT_ADDRESS=" + address));
    }
  } finally { provider.destroy(); }
}

main().catch(() => {
  console.error("Registry operation failed. Check the selected profile, RPC, signer, funds and build. Reconcile any saved deployment before retrying.");
  process.exitCode = 1;
});
