# SecureShare on Render Free

This is the manual procedure for a limited student demonstration. No hosted service has been created. The existing Ethereum Sepolia contract and Neon revision `0004_permission_levels` are already in use. The [Linux test results](TESTING.md#render-preparation-14-december-2026) include a clean pip build, live read-only readiness, resource limits and a 25 MiB boundary check.

## Dashboard settings

Use Render's native Python runtime. The API uses only the checked-in ABI, with no deployment bytecode, Node, Solidity compiler or Hardhat process. Linux wheels avoid a custom compiler toolchain. Docker would add another runtime image to maintain without solving a packaging requirement here.

| Field | Value |
|---|---|
| Service | Web Service |
| Source | The authorized repository and branch containing these commits |
| Root Directory | `backend` |
| Language | Python 3 |
| Instance | Free, one instance |
| Build Command | `python -m pip install --only-binary=:all: -r requirements.lock && python -m pip check` |
| Start Command | `python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT" --workers 1 --no-access-log` |
| Health Check Path | `/health` |
| Auto-Deploy | Off for manual signer handoff |
| Pre-deploy command | Leave empty |

Render provides `PORT` and sets `RENDER=true`. That flag enables the demo limits and skips all local dotenv files. The app refuses to select Hardhat in this mode. [Render FastAPI guide](https://render.com/docs/deploy-fastapi), [Python selection](https://render.com/docs/python-version), [built-in variables](https://render.com/docs/environment-variables) and [health checks](https://render.com/docs/health-checks).

## Environment

In **Environment**, add the following values. Use the dashboard's protected variables for all credentials. Transfer existing values from the ignored Sepolia profile privately. Never commit a populated file, paste secrets into commands, or use frontend `VITE_*` variables for backend settings. Do not use the dashboard's Generate button for existing keys.

| Variable | Setting |
|---|---|
| `PYTHON_VERSION` | `3.12.16` |
| `SECURESHARE_NETWORK` | `sepolia` |
| `DATABASE_URL` | Existing isolated Neon PostgreSQL direct TLS URL, including `sslmode=require` or `verify-full` |
| `BLOCKCHAIN_RPC_URL` | Existing Ethereum Sepolia Alchemy HTTPS URL including its API key |
| `BLOCKCHAIN_CHAIN_ID` | `11155111` |
| `BLOCKCHAIN_PRIVATE_KEY` | Existing dedicated funded Sepolia signer |
| `BLOCKCHAIN_REGISTRAR_ADDRESS` | Existing signer's public address |
| `BLOCKCHAIN_CONTRACT_ADDRESS` | Existing deployed IntegrityRegistry address |
| `PINATA_JWT` | Existing Pinata JWT |
| `PINATA_GATEWAY_URL` | Existing dedicated gateway origin |
| `PINATA_GATEWAY_TOKEN` | Existing token if required, otherwise omit |
| `FILEBASE_API_TOKEN` | Existing bucket-scoped Filebase RPC token |
| `FILEBASE_RPC_URL` | `https://rpc.filebase.io` |
| `FILEBASE_BUCKET` | Existing bucket name matching the token |
| `KEY_PROTECTION_KEY` | Preserve the exact Sepolia custody key, base64 encoding included |
| `JWT_SECRET_KEY` | Preserve the exact Sepolia JWT secret |
| `JWT_ALGORITHM` | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` |
| `CHUNK_SIZE_MB` | `5` |
| `MAX_UPLOAD_SIZE_MB` | `25` |
| `PREVIEW_WORKERS` | `1` |
| `PREVIEW_MEMORY_MB` | `224` per isolated worker |
| `PREVIEW_TIMEOUT_SECONDS` | `30` |
| `REGISTRATION_ENABLED` | `false`. Use controlled demo accounts only. |
| `UPLOADS_ENABLED` | `false` for initial checks and handoff. Set to `true` only for the active writer. |
| `FRONTEND_ORIGINS` | Required for browser writes. Use `https://secureshare-blush.vercel.app` for the current UI. Separate additional trusted HTTPS origins with commas. No paths, trailing slashes or wildcards. |

## Manual rollout

1. Confirm these commits are available to Render in an authorized Git remote. Local commits alone are invisible to the dashboard. Never push the ignored credentials. Select **New → Web Service**, connect the repository, select the branch, and choose a region near the existing Neon database.
2. Fill in the settings and environment above. Under **Advanced**, set the health check path. Disable automatic deploys. Do not create a database, attach a persistent disk, run a reset, or redeploy Solidity.
3. For a closed demonstration, create any needed ordinary test users privately on the trusted local Sepolia instance first. Existing disposable users from earlier tests may have no retrievable password. Keep public registration closed. Finish in-flight uploads, stop the local Sepolia API and any other process with this signer. Keep the unrelated local Hardhat chain intact.
4. When authorized to deploy, choose **Create Web Service** or **Deploy Web Service**. Inspect the build and startup result. The build does not connect to providers. A missing binary wheel should fail the build so it can be investigated.
5. Request `/health` and `/ready` at the assigned HTTPS URL. The former is a cheap process check. The latter expects HTTP 200 with the database revision, security configuration, Filebase and registry ready and Pinata configured. It checks Pinata settings only. Verify the authenticated provider path during a separately authorized disposable upload. Keep uploads closed if any dependency fails.
6. Confirm the original signer has no pending nonce, that no other instance is accepting uploads and that the database has no unresolved `SUBMITTING` records for 11155111. Change `UPLOADS_ENABLED` to `true` and save with a deploy. Verify readiness again. Reconcile pending work before retrying an upload or switching back to local. Keep one backend worker and one active deployment per signer.
7. Deploy the cookie-capable API first when authorized. In Vercel remove the old direct Render `VITE_API_BASE_URL` or set it to `/api/v1` before rebuilding. The external rewrite in `frontend/vercel.json` routes API traffic to `https://secureshare-09d2.onrender.com` before the SPA fallback. Confirm the destination belongs to this deployment. The browser sees a first-party cookie. Calling Render directly from a vercel.app URL crosses sites and prevents Strict cookies from working. Local Vite uses its own proxy and development origins.
8. Check login, reload, browser restart, logout and a full 25 MiB upload and download with third-party cookies blocked. Verify Origin forwarding, no API caching, Set-Cookie delivery and the original download digest. The [Vercel external rewrite timeout](https://vercel.com/docs/limits) is 120 seconds. A longer client timeout cannot override it. For slow transfers or processing use same-site custom HTTPS hosts, for example `https://app.example.com` on Vercel and `https://api.example.com` on Render. Set `FRONTEND_ORIGINS=https://app.example.com` and `VITE_API_BASE_URL=https://api.example.com/api/v1` then rebuild. This sends the entire API workload directly to Render with credentialed CORS and avoids the rewrite timeout. Recheck provider limits and browser preflight.

Render Free can spin down after 15 idle minutes. Wake-up can take about a minute and local filesystem changes disappear on a restart. Allow 180 seconds for ordinary frontend requests and 15 minutes for transfers. These are client deadlines. Check host-side request handling independently. [Free service limits](https://render.com/docs/free)

### Verification from PowerShell

Replace the example hostname with the URL assigned to the service. Both endpoints should return HTTP 200 after configuration. The hosted health check should target only `/health`.

```powershell
$api = 'https://YOUR-SERVICE.onrender.com'
(Invoke-WebRequest -UseBasicParsing "$api/health" -TimeoutSec 180).StatusCode
Invoke-RestMethod "$api/ready" -TimeoutSec 180
```

Use the following read-only query on the isolated Sepolia database to check for unresolved submissions before enabling writes. Review the dedicated signer's pending transactions separately. A previous deployment using another database cannot be detected from this query.

```sql
SELECT file_id, tx_hash, status FROM blockchain_records
WHERE chain_id = 11155111 AND status = 'SUBMITTING';
```

## Migrations, upgrades and recovery

Use a trusted local terminal with the existing ignored Sepolia profile. The database already has `0004_permission_levels`. Verify it without running an upgrade at startup.

```powershell
Set-Location E:\BE_final_year_Project
$env:SECURESHARE_NETWORK = 'sepolia'
.\.venv\Scripts\python.exe -m alembic -c backend\alembic.ini current
.\.venv\Scripts\python.exe -m alembic -c backend\alembic.ini heads
```

Only for a future reviewed migration, pause writes, back up the isolated database, confirm the target and run `.\.venv\Scripts\python.exe -m alembic -c backend\alembic.ini upgrade head` once. Recheck `current` and `/ready`. Do not run migrations inside the build or every worker start.

Before any later release, disable uploads, let requests drain and verify prior instances have stopped. During deploy overlap two processes may exist. The same Neon database serializes registration preparation with a transaction advisory lock. A durable `SUBMITTING` record blocks another registration until the first confirms or is reconciled, even across a restart. The RPC pending and latest nonces must agree. Processes connected to different databases cannot coordinate through this lock. Never share the signer across databases or run an old build that lacks the guard.

On interruption use the original owner and idempotency key to identify the file. Inspect file state, provider receipts and the saved transaction hash. Compare the receipt, sender, contract, canonical block, event and signed commitment on Sepolia. A timeout alone cannot prove failure. Do not rebroadcast an unresolved transaction or clear its row just to restore service. A stale `SUBMITTING` record requires operator reconciliation before further uploads. Preserve the evidence and keep access blocked. There is no automatic recovery worker. Follow the [replication recovery notes](REPLICATION.md) and [registry runbook](BLOCKCHAIN_DESIGN.md). Both databases share storage. Check both ledgers before any cleanup and never reset shared resources.

## Capacity and exposure

The Render profile admits eight in-flight requests and one expensive request at a time, including login, registration, upload, preview, verification or download. The limit applies before parsing multipart bodies and lasts through streaming. Concurrent expensive requests get HTTP 429 with `Retry-After`. The service caps uploads at 25 MiB and chunks at 5 MiB, including an additional GCM tag on the ciphertext. Temporary streams and rendering scratch directories are disposable. There is no durable local queue. The isolated child receives no service credentials. Its Linux address-space limit differs from total service RSS.

Rolling per-process limits are 12 login attempts per minute, four registrations per hour when enabled, six upload attempts per hour when enabled, 30 previews per minute, 12 downloads and 12 verifications per minute, six readiness checks per minute and 180 other requests per minute. Health checks are exempt. The counters include rejected credentials and reset on restart. They bound single-instance load but can be exhausted by an attacker. Keep this a supervised demo. Before opening enrollment, add persistent account and storage quotas, per-client throttling at a trusted boundary, a signer spending budget and monitoring. Keep registration closed and disable writes between demonstrations. CORS cannot restrict direct HTTP clients. Keep debug output off.

The wheel-only build needs a supported x86-64 glibc Linux runtime, normal C/C++ runtime libraries, TLS trust roots and writable temporary storage. Psycopg binary supplies libpq. Use bundled PDFium and Pillow codecs. A DejaVu mono font improves text rendering, with a Pillow fallback. The Windows-only pywin32 marker retains local job-object limits. No Linux Hardhat service or compiler is required.

The runtime ABI is `backend/app/services/blockchain/IntegrityRegistry.abi.json`. After any authorized contract source change, compile locally and regenerate it from the exact matching artifact. Run `npm.cmd --prefix blockchain test` to check parity. Do not replace the ABI for an existing deployment without checking compatibility.
