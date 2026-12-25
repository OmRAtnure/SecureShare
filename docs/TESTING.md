# Tests and measured results

## Persistent browser sessions

Run Vite at `http://127.0.0.1:5173` with FastAPI on port 8000 and an isolated test database with registration enabled. Use the default 30-minute session and 5 MiB chunks. Run `node --test frontend/tests/tab-discovery.mjs` for Edge refresh, independent tabs, closing all tabs, persistent profile restart, CSRF and logout replay. This creates a disposable account and removes its temporary browser profile. There is no API interception.

With test storage and registry services available, run `node frontend/tests/live-browser.mjs --large` for a 25 MiB file and `npm.cmd --prefix frontend run test:previews` for preview and permission checks. These create accounts and exercise real writes on the configured stack. Keep production credentials out of test environments. The API suite includes cookie attributes, invalid and expired credentials, bearer compatibility, CSRF and CORS in `backend/tests/test_browser_auth.py`.

## Responsive workspace · 19 December 2026

Run from the repository root with the project dependencies, Microsoft Edge and the project Python 3.12 environment. Leave live-test switches unset. Use the default relative API base in the frontend for intercepted tests.

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=short -p no:logging
npm.cmd --prefix frontend run dev
```

With Vite listening on 127.0.0.1 port 5173, run the following in another terminal. The measured runs used Vite's programmatic server on the same port. These tests intercept API calls and use an ephemeral loopback receiver for real browser upload events. No external service is required.

```powershell
node --test frontend/tests/ui-states.mjs
node --test frontend/tests/responsive.mjs
```

The responsive suite creates an example PDF with Edge, renders it with the Python pixel watermark worker, and simulates slow metadata, a failed page, retry, a revoked grant and delayed server confirmation. Set `CAPTURE_UI=1` only to refresh the [dated screenshots](evidence/responsive-2026-12-19/README.md). Normal execution leaves evidence untouched. Viewports are 844 CSS pixels tall. Phone widths also test a 390 px high dialog with focus in the username field. This models a reduced viewport, without a physical keyboard or native device browser.

| Check | Measured local result |
| --- | --- |
| ESLint, production build, Node unit tests | Lint clean, Vite build passed, 4/4 tests passed |
| Existing Edge state regressions | 8/8 passed, including stale sessions, failed requests, duplicate operations and 202 cleanup retry |
| Responsive Edge | 8/8 workflows, 150 layout assertions, 29 PNGs |
| Python 3.12.16 | 104 passed, seven opt-in skips and two deprecation warnings. The two warnings concern websockets legacy imports and Starlette TestClient. |
| Two-account Edge scripts | Binary recovery (5,243,904 bytes) and PDF recovery (23,785 bytes) passed, including content hashes, original download denials, permission changes, revocation, re-share, deletion, audit redaction and token replay rejection |

The two-account runs used the existing `live-browser.mjs` workflows with and without `--previews` in a temporary local harness. FastAPI used an isolated PostgreSQL 17 cluster, temporary keys, two independent in-memory stores and the simulated registry from `test_workflows.py`. The inspection helper read only that cluster. The scripts exercised actual backend encryption, grants, envelope records, rendering, download and cleanup. The normal live npm scripts target configured infrastructure and create persistent records. They do not automatically reproduce this isolation. No production settings were changed. No live Sepolia, hosted write, concurrency or resource test was run.

## Hosted verification, 14 December 2026

The [consolidated testing report](TESTING_REPORT.md) and [case register](TEST_CASES.md) cover the full application. Run `5fab257f` used the [public Vercel frontend](https://secureshare-blush.vercel.app) and [Render API](https://secureshare-09d2.onrender.com/ready) with the existing Sepolia contract. The reviewed source was `64cc5ec`. The sections below this entry describe earlier runs in their original environments. Earlier references to hosted accounts include locally served FastAPI with external providers. Only this entry covers the public Vercel and Render combination.

| Hosted result | Evidence |
|---|---|
| Connectivity | Initial health 42.459 s, readiness 8.094 s, upload preflight 0.798 s, warm health 0.273 s. All 200. First response may include startup. No lifecycle log available. |
| Identity | Two registrations and logins succeeded. Invalid password 401, duplicate username 409. Both sign-outs returned 204 and replay returned 401. |
| PDF | 23,785 bytes. Upload 27.959 s, fresh verification 2.440 s, owner download 2.922 s, restricted first page 7.849 s, upgraded download 3.567 s and deletion 4.294 s. |
| Binary | 5,251,072 bytes. Upload 32.640 s, fresh verification 4.304 s, download 5.132 s and deletion 6.698 s. |
| Evidence | [Two successful transactions](TESTING_REPORT.md#sepolia-receipts) at blocks 12337436 and 12337439. [Six provider copies and matching hashes](TESTING_REPORT.md#hosted-cryptographic-and-custody-evidence). All six managed pins confirmed absent after normal deletion. |
| Edge | Two users, username sharing, watermark, permission changes, revocation, re-sharing, Activity, direct paths and login refresh passed. No localhost requests. See [network observations](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) and [responsive captures](TESTING_REPORT.md#responsive-review). |
| Findings | Four failed review criteria V03, V04, V05 and V07 concern filename and CID wrapping, the network label and default phone preview readability. [Proposed fixes](TESTING_REPORT.md#defects-and-remediation) remain open. |

### Reproducing the checks safely

For review without another transaction, compare the two linked receipts, hashes, screenshot contents and [Activity entries](evidence/hosted-2026-12-14/activity-1440.png). The original files are deleted. A new upload generates different evidence and spends testnet funds. The existing local live scripts are not read-only hosted checks.

For a future authorized hosted test, follow H01–H31 in [the case register](TEST_CASES.md). Use two isolated browser sessions and fresh disposable names. Use the [two-page PDF helper](../frontend/tests/preview-checks.mjs) and a random binary of 5 MiB plus 8,192 bytes. Hash inputs first. Measure from each click until the response completes, recording browser downloads after comparison. Check the file IDs against the owner, provider receipts and chain evidence before deleting through the UI. Confirm removal and revoke both sessions. Do not start a second signer or use the development reset. Stop on an ambiguous upload and reconcile its status before any retry.

The latest offline regression used these commands from the repository root. The Hardhat profile selects isolated test settings. No running chain is needed.

```powershell
$env:SECURESHARE_NETWORK = 'hardhat'
$env:RUN_LOCAL_CHAIN = '0'
$env:RUN_LIVE = '0'
$env:RUN_LIVE_DB = '0'
$env:RUN_LIVE_PINATA = '0'
.\.venv\Scripts\python.exe -m pytest backend/tests -q --tb=no -p no:logging
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
```

On 14 December the project Python 3.12 run passed 102, skipped seven opt-in cases and produced two upstream warnings in 34.26 s. Lint, production build and all four frontend units passed. [Previous regression counts](TESTING_REPORT.md#regression-history) overlap these tests. SecureShare-Lite is excluded.

## Render preparation, 14 December 2026

No hosted deployment or new Sepolia transaction was performed. See the [manual rollout guide](RENDER.md).

| Check | Observation |
|---|---|
| Linux dependencies | Ubuntu 26.04.1 x86-64 via WSL 2, CPython 3.12.16. Installed 75 locked packages as binary wheels using uv. A fresh Linux virtual environment then passed the exact Render build command with pip, including `python -m pip check`. The Windows-only marker excluded pywin32. |
| Linux tests | An isolated copy in Linux temporary storage, excluding environment files, passed 102 tests with seven opt-in skips and two deprecation warnings in 50.04 s. Real cryptography, local PDF and image rendering, ABI parsing, simulated chain responses, middleware and CORS ran. |
| Windows tests | Project Python 3.12.16 passed 102 with seven skips and two warnings in 83.31 s. Frontend lint, Vite build and four frontend tests passed. The seven blockchain tests passed, including in-process Hardhat deployment, reuse and ABI parity. No external Hardhat node was required. |
| Hosted configuration | On Windows, supplied existing Sepolia settings in memory with `RENDER=true`. Both health and readiness returned 200, uploads were closed, and two real Neon transactions demonstrated lock contention followed by release on rollback. No provider or chain writes. |
| Linux live read-only check | In the fresh pip environment, injected the existing Sepolia settings in memory before importing the app in Render mode. Both endpoints returned 200 through FastAPI TestClient. The Neon revision, Filebase RPC, contract and registrar passed. A separate authenticated Pinata listing succeeded. Neither a pending signer nonce nor an outstanding Sepolia submission was present. Recheck at handoff. |
| Linux server | A separate credential-free Uvicorn service bound `0.0.0.0` with one worker using the supplied test port. Under the limits below, health and allowed CORS preflight returned 200. Readiness correctly returned 503 without credentials. Time to health was 57.90 s, cgroup peak 152 MiB including the probe, CPU 6.102 s. The service was stopped after testing. |

Real Linux imports included pqcrypto 0.3.4, cryptography 51.0.1, psycopg 3.3.9, argon2-cffi 25.1.0, Pillow 13.0.0, pypdfium2 5.15.2 and web3 7.16.0. Mapped system libraries included glibc, libstdc++, libgcc and zlib. The isolated environment used normal distro runtime libraries and wheels. No compilation or Linux system package installation was needed.

### Resource probe

On a user systemd instance with CPU and memory delegation, run from the repository root with a Python 3.12 virtual environment containing the locked dependencies.

```bash
systemd-run --user --wait --pipe --working-directory="$PWD/backend" \
  -p MemoryMax=512M -p MemorySwapMax=0 -p CPUQuota=10% \
  "$PWD/.venv/bin/python" -u scripts/profile_render.py
