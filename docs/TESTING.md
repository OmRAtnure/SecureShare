# Tests and measured results

## Registry network selection, 14 December 2026

The backend run below uses the already deployed loopback registry. It appends one disposable commitment on Hardhat. The file workflow uses mock database and storage providers. To run offline only, set `RUN_LOCAL_CHAIN` to `0`. The deployment suite uses a private in-process Hardhat simulation and stubbed Sepolia RPC. No Sepolia credentials are required.

```powershell
Set-Location E:\BE_final_year_Project
$env:SECURESHARE_NETWORK = 'hardhat'
$env:RUN_LIVE = '0'
$env:RUN_LIVE_DB = '0'
$env:RUN_LIVE_PINATA = '0'
$env:RUN_LOCAL_CHAIN = '1'
npm.cmd --prefix blockchain test
.\.venv\Scripts\python.exe -m pytest backend/tests -q -rs --tb=no -p no:logging
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
```

Python 3.12.16 passed 90 tests with six hosted skips and two dependency warnings in 20.36 seconds. All seven blockchain tests and four frontend tests passed. Lint and build passed. The [implementation record](IMPLEMENTATION_PROGRESS.md) separates local results from outstanding Sepolia checks. Use the [manual runbook](BLOCKCHAIN_DESIGN.md) before any public testnet transaction.

## Workspace navigation and file ownership

Start Vite on loopback port 5173 for the controlled Edge checks. The browser tests use fixture responses and a temporary loopback receiver for native upload progress. The separate Neon test exercises the real paginated query inside a transaction and rolls back its fixture rows.

```powershell
Set-Location E:\BE_final_year_Project
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
node --test frontend/tests/ui-states.mjs
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=no -p no:logging
$env:RUN_LIVE_DB = '1'
try {
  .\.venv\Scripts\python.exe -m pytest backend/tests/test_database.py::test_file_list_owner_names_and_access -q --tb=no -p no:logging
} finally {
  Remove-Item Env:RUN_LIVE_DB
}
```

## Permission levels and preview rendering

Use the project interpreter from the repository root. Start the migrated API, Vite and the existing loopback Hardhat registry before running the Edge tests. The two live commands below use the configured Neon branch and pinning accounts. They create disposable registrations, files and audit history.

```powershell
Set-Location E:\BE_final_year_Project
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=no -p no:logging
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
node --test frontend/tests/ui-states.mjs
# Real Edge, FastAPI, Neon, Pinata, Filebase and Hardhat
npm.cmd --prefix frontend run test:previews
# Full Python suite, including its six opt-in cases
$env:RUN_LIVE = '1'
$env:RUN_LIVE_DB = '1'
$env:RUN_LIVE_PINATA = '1'
$env:RUN_LOCAL_CHAIN = '1'
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=no -p no:logging
```

The Python tests exercise the actual worker for each supported format, reject invalid or oversized inputs and test permissions around the verified retrieval pipeline. The isolated file workflow tests use fake provider and registry adapters while exercising real cryptographic operations. The migration test uses a connection-local PostgreSQL temporary table containing an active and a revoked grant. The default Edge state tests control API responses, including 401 during page navigation and release of the previous Blob URL.

The opt-in preview browser test generates a two-page PDF and drives two independent Edge sessions. Direct API calls check denial status codes and representative image, TXT and CSV responses. Read-only fixture inspection compares the stored chunks, manifests, envelopes, replica identities and chain receipt across permission changes. Results and the scope of cleanup are in the [implementation record](IMPLEMENTATION_PROGRESS.md).

## JWT revocation

The focused auth and offline migration run passed 11 tests. The final full backend run passed **43 tests, with two dependency warnings, in 273.27 seconds**. All four live switches were enabled. Neon, Pinata, Filebase and the loopback Hardhat registry were exercised. The FastAPI workflow tests used the in-process application client. A separate request to the running Uvicorn server returned HTTP 200 from `/ready`.

- Isolated tests froze the token-issuance clock and checked UUID4 uniqueness, required claims, malformed and expired tokens, and denial of protected access during a simulated revocation-store failure.
- The real Neon test registered a disposable user, rejected an incorrect password and issued two usable tokens. A barrier placed two logout requests at the revocation insert concurrently. Exactly one returned 204 with an empty body, the other returned 401, and PostgreSQL held one revocation with the original expiry and one successful audit event.
- Replay returned 401 across the protected auth, audit, upload, download, sharing, verification, inspection and deletion routes. The second token and a fresh third login remained usable.
- Alembic upgraded the configured development schema to `0003_revoked_tokens`; its previous table counts were preserved and its metadata comparison found no drift. A reset preview counted the new table automatically.

To repeat only the auth integration test, use a migrated disposable Neon database and run the following from the repository root. A direct endpoint is appropriate for schema-isolated tests. A session-level PostgreSQL search path can change between transactions on a pooled endpoint.

```powershell
$env:RUN_LIVE_DB = '1'
.\.venv\Scripts\python.exe -m pytest backend/tests/test_live_logout.py -q --tb=no -p no:logging
```

The first full run had two failures when its temporary schema was selected through the transaction pool. The test-modified pool state was restored. The passing run used the direct endpoint of the same Neon database and removed its temporary schema. The configured application continues to use its existing connection settings.

## Replicated storage, 10 December 2026

