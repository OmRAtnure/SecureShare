# SecureShare registry runbook

One backend process uses one network. Hardhat remains the default. The existing Solidity contract, ABI, signed manifest and database schema work on both networks. The registrar is immutable. Only that address can register a nonzero digest for the next consecutive version of a file. `verify` reads the stored commitment. File UUID bytes, version, digest, timestamp and writer are public on Sepolia. Use disposable files.

| PowerShell process setting | Profile read at startup | RPC | Required receipt |
|---|---|---|---|
| `hardhat` or unset | `backend\.env` | `http://127.0.0.1:8545`, chain 31337 | Inclusion, 45 s window, 250 ms polling |
| `sepolia` | `backend\.env.sepolia` | Ethereum Sepolia HTTPS through Alchemy, chain 11155111 | Inclusion plus one block, 180 s window, 3 s polling |

The receipt windows are polling limits. An in-flight RPC call can add latency. Two confirmations satisfy the application threshold. Later reorganizations remain possible. Only these chain and endpoint pairs are accepted. The backend checks the RPC chain, deployed code and registrar before pinning and signing. It checks the chain again before sending and when confirming. `/ready` reports `blockchain_registry` instead of `local_registry`. It also checks other dependencies, so it is unsuitable for blockchain-only preflight.

## Prepare Sepolia without broadcasting

Work from the repository root in a fresh PowerShell session without inherited `BLOCKCHAIN_*` overrides. The deployment CLI rejects conflicting overrides. The backend reads only the selected profile and gives Sepolia file entries precedence over inherited values. Keep the local node running and leave `backend\.env` untouched. The node's state disappears when the node stops.

```powershell
Set-Location E:\BE_final_year_Project
$env:SECURESHARE_NETWORK = 'sepolia'
if (-not (Test-Path -LiteralPath .\backend\.env.sepolia)) {
    Copy-Item -LiteralPath .\backend\sepolia.env.example -Destination .\backend\.env.sepolia
}
git check-ignore backend/.env.sepolia backend/.env.sepolia.deployment
code .\backend\.env.sepolia
```

Edit only the ignored file and save it. Avoid terminal commands that echo secrets or put them in shell history. Leave application settings blank for the contract phase. No database or provider credentials are needed for deployment.

| Variable | Value |
|---|---|
| `BLOCKCHAIN_RPC_URL` | `https://eth-sepolia.g.alchemy.com/v2/<ALCHEMY_API_KEY>` with the entire placeholder replaced locally |
| `BLOCKCHAIN_CHAIN_ID` | `11155111` |
| `BLOCKCHAIN_PRIVATE_KEY` | Dedicated funded Sepolia signer's private key, `0x` followed by 64 hexadecimal digits. Never use a Hardhat account or a wallet holding real funds. |
| `BLOCKCHAIN_REGISTRAR_ADDRESS` | The intended funded signer's independently verified public address, `0x` and 40 hexadecimal digits. The derived signer must match. |
| `BLOCKCHAIN_CONTRACT_ADDRESS` | Leave the single `BLOCKCHAIN_CONTRACT_ADDRESS=` line empty for first deployment. For reuse, enter a verified Sepolia registry address. |

Compile and run the read-only preflight after saving the file.

```powershell
npm.cmd --prefix blockchain run compile
if ($LASTEXITCODE -ne 0) { throw 'Compile failed' }
npm.cmd --prefix blockchain run check:sepolia
if ($LASTEXITCODE -ne 0) { throw 'Resolve the Sepolia preflight failure' }
```

Compare the public registrar with the funded account. Check chain ID 11155111, available balance, gas estimate, estimated cost at the current maximum fee per gas and the upper bound with 20% extra gas. Leave funds for future uploads. Pending signer transactions block deployment. An existing configured address triggers a code and registrar check instead of estimating a new deployment. Missing code at a configured Sepolia address fails closed. **Stop here until you choose to broadcast.**

## Manual broadcast

Run only after reviewing preflight. This command can spend Sepolia ETH. It repeats checks and recalculates fees, so the figures may change.

```powershell
Set-Location E:\BE_final_year_Project
$env:SECURESHARE_NETWORK = 'sepolia'
npm.cmd --prefix blockchain run deploy:sepolia
if ($LASTEXITCODE -ne 0) { throw 'Inspect deployment status before retrying' }
npm.cmd --prefix blockchain run check:sepolia
```

