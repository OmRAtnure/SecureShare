# Secure file management for decentralized cloud storage

BE final-year project implementing authenticated file upload, post-quantum key envelopes, encrypted Pinata storage, Neon metadata and a local Solidity commitment registry. The full title and approved scope are in [PROJECT_SPEC.md](PROJECT_SPEC.md).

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
| `PINATA_GATEWAY_URL` | Your Pinata dedicated gateway HTTPS origin, e.g. `https://your-name.mypinata.cloud`. |
| `PINATA_GATEWAY_TOKEN` | Gateway access key when your gateway requires one. Otherwise leave empty. |

**3. Migrate Neon and start the API.** If you edited the environment while Uvicorn was running, restart it to load the new values.

```powershell
Set-Location E:\BE_final_year_Project\backend
..\.venv\Scripts\python.exe -m alembic upgrade head
if ($LASTEXITCODE -ne 0) { throw 'Check the Neon configuration before proceeding' }
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

Open [Swagger](http://127.0.0.1:8000/docs). Register a user, choose **Authorize**, enter the username and password, then try an upload. With credentials pending, the Uvicorn command still serves `/health` and `/docs`. `/ready` reports which dependencies are available. It checks Pinata configuration locally. A real upload/download verifies the hosted transport.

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
| `frontend/` | Reserved for the later React and Vite phase |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [schema](docs/DATABASE_SCHEMA.md), [cryptography](docs/CRYPTOGRAPHY_DESIGN.md), [blockchain](docs/BLOCKCHAIN_DESIGN.md), [API](docs/API_DOCUMENTATION.md), [security](docs/SECURITY.md), [testing](docs/TESTING.md) and [handoff](docs/IMPLEMENTATION_PROGRESS.md) |

Git checkpoints are local. Attach a GitHub remote when the repository and destination account are chosen.