**Full backend run: 38 passed, 2 dependency warnings in 191.94 seconds. Hardhat: 1 contract test passed.** Two cases added after full-suite collection also passed in targeted runs: malformed pin-list responses and distinct-CID substitution. The receipt/cleanup module run passed 14 tests and the distinct-CID case passed separately. These counts overlap.

To reproduce the live-enabled backend run from the repository root:

```powershell
$env:RUN_LIVE = '1'
$env:RUN_LIVE_DB = '1'
$env:RUN_LIVE_PINATA = '1'
$env:RUN_LOCAL_CHAIN = '1'
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=no -p no:logging
npm.cmd --prefix blockchain test
```

The full suite used Python 3.12 and the configured Neon branch, Pinata account, Filebase IPFS bucket and local Hardhat registry. The contract regression also passed independently. The following evidence comes from live calls unless the failure injection is explicitly marked.

| Check | Observed result |
|---|---|
| Filebase free-account probe | RPC version, direct multipart add, pin/ls, cat and pin/rm all returned HTTP 200. The retrieved encrypted probe matched the submitted bytes. |
| Replication | A 1,260,000-byte dummy file produced 1,260,016 ciphertext bytes, split at 1 MiB into two chunks. All four authenticated provider records existed in Neon. Fresh lookups confirmed both pins at each provider, and direct downloads from each provider matched the expected chunk digests. CID agreement was 2/2 for the observed file. |
| Failover | Each provider read method was deliberately disabled in turn. With Pinata disabled, both chunks came from real Filebase RPC. With Filebase disabled, both came from real Pinata. Both recovered plaintext SHA-256 values matched the source. Provider outages were simulated locally. |
| Security | Live registration, authentication, authorized sharing, revocation and unauthorized access rejection passed. The signed manifest matched its chain commitment. Altered signature and chunk metadata each blocked release. |
| Deletion | The new disposable file was previewed and deleted through its owner endpoint. A post-deletion inspection found both Pinata IDs returned HTTP 404. For both Filebase CIDs, RPC returned HTTP 400 with an explicit not-pinned response and the bucket contained zero matching file entries. A repeat lookup mapped that result to PIN_MISSING. |
| Isolated tests | Synthetic transport and row fixtures cover 401/403, bounded 429/5xx retries, partial and double upload failures, rejected or ambiguous writes, shared references, malformed receipts, different CIDs, corrupt bytes and total read outage. There was no real token expiry or provider outage during the tests. |

User and audit rows for disposable workflows are retained until an approved development reset. Pin release leaves chain history, tombstones and public IPFS cache behavior intact.

## Earlier single-provider hosted integration run

**3 passed, 22 deselected, 2 dependency deprecation warnings in 108.86 seconds.** Only the live tests were selected. FastAPI's in-process test client called the application with its real Neon, Pinata and web3.py adapters. A separate request to the running Uvicorn listener returned HTTP 200 from `/ready` with all four checks satisfied.

| Live check | Evidence |
|---|---|
| Neon PostgreSQL | Alembic upgraded to head and found no schema drift. The test queried the database, loaded a persisted user/key relationship, confirmed unique and foreign-key violations, and rolled back its fixture. The workflow found all nine application tables. |
| Pinata | An independently encrypted dummy payload was uploaded to public IPFS and retrieved by CID with a matching SHA-256. The configured dashboard hostname resolved through the HTTPS gateway with its access token empty. |
| End-to-end file | AES-256-GCM produced 1,260,016 bytes including its tag. Neon recorded two ordered chunks of 1,048,576 and 211,440 bytes with distinct CIDs and Pinata pin IDs. The CIDs matched the signed manifest. Its canonical SHA-256 matched the stored commitment. The existing Hardhat registry on chain 31337 confirmed the transaction and the receipt block matched Neon. |
| Identity and sharing | Two dummy users registered and authenticated. Invalid passwords, a pre-grant download and a non-owner share were rejected. Both owner and recipient recovered the original 1,260,000 bytes through their ML-KEM envelopes. Revocation denied the subsequent recipient download, deactivated the grant and removed the recipient envelope. |
| Integrity | Independently changing the stored ML-DSA signature and a chunk metadata digest caused HTTP 409. Each change was restored, and final verification succeeded. A repeated upload ID also returned 409. |

The earlier mocked tests cover provider failure injection and altered ciphertext returned by a simulated gateway. The live tamper checks modify only the dummy file's Neon records. The test leaves its dummy pins, application records and local chain transaction available for inspection.

## Initial setup run

The initial setup run used Windows 11 25H2, Python 3.12.16 and Node 24.16.0 on 7 December 2026.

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

Use the existing configured `backend/.env` and running Hardhat registry. Run against a test Neon branch and Pinata account. The tests apply pending migrations and create dummy users, pins, metadata and a local chain entry. The full scenario independently modifies a test signature and a chunk digest, restoring each after its rejection check. The dummy records and pins remain for inspection.

```powershell
Set-Location E:\BE_final_year_Project\backend
$env:RUN_LIVE_DB = '1'
$env:RUN_LIVE_PINATA = '1'
$env:RUN_LIVE = '1'
..\.venv\Scripts\python.exe -m pytest -q -m live -rs --tb=no -p no:logging
```

To check one provider independently, set only its corresponding switch. The Pinata transport uses the [documented v3 multipart endpoint](https://docs.pinata.cloud/api-reference/endpoint/upload-a-file) and the [gateway access header](https://docs.pinata.cloud/gateways/gateway-access-controls). The database URL comes from the [Neon Connect dialog](https://neon.com/docs/connect/connect-from-any-app).