The dedicated wallet signs a chain-bound contract creation transaction locally and becomes the registrar. There is no funding RPC on Sepolia. The script records the expected public hash and address in ignored `backend\.env.sepolia.deployment` before sending. It waits for two confirmations, checks the receipt, canonical block, deployed code and registrar, then updates only `BLOCKCHAIN_CONTRACT_ADDRESS` in `backend\.env.sepolia`. Save the public hash, chain ID and address for future verification.

If a timeout, disconnect or file-write error occurs, **do not repeat the broadcast**. Keep the deployment record. Check that exact hash on Sepolia and compare the sender, successful status, confirmations and created address. After a confirmed success, restore just the verified address in the Sepolia profile and run `check:sepolia` to validate code and registrar. If the transaction is pending or its status is unknown, wait and reconcile the sender nonce. The exclusive deployment record blocks a second creation. Only archive that record for a new attempt after proving the previous attempt failed or could never be included. Never paste the profile into logs or chat.

## Switching profiles

Use one of these commands in the terminal that will start the backend. Environment changes affect new processes. Restart an existing backend for a switch. Do not stop Hardhat.

```powershell
# Sepolia
$env:SECURESHARE_NETWORK = 'sepolia'
```

```powershell
# Local Hardhat
$env:SECURESHARE_NETWORK = 'hardhat'
```

For a fresh local setup only, use `npm.cmd --prefix blockchain run node` in one terminal, then `npm.cmd --prefix blockchain run deploy` from another Hardhat terminal after compilation. The wrapper suppresses Hardhat's account banner. Local deployment reuses a matching registry or funds the development writer via `hardhat_setBalance` and deploys with an unlocked local account. The local address stays in `backend\.env`. A new chain cannot recover earlier commitments even if it reuses a contract address.

## Later isolated application test

Use an empty disposable Neon database with its own restricted role, separate Pinata project credentials and a dedicated Filebase IPFS bucket and bucket-scoped RPC token. Keep these settings solely in the Sepolia profile. Use the existing protected custody and JWT values from secure storage if required for this installation. Leave the original secrets unchanged. Do not run `init_env.py`, reset scripts or hosted test suites against existing resources. Follow the README's migration and single-worker startup steps only after confirming the isolated database target. Use a new account and dummy file. Verify the stored chain ID, address, hash, block, successful read-back, both pins and byte-for-byte download. The unchanged UI still labels the commitment Local Hardhat. Check the recorded chain ID and contract.

A file's saved chain and address must match before any registry verification RPC. A mismatch blocks retrieval with 409 and leaves the chain record untouched. The integrity details endpoint shows historical metadata. Switch back to the original profile and running chain to verify older files. There is no migration or automatic cross-chain lookup.

## Upload failures and retries

The hosted profile uses [Render demo safeguards](RENDER.md). Both hosted and local Sepolia writers now check for outstanding registrations in the same Neon database. A PostgreSQL transaction advisory lock protects the final check and insertion of the signed hash. An unresolved `SUBMITTING` record prevents subsequent registrations, including after restart. The signer must also have matching pending and latest nonces. Stop local Sepolia before hosted writes and keep to one active signer process. The checked-in backend ABI is verified against the Hardhat build in the contract test suite.

Run one API process with one worker per dedicated signer. The process lock serializes pending nonce selection through receipt confirmation. No other process should spend from that signer. The contract enforces consecutive versions. The database stores a unique transaction hash and one chain row per file before broadcast. The backend polls that same hash after a lost send reply. It does not sign a replacement. A successful receipt must match hash, sender, destination, depth and canonical block. A successful commitment read-back must also precede `CONFIRMED` and `COMPLETED`.

Use the same `Idempotency-Key` UUID on an HTTP retry. A duplicate returns 409 and the original file ID. A failure after pinning leaves `CLEANUP_PENDING`. A saved `SUBMITTING` hash can still be mined later. Reconcile it on the recorded chain before any new attempt. Never mark a file complete manually or retry an uncertain transaction with a new nonce. There is no background recovery worker. Follow the [replication recovery procedure](REPLICATION.md) for disposable uploads only.
