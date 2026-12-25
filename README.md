# SecureShare — secure file management for decentralized cloud storage

BE final-year project implementing authenticated file upload, post-quantum key envelopes, encrypted storage replicated to Pinata and Filebase, Neon metadata and a local Solidity commitment registry. The original specification is in [PROJECT_SPEC.md](PROJECT_SPEC.md). The current two-provider design, Postman walkthrough and reset procedure are in [REPLICATION.md](docs/REPLICATION.md).

**Replicated storage passed live verification.** Authenticated pin lookups and direct retrieval confirmed both encrypted chunks at both Pinata and Filebase. With either provider's read path deliberately disabled, the remaining provider delivered a verified download. Tests exercised Neon and the local Hardhat registry. A 1,260,000-byte dummy file was encrypted, pinned in two chunks and recovered byte-for-byte by its owner and a permitted recipient. Downloads were denied before sharing and after revocation. Changing either the stored manifest signature or a chunk digest blocked download. [Test results and reproduction commands](docs/TESTING.md)

## Select the blockchain

For a supervised Linux demo, use the [Render Free preparation and manual deployment guide](docs/RENDER.md). It covers the packaged ABI, runtime-only secrets, write controls, resource limits and recovery. The existing Sepolia contract is already deployed.

Hardhat remains the default. [The blockchain runbook](docs/BLOCKCHAIN_DESIGN.md) covers the separate Sepolia profile, read-only preflight, manual deployment, switching networks and recovery. Use a new PowerShell window for each profile. Keep the existing Hardhat node running to preserve local commitments.

## Run this installation

The workspace is `E:\BE_final_year_Project`. The project has its own Python 3.12 interpreter, npm dependencies, compiled registry and ignored `backend\.env`. Secrets stay on this machine. Start the following in separate PowerShell windows. If a service already responds, use the running instance.

**1. Start the local blockchain and keep its terminal open.**

```powershell
Set-Location E:\BE_final_year_Project\blockchain
npm.cmd run node
```

**2. Deploy the registry and populate provider settings.**

```powershell
Set-Location E:\BE_final_year_Project\blockchain
npm.cmd run deploy
Set-Location ..
code backend\.env
```

The deployment script writes the contract address into `backend\.env`. It can reuse a configured registry on the running node. Enter these values locally:

| Setting | Value to enter |
|---|---|
| `DATABASE_URL` | In the Neon project dashboard, select **Connect**, choose the test branch, database and role, turn connection pooling off and copy the PostgreSQL URL. Keep `sslmode=require` or `verify-full`. Use a role allowed to create tables on this branch. |
| `PINATA_JWT` | A backend Pinata API JWT with permission to upload files to the public IPFS network. |
| `PINATA_GATEWAY_URL` | Your Pinata dedicated gateway HTTPS origin or its dashboard hostname, e.g. `your-name.mypinata.cloud`. The backend uses HTTPS for both forms. |
| `PINATA_GATEWAY_TOKEN` | Gateway access key when your gateway requires one. Otherwise leave empty. |
| `FILEBASE_API_TOKEN` | Bucket-scoped Filebase RPC bearer token. |
| `FILEBASE_RPC_URL` | `https://rpc.filebase.io` |
| `FILEBASE_BUCKET` | `secureshare-ipfs`, matching the token's bucket. |

**3. Migrate Neon and start the API.** If you edited the environment while Uvicorn was running, restart it to load the new values.

Install the preview dependencies in the project environment. When upgrading an existing revision 0003 database, stop its old API first. The migration verifier compares every existing application row inside the upgrade transaction. For a fresh database, or one already at 0004, use the regular Alembic startup below.

```powershell
Set-Location E:\BE_final_year_Project
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock
# Only for an existing database at 0003_revoked_tokens
.\.venv\Scripts\python.exe backend\scripts\migrate_permissions.py
```

