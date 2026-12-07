import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Hardhat prints development private keys on startup. Discard its output.
const cli = fileURLToPath(new URL("../node_modules/hardhat/dist/src/cli.js", import.meta.url));
const child = spawn(process.execPath, [cli, "node", "--hostname", "127.0.0.1", "--port", "8545"], {
  cwd: fileURLToPath(new URL("../", import.meta.url)), stdio: "ignore", windowsHide: true
});
console.log("Starting local Hardhat RPC on 127.0.0.1:8545. Ctrl+C stops the node.");
process.on("SIGINT", () => child.kill());
process.on("SIGTERM", () => child.kill());
child.on("exit", code => process.exit(code ?? 0));
child.on("error", () => { console.error("Could not start Hardhat."); process.exit(1); });
