# Implementation handoff — 7 December 2026

**Workspace:** `E:\BE_final_year_Project`. The full supplied specification was copied to `PROJECT_SPEC.md` and its SHA-256 matched the attachment. Branch `main` tracks `origin/main`. Checkpoint `0ec4427` contains the Pinata dashboard-hostname fix. Checkpoint `cc2ab46` covers live signature tampering.

| Area | Status |
|---|---|
| Environment | Windows 11 25H2 build 26200, PowerShell 5.1.26100.9818, about 75 GiB free during setup. Reused Node 24.16.0, npm 11.13.0, Git 2.54.0.windows.1 and VS Code 1.149.0. Installed project-local Python 3.12.16 using uv 0.13.13. System Python 3.14 remains available. |
| Backend | FastAPI 0.165.2, Uvicorn 0.55.0, SQLAlchemy 2.0.59, Alembic 1.20.1 and psycopg 3.3.9. Health and Swagger tested on a real Uvicorn listener. |
| Crypto and auth | AES-256-GCM, ML-KEM-768, ML-DSA-65, HKDF, Argon2id and JWT implemented. Real primitives and rejection paths passed on Windows. Installed cryptography 51.0.1 and pqcrypto 0.3.4. |
| Storage and database | Live Neon migration, drift, relationship and constraint checks passed. Pinata accepted encrypted uploads and served matching bytes over HTTPS using the configured hostname and empty gateway token. |
| Blockchain | Hardhat 3.24.0, solc 0.8.28 and web3.py 7.16.0. Real local deployment, web3.py registration, receipt and verification passed on chain 31337. |
| File API | Hosted two-chunk upload and verified download passed. The owner and permitted recipient received the original bytes. The API rejected unauthorized access, revoked access, an altered ML-DSA signature and an altered chunk digest. Both tamper cases were restored and final verification passed. |
| Test totals | Latest run selected only the three live tests. All passed in 108.86 seconds. Earlier setup run had 21 pytest passes, three hosted skips and one passing Hardhat contract test. See [test record](TESTING.md). |
| Out of scope / limitations | Frontend reserved for later. Public deployment, multi-provider redundancy, erasure coding, automatic cleanup/resume, custody-key rotation, API content revisions and persistent chain recovery are absent. |

**Resume here.** The requested hosted checks passed and the running API returned HTTP 200 from `/ready`. Open [Swagger](http://127.0.0.1:8000/docs) for a demonstration using the current API and chain. Preserve this Hardhat process for access to its existing commitments. The live run reused the existing registry, credentials and custody keys. Dummy pins, database records and a local commitment remain from testing. Persistent blockchain storage is deferred.

The setup session started the local node and API as hidden processes. When either is already running, reuse its port. The first deployment used registry `0x5FbDB2315678afecb367f032d93F642f64180aa3`. The authoritative address for each run is in the local environment. Restarting Hardhat discards prior commitments. For a backend-only restart, inspect the listener and verify its command line before stopping it:

```powershell
$apiListener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8000 -State Listen
Get-CimInstance Win32_Process -Filter "ProcessId=$($apiListener.OwningProcess)" | Select-Object ProcessId,CommandLine
# After confirming this is the project Uvicorn process
Stop-Process -Id $apiListener.OwningProcess
Set-Location E:\BE_final_year_Project\backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```