```

The cgroup reported `memory.max=536870912` and `cpu.max=10000 100000`. Results below come from the separate offline workload in Linux temporary storage. Peak memory is cumulative across steps in that process, including temporary storage charged to the group. Do not add the rows. CPU time includes child processes. The server startup probe above ran separately.

| Workload | Elapsed s | CPU s | Cumulative peak MiB |
|---|---:|---:|---:|
| FastAPI imports and dummy Argon2id hash | 45.796 | 4.576 | 141.7 |
| Argon2id hash and verification | 8.598 | 0.859 | 143.6 |
| ML-KEM wrap and recovery, ML-DSA sign and verify | 0.106 | 0.014 | 143.6 |
| 25 MiB streamed AES-GCM encryption and decryption | 4.598 | 0.454 | 155.2 |
| 5 MiB through both provider adapters with mocked HTTP | 0.407 | 0.043 | 174.4 |
| Watermarked PDF preview | 6.516 | 0.663 | 174.4 |
| Watermarked PNG preview | 8.491 | 0.843 | 174.4 |
| Eight simultaneous authenticated identity requests, fixture database | 2.598 | 0.253 | 174.4 |

The job used 8.399 CPU seconds in 83.978 s with zero OOM events or swap. These measurements cover one synthetic workload, with 1600 × 1200 source images, real cryptographic operations, JWT verification and subprocess rendering. They exclude provider network latency, concurrent live Neon activity, Render cold-start scheduling, pathological inputs and sustained load. The successful runs establish compatibility in the tested environment only. Verify hosted health, readiness, authenticated access, end-to-end timings and memory under actual Render routing before opening the demo.

### Maximum-size upload and recovery of the Linux test environment

A separate cgroup with the same CPU, memory and zero-swap limits exercised the FastAPI test client with the hosted middleware and temporary opt-in registration and uploads. The existing workflow fixtures replaced Neon, the chain and both stores in memory. Real hashing, signing, encryption, multipart parsing and streamed download ran. A 25 MiB input returned 201 in 6.299 s and produced five 5 MiB chunks and a final 16-byte GCM tag chunk. Download returned 200 with the original SHA-256 in 3.999 s. A 25 MiB plus one byte upload returned 413. This test peaked at **372.2 MiB** including the client, fixture buffers and memory-backed temporary files. The complete job used 7.447 CPU seconds in 74.637 s. No swap or OOM events occurred. The timing excludes real network calls and receipt waits.

During the first dependency install, the Windows system drive filled and Ubuntu reported emergency read-only mode. After space was freed, C: had 22.07 GiB free and Ubuntu's ext4 root mounted read-write. A separate pytest run with temporary files on the Windows mount failed in the capture layer while truncating a temporary output file. All 11 deployment guard tests passed using the same mounted test copy with `TMPDIR=/tmp`. The full isolated Linux run above passed independently. Use Linux-native temporary storage in WSL.

## Live Sepolia integration, 14 December 2026

This run used the deployed [IntegrityRegistry](https://sepolia.etherscan.io/address/0x1f2902B0582AA68901623842166c09F10C588C97), a loopback FastAPI process, Vite and two isolated headless Microsoft Edge 159.0.4402.55 sessions. The server selected `SECURESHARE_NETWORK=sepolia`. It made no calls to Hardhat. There was no contract deployment or database migration. Timings below are individual observations in seconds from this workstation.

### Service checks

- Alchemy reported 11155111. The configured contract had 2,529 bytes of runtime code. The on-chain registrar matched the expected signer and there was no pending signer nonce at the start.
- Required settings validated without disclosing values. The Neon target, custody key, JWT secret and signer differed from the local profile. The isolated Neon database started with zero files at `0004_permission_levels`. The application limits were 25 MiB per upload and 5 MiB per chunk.
- Authenticated Pinata file listing and Filebase RPC version checks succeeded. The accounts share storage with local development. The test used no reset, bulk cleanup or direct unpin commands.
- Vite, `GET /health` and `GET /ready` returned 200. The first liveness probe during process startup reached the port before the listener was ready. Rechecking succeeded. Readiness checks Pinata configuration, so the authenticated listing and subsequent pin lookups were separate checks.

### Sepolia evidence

| File | Transaction | Block | Depth at independent check | Gas used | Effective wei per gas | Cost in Sepolia ETH |
|---|---|---:|---:|---:|---:|---:|
| Two-page PDF | [0x7ef97d4207256afddfaa18b281f255da7b79372b9296a4f50ac6fe21e04b8bfe](https://sepolia.etherscan.io/tx/0x7ef97d4207256afddfaa18b281f255da7b79372b9296a4f50ac6fe21e04b8bfe) | 12335430 | 11 | 350525 | 1032969 | 0.000000362081458725 |
| Binary | [0x5a339b4a662520d4bf471d0e9c84758e3a76fb55f1b7f1064c87e7d5499520ee](https://sepolia.etherscan.io/tx/0x5a339b4a662520d4bf471d0e9c84758e3a76fb55f1b7f1064c87e7d5499520ee) | 12335435 | 6 | 350525 | 977763 | 0.000000342730375575 |

Only two transactions were sent, with nonces 1 and 2. The starting balance was 5.314995979716111795 Sepolia ETH. The combined fee of 704,811,834,300 wei for 701,050 gas exactly reconciled to 5.314995274904277495 Sepolia ETH. This excludes the earlier deployment.

An independent HTTP JSON-RPC client used the same Alchemy endpoint, bypassing the registry adapter. For each Neon record it checked the chain, transaction hash, destination, sender, calldata, receipt success, canonical block hash and height, and all fields of the `Registered` event. A direct `eth_call` to `verify` returned true for the file UUID, version and digest. Etherscan links are for inspection. The evidence came from RPC.

### Timings and data integrity

| Operation in seconds | PDF, 23,785 bytes | Binary, 5,251,072 bytes |
|---|---:|---:|
| Edge upload through HTTP 201 | 60.311 | 54.901 |
| Prepare and sign | 1.041 | 1.117 |
| Submit signed transaction including network check | 0.119 | 0.148 |
| Receipt wait through two confirmations | 37.467 | 19.127 |
| Submission start through confirmed receipt | 37.586 | 19.275 |
| Commitment read-back | 0.802 | 0.591 |
| Edge owner download including SHA-256 comparison | 6.384 | 10.563 |
| Fresh Verify integrity request | 4.989 | 14.555 |

The receipt and read-back timings are inside the upload duration. Temporary timing wrappers observed the real service methods and state commits. Each upload confirmed both providers for every chunk before signing the manifest, waited for the successful receipt at depth two and verified the digest before committing `COMPLETED`. Neon held matching `CONFIRMED` records. The smaller upload spent longer waiting for blocks.

| File | Original and downloaded SHA-256 | Canonical signed manifest SHA-256 |
|---|---|---|
| PDF | `6c05a1fa728d515d6f65bd482ebf3c66930bce636c5030f22173de971ce3cf8f` | `ab508e8883f35049eab1e3fcb24c5625025fba15c804d2d948d75bb4389a3392` |
| Binary | `9431b73c2b398e64fa18b2f3cf4b38045deafaec1d09710e2ddebd62939fa75d` | `8d36119804dd2c0297f76ab39c4907087390ced4a237509997f0b3564e1abca2` |

The verifier checked the ML-DSA-65 signatures with the owner's public key, chunk order, size, digest, Pinata CID and whole ciphertext digest. Provider-specific custody lookups and direct reads verified all six objects. The encrypted PDF occupied 23,801 bytes. The binary split into 5,242,880 and 8,208 bytes. Both totals include the 16-byte GCM tag. The owner envelope recovered a 32-byte key and independent AES-GCM decryption with the expected authenticated context reproduced each original hash.

### Simulated outages with real storage

The isolated Python process injected a read exception in one adapter at a time and confirmed the fault was active. It called the backend verified-copy path with the real file owner, Neon metadata, Sepolia check and surviving provider. Its database transaction was rolled back. No physical outage was caused. With Pinata disabled, the fallback read Filebase once per chunk. With Filebase disabled, Pinata served every chunk first and no fallback was needed. All four results matched the original hashes.

| Disabled provider | PDF verified copy, s | Binary verified copy, s |
|---|---:|---:|
| Pinata | 3.916 | 6.387 |
| Filebase | 4.262 | 6.118 |

### Browser and access checks

Both disposable accounts registered with 201, received 401 for an incorrect password and authenticated with their own JWT. The browser exercised all three overview cards, list navigation, upload progress and processing, loading indicators, replica details, fresh verification and original downloads. File details displayed chain ID 11155111, the correct contract, transaction and manifest hash. The heading `Local Hardhat commitment` in `frontend/src/pages/FileDetails.jsx` is still inaccurate for Sepolia.

The PDF owner and recipient navigated two rendered pages. Edge verified PNG responses, `no-store` and footer pixels with and without a View Only watermark. The owner reached page one in 12.989 s and the restricted recipient in 16.705 s, including the metadata request. A separate first-page render of the verified PDF took 0.4342 s in the isolated worker. The recipient's direct page request after downgrade took 6.404 s.

Username lookup, Manage access, the Shared With Me list and Shared By username passed. The initial 404 became 403 for View Only downloads. Upgrade enabled a matching original download in 8.889 s. Downgrade restored 403 and left preview available. Distinct owner and recipient ML-KEM envelopes recovered the same file key. Permission changes kept the recipient envelope. Revocation removed it, removed the file from the recipient list and returned 404 for preview metadata, page one and download. Re-sharing generated a fresh envelope and restored preview.

### Cleanup and logout

Only the two files registered in this run were eligible. The first harness check stopped before issuing a delete because it expected a remote ID in the replica response. That endpoint supplies CIDs. The corrected check matched provider object IDs in Neon against hashes captured from the upload responses, repeated authenticated provider confirmations, checked for other Neon references and matched every provider, index and CID to the replica list and deletion preview. No application change was needed.

Edge confirmed deletion using the file details dialogs. The binary took 17.727 s and the PDF 11.268 s. Both returned HTTP 200 and `DELETED`. Owner download returned 409 and recipient download returned 404. The Activity page displayed the deletion. Neon retained both tombstones, audit entries and confirmed chain records. Both files had zero envelopes and zero active grants. All six replica rows were `REMOVED`. Independent post-cleanup checks found all three Pinata IDs returned 404 and all three Filebase lookups reported `PIN_MISSING`. Public IPFS caches and immutable chain history can persist.

Both accounts authenticated immediately before logout, received 204 from the browser logout and received 401 on replay of the old JWT. Neon held two revocation records. The two disposable users remain for audit history. There was no account reset or direct deletion from either database.

### Separate regression checks

With hosted and local-chain test flags disabled, Python 3.12 passed 89 tests with seven skips and two upstream deprecation warnings in 23.32 s. Frontend lint passed, Vite built 2,298 modules in 936 ms and all four frontend unit tests passed. These counts exclude the live two-file exercise above. The temporary live harness used the existing Edge and preview helpers with additional receipt, timing and cleanup checks. The generic browser scripts create other uploads and should not be rerun as a read-only check.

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
