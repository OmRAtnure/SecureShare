# SecureShare implementation handoff

## Per-token logout

The development database is on revision `0003_revoked_tokens`. Migration preserved all previous table counts and Alembic reported no schema drift. The reset utility derives its scope from ORM metadata; its read-only preview included all eleven application tables.

Login adds a UUID4 token identifier. The shared authentication dependency validates the JWT and checks the identifier in Neon for every protected request. Logout commits one revocation and one audit event atomically. Previously issued tokens without a token identifier require a new login. In-flight requests may finish.

| Change | Files |
|---|---|
| Token lifecycle and HTTP endpoint | `backend/app/services/security/auth.py`, `backend/app/api/v1/routes.py` |
| Schema and readiness | `backend/app/models/tables.py`, `backend/migrations/versions/0003_revoked_tokens.py`, `backend/app/main.py` |
| Verification | `backend/tests/test_api.py`, `backend/tests/test_live_logout.py` |
| Documentation | `docs/API_DOCUMENTATION.md`, `docs/DATABASE_SCHEMA.md`, `docs/SECURITY.md`, `docs/TESTING.md`, `docs/IMPLEMENTATION_PROGRESS.md` |

Start manual testing with the [two-token Postman sequence](API_DOCUMENTATION.md#test-logout-in-postman). The [database guide](DATABASE_SCHEMA.md) includes optional expired-token pruning. [Measured test results](TESTING.md) distinguish live service checks and isolated tests.

The full live-enabled regression passed 43 tests in 273.27 seconds. All five readiness checks passed on the running API. The temporary schema for the successful suite was removed. After operator confirmation, the two earlier regression chunks were matched by file ID, timestamps and sizes, checked for other references, and removed from both providers. Direct checks confirmed all four entries absent. The Pinata public file list and Filebase pin list were empty.

## Filebase replication milestone, 10 December 2026

Implementation checkpoint `022b93c` adds independent Pinata and Filebase pins, verified per-chunk read failover, the Neon migration, owner-only cleanup and a preview-first development reset. The original pass below records the earlier Pinata-only installation.

| Area | Current state |
|---|---|
| Data | Alembic `0002_chunk_replicas` applied to Neon. Legacy rows received Pinata-only custody records. New uploads require two authenticated pin confirmations per chunk. |
| Live verification | The configured free Filebase account accepted direct RPC add, pin lookup, cat and unpin. Both providers returned both encrypted chunks. Both CIDs matched in the measured two-chunk sample. The API delivered matching plaintext SHA-256 with either provider's reads locally disabled. |
| API and integrity | Authorized sharing, revocation, signature and chunk tampering, local blockchain receipts, owner-only deletion and both-provider cleanup were exercised. The existing contract source was reused. The loopback node was down at inspection, so the project node was started and the registry deployed with the existing signer. This fresh chain cannot verify earlier lost chain history. |
| Demo | Use the running API at `http://127.0.0.1:8000/docs` or follow the [Postman walkthrough](REPLICATION.md). Preserve the running loopback chain for this session's commitments. |
| Operational limits | Legacy uploads have one known copy. No background repair or token refresh. Unknown writes require reconciliation. The operator must separately approve a development reset. See [test results](TESTING.md) and [reset procedure](REPLICATION.md). |

**Measured results.** The full live-enabled backend run passed 38 tests in 191.94 seconds. Both additional targeted regression cases passed, and the existing Hardhat contract test passed. The updated Uvicorn listener returned HTTP 200 from `/ready` after reloading.

**Development reset preview only.** The final read-only preview counted 8 users, 4 files, 8 user-key rows, 4 grants, 79 audit rows, 4 chain records, 8 chunks, 4 manifests, 2 envelopes and 12 replica-history rows. Its planned external removal scope was 4 distinct tracked Pinata objects and 0 Filebase objects. It detected no unresolved writes or in-progress files. The reset was not executed. Re-run the preview before considering approval; counts can change.

### Changed files

| Group | Files |
|---|---|
| New storage modules under `backend/app/services/storage/` | `filebase.py`, `transport.py`, `replication.py`, `cleanup.py` |
| Updated runtime under `backend/app/` | `services/storage/pinata.py`, `services/files.py`, `models/tables.py`, `api/v1/routes.py`, `main.py` |
| Migration and operations | Added `backend/migrations/versions/0002_chunk_replicas.py` and `backend/scripts/dev_reset.py`. Updated `backend/.env.example`. |
| Tests | Added `backend/tests/test_replication.py`. Updated `backend/tests/test_workflows.py` and `backend/tests/test_live_pinata.py`. |
| Documentation | Added `docs/REPLICATION.md`. Updated `README.md`, `AGENTS.md`, and the architecture, schema, API, security, testing and progress documents under `docs/`. |

## Earlier single-provider handoff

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