```powershell
Set-Location E:\BE_final_year_Project\backend
..\.venv\Scripts\python.exe -m alembic upgrade head
if ($LASTEXITCODE -ne 0) { throw 'Check the Neon configuration before proceeding' }
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

Open [Swagger](http://127.0.0.1:8000/docs). Register a user, choose **Authorize**, enter the username and password, then try an upload. With credentials pending, the Uvicorn command still serves `/health` and `/docs`. `/ready` reports which dependencies are available. It checks Pinata configuration locally. A real upload/download verifies the hosted transport.

**4. Start the React workspace in another PowerShell window.**

```powershell
Set-Location E:\BE_final_year_Project\frontend
npm.cmd ci
npm.cmd run dev
```

Open [SecureShare](http://127.0.0.1:5173). The Vite server forwards `/api` to FastAPI at `127.0.0.1:8000`. Use the four steps above in order for a new chain. Keep the chain running between demos.

## Frontend integration

SecureShare keeps the access JWT in each tab's `sessionStorage`. A new tab can obtain the same session from another open SecureShare tab on the same origin and browser profile via `BroadcastChannel`. Refreshes and new tabs keep the requested protected URL and check `auth/me` before showing the workspace. If the server is temporarily unavailable, choose **Retry** or **Sign out**. Use separate browser profiles for different accounts.

Signing out clears the shared session across listening tabs and requests server revocation once. The UI warns if the server cannot confirm revocation. Expiry and authenticated HTTP 401 responses also clear the shared session. Without messaging, each tab falls back to its own session. Without storage, a refresh needs another responsive tab or a new sign-in. See [Browser session](docs/SECURITY.md#browser-session) for limitations and XSS exposure.

The workspace uses a relative API URL by default. For an installation serving the API at another path, set the **public** `VITE_API_BASE_URL` (including `/api/v1`) before building. Serve production assets and proxy the API on the same origin. All service credentials belong in the ignored backend environment. The authenticated upload configuration supplies the byte limit from `MAX_UPLOAD_SIZE_MB`.

The dashboard reads every page of visible file metadata. Select **My Files** or **Total Storage** to open your files. Total Storage counts the logical size of your files before replication and excludes deleted records. Select **Shared With Me** to see incoming files, the owner's username in **Shared By**, and your access level. Both lists support filename search and extension filters. Searching and filtering by owner username is planned for a future release.

In **Shared With Me**, select a filename to open its details and choose **Preview file**. View & Download grants also show **Download**. My Files and recent uploads have direct preview links. Owner-only controls open the deletion preview, show per-chunk Pinata and Filebase records, or manage username-based sharing. FastAPI enforces access for every operation.

Uploads send multipart field `file` with one idempotency key per selection. Browser progress covers transfer to FastAPI. The backend encrypts, replicates, signs and commits the file. Only `COMPLETED` confirms success. Following an interrupted response, retry the same selection or inspect My Files. Use the file's cleanup preview for partial uploads. Downloads are authenticated binary responses, verified and decrypted by the backend. The browser buffers the returned Blob in memory.

Integrity details show a historical receipt. The current UI heading says Local Hardhat even for Sepolia. Use the recorded chain ID and contract to identify the registry. Verify integrity runs a fresh verification. Replica timestamps record prior checks. New completed uploads require two providers. Fully replicated files can be read when one provider fails. The Activity page reads the user's PostgreSQL audit trail.

### Frontend checks and manual walkthrough

Previews support PDF, still JPG/JPEG, PNG, WebP, TXT and CSV. In **Share / manage access**, find the recipient by username and select **View Only** or **View & Download**. The new sharing form defaults to View Only. Restricted pages carry the viewer's username and the UTC time in the image itself. The recipient can still capture the screen or save a rendered page. [Postman walkthrough](docs/API_DOCUMENTATION.md#test-protected-previews-in-postman)

```powershell
Set-Location E:\BE_final_year_Project
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
# With the frontend dev server running and Edge installed (simulated API responses)
node --test frontend/tests/ui-states.mjs
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=no -p no:logging
# With all four services running, Edge installed and the default 5 MiB chunk size
npm.cmd --prefix frontend run test:browser
npm.cmd --prefix frontend run test:previews
```

`test:browser` creates two disposable accounts and a file slightly larger than 5 MiB for the multi-chunk round trip. `test:previews` uses two Edge sessions and a two-page PDF to exercise permissions, watermarking and original download hashes. It also checks PNG, TXT and CSV through the live API. Each workflow removes its managed test files. Normal deletion retains audit events, tombstones and chain history.

1. Open a private window at `/my-files`. Register an owner, sign in, and check the empty dashboard. Register a recipient in a separate browser session.
2. Upload a disposable file larger than the configured chunk size and below the displayed limit. Wait for completion, open My Files, and select its name. Inspect the provider receipts, chain ID, block, transaction and commitment. Run **Verify integrity**.
3. Download the file. In PowerShell, run `Get-FileHash -Algorithm SHA256 -LiteralPath <path>` on the original and on each downloaded copy. Compare the hashes.
4. In **Share / manage access**, find the exact username and confirm **View Only**. Open **Shared With Me** in the other session and preview a supported file. Change the grant to **View & Download**, refresh and download. Downgrade and then revoke the grant. Repeat preview and download requests after each change.
5. As owner, open **Delete file**, review the preview and confirm. For pending cleanup inspect the recorded replica errors and retry the preview. Check the Activity page and sign out. Reopen a protected URL and confirm it returns to sign-in.

## Recreate on a fresh Windows PC

Check existing installations first.

```powershell
py -0p
node --version
npm.cmd --version
git --version
code --version
```

Use the following WinGet commands for missing tools. The verified stack used 64-bit Python 3.12 and Node 24 LTS. Reopen PowerShell after installing command-line tools.

```powershell
winget install --exact --id Python.Python.3.12
winget install --exact --id OpenJS.NodeJS.LTS
winget install --exact --id Git.Git
winget install --exact --id Microsoft.VisualStudioCode
```

From the checkout root, recreate the local environment. The existing installation used a workspace-managed Python 3.12.16 runtime under `.tools`. On a machine with Python 3.12 registered in the launcher, use:

```powershell
Set-Location E:\BE_final_year_Project
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock
.\.venv\Scripts\python.exe backend\scripts\init_env.py
Set-Location blockchain
npm.cmd ci
npm.cmd run compile
```

`init_env.py` creates a fresh custody key, JWT secret and development signer once. Back up the custody key securely before storing data you need. Use the three run steps above. The registry and the development account balance live in the Hardhat process. Stopping that process loses its history, including the commitments needed to download earlier files.

## Repository guide

| Path | Contents |
|---|---|
| `backend/app/` | FastAPI routes, configuration, SQLAlchemy models, cryptography, storage and registry services |
| `backend/migrations/` | Versioned PostgreSQL DDL and Alembic template |
| `backend/tests/` | Crypto, authorization, mocked workflows and opt-in live integration tests |
| `blockchain/` | Solidity contract, Hardhat configuration, deployment and tests |
| `frontend/` | React and Vite workspace, Axios integration, frontend regressions and opt-in Edge workflow |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [schema](docs/DATABASE_SCHEMA.md), [cryptography](docs/CRYPTOGRAPHY_DESIGN.md), [blockchain](docs/BLOCKCHAIN_DESIGN.md), [API](docs/API_DOCUMENTATION.md), [security](docs/SECURITY.md), [testing](docs/TESTING.md) and [handoff](docs/IMPLEMENTATION_PROGRESS.md) |

The local `main` branch tracks the project's GitHub remote, `origin/main`.
