# Local integrity registry

`IntegrityRegistry` has one immutable registrar address. Deployment uses an unlocked local Hardhat development account to create the registry for a newly generated backend signer. Only public file UUID bytes, version, commitment, timestamp and registrar address reach the chain.

| Function | Behavior |
|---|---|
| `register(bytes16,uint64,bytes32)` | Registrar-only. Rejects empty identifiers and digests. Requires the next consecutive version, stores the digest and timestamp and emits `Registered`. |
| `verify(bytes16,uint64,bytes32)` | Returns true only for an existing entry with the same digest. |
| `latest`, `entries`, `registrar` | Read-only Solidity getters for version, commitment metadata and writer. |

The web3.py adapter checks the loopback RPC, chain ID 31337 and configured registrar. It signs the transaction locally and records its hash before sending. The backend waits up to 45 seconds for a successful receipt, checks the destination and verifies the commitment. Retrieval compares the configured chain and contract with the database row and queries the contract again.

`npm.cmd run node` suppresses Hardhat's development private-key banner. `npm.cmd run deploy` uses the local-only development balance method to fund the writer, then saves the deployed address to `backend/.env`. The compiler is pinned through npm and uses the local solc-js file.

The node is ephemeral and controlled by its operator. A fresh deployment after a reset cannot restore old commitments. The contract test uses its own in-process simulated network. The web3.py integration test submits to the separately running HTTP RPC.
