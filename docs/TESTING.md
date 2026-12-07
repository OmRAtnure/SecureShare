# Tests and measured results

On 7 December 2026, using Windows 11 25H2, Python 3.12.16 and Node 24.16.0:

| Check | Observed result |
|---|---|
| Python dependency consistency | `pip check` passed |
| PostgreSQL migration | Offline upgrade produced nine application tables, their foreign keys and indexes, plus the Alembic version table |
| Final pytest run | **21 passed, 3 skipped** with `RUN_LOCAL_CHAIN=1`. Two upstream deprecation warnings concerned Starlette's httpx test client and websockets. |
| Solidity and Hardhat | Compiled one contract with solc 0.8.28. One contract test passed, covering deployment, registration event, unknown or wrong digest, unauthorized writer, duplicate and skipped versions, and preservation of an earlier version. |
| Real local RPC | Deployed a registry, registered a manifest through web3.py, obtained a successful receipt, read the commitment and downloaded through the API test client. This test used doubles for Neon and Pinata. |
| Running API | Uvicorn served `/health` and `/docs` with HTTP 200. `/ready` returned 503 with local registry ready and database and Pinata unavailable. |
| Hosted integrations | Neon constraint test, Pinata ciphertext round trip and full hosted workflow were skipped for missing credentials. No hosted upload or database connection was observed. |

The suite exercises standardized ML-KEM-768 and ML-DSA-65 on this Windows runtime, AES-GCM including empty and multiblock files, wrong AAD, modified tag, signature rejection and recipient-specific envelopes. The JWT tests reject invalid and expired tokens. Mocked API tests cover shared downloads, revocation, idempotency, partial pin failure, uncertain chain receipt and rejection of modified manifests, chunks and commitments. HTTP transport tests inspect multipart payloads and gateway headers. Mock row storage does not emulate PostgreSQL constraints, locking or rollback.

## Repeat locally

From the workspace root, with the local Hardhat process running and deployed:

```powershell
Set-Location E:\BE_final_year_Project\blockchain
npm.cmd test
Set-Location ..\backend
$env:RUN_LOCAL_CHAIN = '1'
..\.venv\Scripts\python.exe -m pytest -q -rs
```

For offline unit and mocked tests, omit `RUN_LOCAL_CHAIN`. To inspect the migration without credentials:

```powershell
..\.venv\Scripts\python.exe -m alembic upgrade head --sql
```

## Run against hosted test accounts

Configure `backend/.env` using the root README. Use a disposable Neon branch. The live tests create the schema, users, audit records, pins and local chain entries. The full scenario also temporarily changes a test chunk's stored digest to demonstrate rejection and restores it. Test records and pins remain for inspection.

```powershell
Set-Location E:\BE_final_year_Project\backend
$env:RUN_LIVE_DB = '1'
$env:RUN_LIVE_PINATA = '1'
$env:RUN_LIVE = '1'
$env:CHUNK_SIZE_MB = '1'
..\.venv\Scripts\python.exe -m pytest -q -m live -rs
```

To check one provider independently, set only its corresponding switch. The Pinata transport uses the [documented v3 multipart endpoint](https://docs.pinata.cloud/api-reference/endpoint/upload-a-file) and the [gateway access header](https://docs.pinata.cloud/gateways/gateway-access-controls). The database URL comes from the [Neon Connect dialog](https://neon.com/docs/connect/connect-from-any-app).
