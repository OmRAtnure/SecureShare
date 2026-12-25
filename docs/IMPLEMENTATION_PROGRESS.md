# SecureShare implementation handoff

## Persistent browser sessions · 25 December 2026

Closing the last tab previously removed the only available sessionStorage copies and stopped all BroadcastChannel responders. The new first-party HttpOnly cookie persists for the original 30 minutes. Browser login returns an empty 204. FastAPI checks the JWT and revocation on each protected call, requires a custom header for cookies and allowlists browser write origins. The frontend checks identity before private rendering and supports retry and token-free tab notifications. API clients retain bearer access. No database migration or changes to the cryptography, replication or registry.

- Python 3.12 backend suite passed 110 tests with seven opt-in skips and two dependency warnings. The cookie and Render suites passed all 17 cases after adding the development Swagger origin. Coverage includes signed expired, malformed and revoked credentials, non-renewal, wrong origin, missing header and CORS preflight.
- Frontend lint and production build passed, as did four unit tests and 20 controlled Edge tests. These include offline, 429 and 503 recovery, failed logout with retry and access rejection across tabs.
- Edge with a temporary persistent profile and actual Vite, FastAPI and isolated PostgreSQL 17 passed login, refresh, independent tabs, reopening after all application tabs closed, full process restart with the same credential, missing-header rejection, synchronized logout and invalid and revoked cookie replay. No API interception in this run.
- The two-user workflow used real local file processing, in-memory storage providers and a simulated registry. PDF raster preview, watermarking, page navigation, original download checks, permission changes, revocation, re-sharing, envelope checks, image/text/CSV previews, deletion and logout replay passed.
- The 25 MiB browser workflow passed with 26,214,400 bytes and matching owner and recipient download SHA-256 digests. The test reads the owner listing when Edge evicts a large request from its inspector cache. Its replica calculation includes the 16-byte authentication tag, which takes an additional chunk at this exact boundary.
- Pending after authorization only. Configure the exact Render UI origin and relative Vercel API base as documented in [RENDER.md](RENDER.md). Verify hosted cookie and Origin forwarding, expiry, full-size transfer timings, browser restart and logout with third-party cookies blocked. The hosted providers, Neon, chain and Vercel routing were not exercised in these runs. No push or deployment.

## Live cross-tab investigation · 25 December 2026

GitHub reported Vercel success for `423ea6b`. The production JavaScript at [SecureShare](https://secureshare-blush.vercel.app), `index-LAp4Cl_e.js`, matched the 381,862 bytes built from that clean revision with the public Render API base.

Edge ran two independent test sessions against the real Render API with no intercepted responses. Two disposable registrations and their authentication and audit records remain. No files were uploaded. The same accounts were reused in the local production build through a loopback proxy to Render.

| Check | Hosted 423ea6b | Local retry change |
| --- | --- | --- |
| Independent tab without opener, normal source | Opened My Files, identity 200 | Same, including refresh |
| Pause source JavaScript via DevTools until 1.15 s after first probe | Single request, login form appeared about 484 ms later, no destination identity check | Fourth request answered at about 1.50 s, identity 200, My Files retained |
| Sign out and replay against auth/me | Logout 204, both tabs empty, replay 401 | Same |

The pause reproduced a missed handoff, independently of backend availability. It does not establish why the original user's tab failed. Playwright kept both tabs visible. A separate Edge profile without focus emulation confirmed that a hidden, signed-out observer received messages even between freeze and resume events. Visibility alone did not reproduce the fault. An old frontend tab, separate storage partitions, no live peer or suspension beyond the retry window can still require sign-in.

The new request sequence shares one ID and stops on session resolution. The no-peer login screen can now take about 2.5 seconds to appear. Existing storage, FastAPI validation, JWT lifetime and server revocation are unchanged. Frontend lint, build, four unit tests and `node --test frontend/tests/tab-discovery.mjs` passed. Run that Edge timing regression after building the frontend, with loopback port 4173 free. It observes actual requests without answering them. The fix has only been tested locally against Render. Production retest is pending deployment.

## Cross-tab authentication · 25 December 2026

An independent tab had empty sessionStorage and redirected to login before it could discover a session. The React workspace now requests the active JWT from listening tabs via BroadcastChannel and validates it through FastAPI before rendering private routes. Login and session-ending messages synchronize tabs without changing JWT lifetimes or the revocation endpoint. See [browser session limitations](SECURITY.md#browser-session) for the 500 ms discovery window, suspended tabs and same-origin script risks.

Frontend lint and production build passed, as did four unit tests and all 20 controlled Edge tests in `frontend/tests/ui-states.mjs`. Independent tabs in one browser context retained a protected URL across refresh without a login form appearing. The suite checked an already-open login tab, expiry, authenticated 401s, logout before the revocation response, failed logout, messaging fallback and the existing restoration and file workflows. FastAPI responses were intercepted. Hosted multi-tab behavior and live revocation were not rechecked. No backend or deployment changes.

## Tab session restoration · 25 December 2026

The frontend now saves the access JWT in sessionStorage and reuses the protected route's FastAPI identity check on reload. This supersedes the historical memory-only behavior below. The [security notes](SECURITY.md#browser-session) document the additional XSS exposure, storage fallback and logout behavior.

Frontend lint and production build passed. All four unit tests and all 15 controlled Microsoft Edge tests in `frontend/tests/ui-states.mjs` passed. Coverage includes sign-in, dashboard, detail and preview reloads, pending validation, network failure, 429 and 503 retries, malformed and expired tokens, expiry while open, revoked sessions, authenticated 401s, unavailable storage, successful logout and unconfirmed revocation followed by refresh. The API responses were fixtures. Hosted refresh and live revocation remain unverified in this run. No backend or blockchain changes or live tests.

## Responsive workspace · 19 December 2026

The starting tree was clean at `84b6dd3`. Existing dashboard totals, routes, filename filters, permissions and owner usernames were retained. The [responsive review](evidence/responsive-2026-12-19/README.md) pairs 29 new local Edge screenshots with the 14 December hosted evidence.

- DashboardLayout, Navbar and Sidebar now provide compact navigation below 1024 px. FileTable uses stacked rows there. My Files keeps direct previews and shared files retain the owner's username and effective permission.
- FileDialog separates lookup, matched-person confirmation, current grants and revoked access. FileDetails separates primary actions, permissions, verification, chain, replica and removal controls. StorageNodes groups providers per chunk. FileUI shares icon, badge, action and complete-value copy controls.
- FilePreview keeps a frame visible during preparation, renders page skeletons and supports retry, direct page selection, fit to width and 50–300% zoom. The Python worker scales the embedded identity and UTC footer, measures fallback glyphs and keeps translucent marks across the page.
- UploadFile preserves the selected file and browser transfer bar during server processing. IntegrityLogs uses readable event names and current, authorized filenames from one audit query. Inaccessible entries retain a short, expandable ID. No migration, change to cryptography, grant enforcement, storage or chain writes.
- Frontend lint and build passed. Four unit tests, eight existing controlled Edge tests, eight responsive workflows (150 layout checks) and both two-account browser workflows passed locally. Python 3.12.16 reported 104 passed, seven opt-in skips and two deprecation warnings. See the [test log](TESTING.md) for isolation and [case register](TEST_CASES.md) for defect status.

Local verification is complete. The hosted deployment is unchanged. Outstanding work includes real phone keyboard, screen reader and document readability checks, then a hosted smoke test after an approved deployment. Provider metering, multi-user load and resource analysis remain separate future work.

## Hosted application verified, 14 December 2026

**Current status — supervised desktop demo ready.** The operator deployed the [Vercel site](https://secureshare-blush.vercel.app) and [Render API](https://secureshare-09d2.onrender.com/ready). This entry supersedes the deployment and startup instructions in older milestones. The existing registry, Neon database, Pinata and Filebase settings remain in place. The reviewed Git baseline was `64cc5ec`. No source, configuration, contract or deployment changes were made in this testing phase.

| Area | Run `5fab257f` |
|---|---|
| Public services | Health, readiness, exact-origin CORS and direct navigation passed. First health 42.459 s, warm 0.273 s. Edge recorded 140 Render fetch/XHR starts and zero local requests. |
| Hosted workflow | Two accounts, two uploads, two fresh integrity checks and three matching original downloads. Username and Shared By, restricted pages, upgrade, downgrade, revoke and re-share passed. The two login sessions were revoked and replay was denied. |
| Blockchain and storage | Two [confirmed Sepolia registrations](TESTING_REPORT.md#sepolia-receipts), 701,050 gas and 640,841,722,850 wei. PDF upload 27.959 s, binary 32.640 s. Both signatures, authenticated decryption and all six provider reads matched. |
| Cleanup | Only the two session files were deleted through the owner UI. Three Pinata 404 and three Filebase PIN_MISSING responses. No active grants or envelopes remained for these files. User accounts, audit history, revocations, tombstones and commitments remain. |
| Regression | Windows Python 3.12 passed 102 tests with seven opt-in skips and two dependency warnings in 34.26 s. Frontend lint, build and four units passed. Prior Linux and contract results below were retained without rerunning the live suites. |
| Documentation | [Report and timings](TESTING_REPORT.md), [case register](TEST_CASES.md), [reproduction notes](TESTING.md#hosted-verification-14-december-2026) and [selected Edge screenshots](evidence/hosted-2026-12-14/). |

**Open work.** Address narrow file and CID columns, the static Hardhat label and default phone preview readability in a separate implementation phase. Review sidebar space and action spacing. Confirm touch behavior on hardware. Inspect actual Render CPU, memory, restarts, OOM, cold-start and failure telemetry and provider quotas when authorized monitoring is available. Maintain one signer and review persistent usage and spending controls before unrestricted access. The Linux measurements below apply only to the local simulation. [Full limitations and proposed fixes](TESTING_REPORT.md#defects-and-remediation)

## Render Free preparation, 14 December 2026

**Ready for a supervised staging deployment.** Follow the [manual Render guide](RENDER.md) after the operator authorizes source publication and deployment. The current repository changes are local. No Render service, frontend deployment, contract deployment, blockchain transaction, schema change, key rotation or storage cleanup was performed during this phase.

| Area | Result |
|---|---|
| Packaging | Python 3.12.16 native runtime with 75 Linux wheels. A clean pip build and dependency check passed. Windows-only pywin32 marker. A checked-in registry ABI removes the server's Hardhat build dependency. Contract tests check ABI parity. |
| Linux integration | Read-only checks with the current Sepolia profile passed for health, readiness, authenticated Pinata access, Filebase, Neon and the deployed registry. No outstanding submission or pending nonce at check time. Recheck before rollout. |
| Hosted profile | Environment-only Sepolia settings, exact CORS origins, one Uvicorn worker, one preview worker, 25 MiB uploads, 5 MiB chunks, 224 MiB preview address-space limit and 30 s child deadline. Ordinary frontend timeout 180 s and transfer timeout 15 minutes. |
| Safety | Registration and upload default to disabled on Render. Process-local request limits and admission controls bound expensive work. An advisory lock and unresolved hash check coordinate signing across processes using the same Neon database. Real Neon contention and rollback checks passed without writing records. |
| Tests | Windows and Ubuntu each passed 102 backend tests with seven skipped and two warnings. Seven contract and deployment tests passed. Frontend lint, production build and four unit tests passed. The separate mounted-drive pytest capture issue was resolved with native Linux temporary storage. |
| Resource checks | Under 512 MiB, no swap and 0.1 CPU, Uvicorn health took 57.90 s with a 152 MiB peak. The offline probe peaked at 174.4 MiB and the maximum-size test at 372.2 MiB. No OOM events. The 25 MiB download matched and 25 MiB plus one byte returned 413. See [measurement scope and timings](TESTING.md#render-preparation-14-december-2026). |

**Outstanding checks.** The dashboard cannot use unpublished commits. Stop any local Sepolia writer before hosted startup. Keep registration and uploads closed for first boot. Verify the assigned host's cold start, memory, ingress, TLS, outbound provider connectivity, readiness and CORS. After confirming exclusive signer ownership, authorize one disposable hosted workflow to verify actual upload duration, receipt handling, preview, download and controlled cleanup. No public enrollment until persistent quotas, throttling and spending controls are addressed. A restart can require operator reconciliation. Retain the existing deployment and secrets.

### Changed files in this phase

| Area | Paths |
|---|---|
| Runtime | `backend/requirements.lock`, `backend/app/core/config.py`, `backend/app/core/demo.py`, `backend/app/main.py` |
| Chain and upload | `backend/app/services/blockchain/IntegrityRegistry.abi.json`, `backend/app/services/blockchain/registry.py`, `backend/app/services/files.py` |
| Previews | `backend/app/services/preview.py`, `backend/app/services/preview_worker.py` |
| Tests and measurements | `backend/scripts/profile_render.py`, `backend/tests/test_render.py`, `backend/tests/test_registry.py`, `backend/tests/test_workflows.py`, `blockchain/test/registry.test.mjs` |
| Frontend timeouts | `frontend/src/services/api.js`, `frontend/src/services/useResource.js` |
| Documentation | `README.md`, `docs/RENDER.md`, `docs/API_DOCUMENTATION.md`, `docs/BLOCKCHAIN_DESIGN.md`, `docs/TESTING.md`, `docs/IMPLEMENTATION_PROGRESS.md` |

## Live Sepolia application test, 14 December 2026

**The operator has deployed the registry and configured the isolated Sepolia profile.** This supersedes the preparation checklist below. Preserve the profile and deployment record. No redeployment is needed. See the [live evidence, transaction links, hashes and timings](TESTING.md#live-sepolia-integration-14-december-2026).

| Area | Measured result |
|---|---|
| Services | Sepolia 11155111, registrar, deployed code, isolated Neon revision `0004_permission_levels`, Pinata and Filebase passed. Loopback API health and readiness and Vite returned 200. |
| Transactions | Exactly two successful registrations at blocks 12335430 and 12335435. Raw RPC matched Neon, the events and signed manifests. Total 701,050 gas and 0.000000704811834300 Sepolia ETH. Remaining 5.314995274904277495 Sepolia ETH. |
| Edge and crypto | Two accounts and two uploads. PDF 60.311 s, binary 54.901 s. Both originals matched on download. Two owner integrity checks passed. The two-page PDF passed watermark, username, permission changes, revocation and re-sharing checks. |
| Storage | Six authenticated pin lookups and direct content checks across three encrypted chunks. Four successful verified recoveries with injected adapter failures and real surviving providers. |
| Cleanup and logout | Both application deletions returned 200. All six managed replicas were independently confirmed absent. No active grants or envelopes remained. Both logouts returned 204 and both revoked tokens returned 401. Two disposable user records, audit history, file tombstones and commitments remain. |
| Regression | Separate offline backend run 89 passed, 7 skipped, 2 dependency warnings. Frontend lint, build and four tests passed. |

**Next phase.** Prepare a Render staging build and repeat smoke tests there. No hosted backend or frontend deployment was attempted. The backend expects the ignored compiled registry artifact, so build the pinned Solidity contract during packaging or supply its ABI. The Windows freeze in `backend/requirements.lock` unconditionally lists `pywin32`. Use the platform marker in `backend/requirements.txt` or a verified Linux lock. Test Python 3.12 native crypto and PDF dependencies, subprocess memory limits, temporary disk space and request duration with the target runtime. Configure the Sepolia environment via the host secret store. Use one exclusive writer and stop local writes before using the same signer elsewhere. Separate hosting origins need explicit API routing and an appropriate CORS policy. Check the UI's remaining Hardhat heading before a public demonstration.

The current storage accounts span two databases. A database reference check only sees its own installation. Keep reset operations disabled and isolate storage credentials or projects before broader testing. No UI, cryptographic, API, contract or schema changes were made in this test phase.

## Blockchain deployment preparation, 14 December 2026

**Resume with the [Sepolia runbook](BLOCKCHAIN_DESIGN.md).** The ignored `backend\.env.sepolia` contains placeholders. Enter the dedicated signer, expected public registrar and Alchemy endpoint locally. Run the read-only preflight and review the balance and fee estimate. The operator controls the first broadcast. No Sepolia calls, application deployment, database migration, hosted writes, resets, key regeneration or push were performed during this phase.

| Check | Measured outcome |
|---|---|
| Project Python 3.12.16 | 90 passed, 6 skipped, 2 dependency deprecation warnings in 20.36 s. Four Neon tests, one Pinata test and the combined hosted workflow stayed disabled. |
| Existing Hardhat HTTP registry | Verified chain 31337, bytecode and registrar. The real Web3 upload, receipt, verified download, sharing and revocation workflow passed with mock database and storage. Runs added disposable commitments to the running local chain. |
| Deployment and contract | 7 passed in 1.85 s including disposable Hardhat deployment and reuse, contract permissions and sequential versions, simulated Sepolia preflight, signed creation, failure and registrar checks. |
| Backend network and failure tests | Both chain-bound signatures, wrong chain, invalid addresses, missing code, signer mismatch, balance, pending nonce, lost response, reorg, receipt failure, replay, commitment mismatch and cross-network refusal passed. A separate offline profile check selected Sepolia over an inherited Hardhat ID. |
| Frontend | ESLint passed. Vite built 2,298 modules in 1.09 s. All 4 tests passed. UI unchanged. The existing Local Hardhat heading remains a limitation on Sepolia. |

**Outstanding live checks.** Verify the new CLI with Alchemy, then manually deploy, confirm the actual receipt and registrar and preserve the transaction hash. Later, use an empty isolated Neon database, separate Pinata project and dedicated Filebase bucket to check a disposable upload, both pins, Sepolia read-back, download and profile switching. One worker per exclusive signer remains required. Confirmation waits serialize writes. Uncertain transactions require manual reconciliation. [Test commands](TESTING.md)

### Changed files

| Area | Files |
|---|---|
| Profiles and API | `backend/.env.example`, `backend/sepolia.env.example`, `backend/app/core/config.py`, `backend/app/main.py` |
| Registry and uploads | `backend/app/services/blockchain/registry.py`, `backend/app/services/files.py` |
| Backend tests | `backend/tests/test_registry.py`, `backend/tests/test_workflows.py` |
| Deployment and tests | `blockchain/package.json`, `blockchain/scripts/deploy.mjs`, `blockchain/scripts/deployment.mjs`, `blockchain/test/deployment.test.mjs` |
| Documentation | `README.md`, `docs/API_DOCUMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/BLOCKCHAIN_DESIGN.md`, `docs/TESTING.md`, `docs/IMPLEMENTATION_PROGRESS.md` |

The original loopback guard and fixed 31337 signer, local-only deployment and funding, fixed 45-second receipt wait and local readiness label were the main runtime assumptions. The Hardhat config, suppressed node wrapper, original Solidity test and local profile intentionally retain the local settings. Sepolia uses the same compiled Solidity artifact via ethers. No new Hardhat network plugin, database columns or contract changes were needed.

## Dashboard navigation, loading states and owner names, 14 December 2026

Dashboard cards now link to their corresponding lists. Shared With Me shows the owner's username and access level. Selecting a filename opens file details with the authorized preview and download actions. My Files and recent uploads retain their direct preview links. Filename search and extension filters remain available. Owner-username search and filtering are future scope.

The upload, list and detail API responses include `owner_username`. The list query selects the owner's username in the same query as the file and permission. The UI reuses accessible skeletons and motion-sensitive indicators. Transfer progress measures browser bytes, and a separate processing status lasts until the server replies.

| Check | Measured outcome |
|---|---|
| Python 3.12.16 default suite | 60 passed, seven opt-in skips and two dependency deprecation warnings in 24.93 seconds. Coverage includes owner identity on upload and detail, allowed previews, blocked original downloads, level changes and revocation. |
| Live Neon file listing | One targeted test passed in 14.58 seconds. It exercised owner and recipient rows, pagination, a permission upgrade and disappearance after revocation. The transaction rolled back all fixture rows. |
| Frontend | Lint passed, Vite built 2,298 modules and four unit tests passed. |
| Microsoft Edge | Eight controlled browser tests passed in 15.46 seconds. Checks included all three card destinations, both file table layouts, filename search and filters, loading and retry, duplicate submission prevention, preview navigation, downloads, verification, changing grants and revocation. |

The local FastAPI and Hardhat listeners were offline at inspection. This pass used live Neon separately from the controlled Edge workflow. The complete browser workflow against both providers and the local chain remains an opt-in check via `npm.cmd --prefix frontend run test:previews`. [Reproduction commands](TESTING.md#workspace-navigation-and-file-ownership)

### Files changed

- Backend under `backend/` — `app/api/v1/routes.py`, `app/schemas/api.py`, `tests/test_database.py`, `tests/test_workflows.py`.
- React shell and components under `frontend/src/` — `App.jsx`, `components/Loading.jsx`, `components/ResourceState.jsx`, `components/StatCard.jsx`, `components/FileTable.jsx`, `components/FileDialog.jsx`.
- Pages under `frontend/src/pages/` — `AuthPage.jsx`, `Dashboard.jsx`, `FileDetails.jsx`, `FilePreview.jsx`, `IntegrityLogs.jsx`, `MyFiles.jsx`, `StorageNodes.jsx`, `UploadFile.jsx`.
- Browser tests under `frontend/tests/` — `ui-states.mjs` and `live-browser.mjs`.
- Documentation — `README.md`, `docs/API_DOCUMENTATION.md`, `docs/TESTING.md`, `docs/IMPLEMENTATION_PROGRESS.md`.

## Recipient permission levels and protected previews, 12 December 2026

The API enforces owner, view-only and view-and-download access. Manage Access shows usernames and supports in-place permission changes. The viewer requests verified metadata and one raster page at a time with the user's bearer token. Restricted pages contain server-rendered viewer and time watermarks. [Contracts and manual Postman requests](API_DOCUMENTATION.md#test-protected-previews-in-postman) · [Trust boundary and limits](SECURITY.md#preview-access)

**Neon migration.** The transactional upgrade to `0004_permission_levels` compared the old columns of every application row before committing. Counts and row fingerprints matched across eleven tables. Both old grants received VIEW_DOWNLOAD, one active and one revoked. Preserved counts were 7 users, 7 user-key records, 2 files, 5 chunks, 10 replicas, 2 manifests, 2 envelopes, 2 grants, 2 chain records, 39 audit events and 4 revoked tokens. Readiness returned 200 after the API restart. On resume, the configured database was still on 0004.

**Automated verification.** The full live-enabled Python 3.12 run passed 63 tests in 257.18 seconds with two dependency deprecation warnings. Three additional fixture cases checked unsupported, malformed and oversized previews and preservation of the downloadable original. After those additions the default suite passed 60 tests with six opt-in skips in 28.35 seconds. Frontend unit tests passed 4/4. Edge with controlled responses passed 5/5, including PNG page navigation, released Blob URLs and token rejection. ESLint passed and Vite built 2,297 modules. The project environment passed pip check.

**Interrupted run.** On resume the earlier Edge run had left one disposable PDF completed with a view-only share. The file-scoped cleanup service released its two managed pins. Its tombstone reports DELETED with both replica records REMOVED. Test accounts, audit records and immutable local commitments follow normal application retention.

**Live browser and API verification.** Two separate Edge sessions registered users and opened both pages of a 23,785-byte PDF. The browser checked the PNG response signature and no-store header, tested for rasterized watermark glyphs on the restricted rendition, and compared both authorized original downloads with source SHA-256 `911bf8e11d0fe2de6d789446d31791348c305689ed11d66128de0f6e6ada51a4`. The owner used the username-based form to share, upgrade, downgrade, revoke and share again. Direct API checks returned 403 on view-only download and 404 on revoked metadata/preview access and download as covered by the browser and backend suites. A scoped Neon inspection confirmed unchanged custody and integrity records across level changes, removal of the recipient envelope on revocation and a fresh envelope after re-sharing. Sign-out and token replay checks passed for both sessions.

The same live run uploaded PNG, TXT and CSV fixtures and checked each view-only PNG response through the API. Final Neon inspection counted four DELETED fixture files and eight REMOVED managed replica records. Readiness returned 200. During the first resumed test, the revocation assertion used an exact text match on an alert that also included a Retry button. The server had already denied access. That fixture was cleaned up, the selector was corrected, and the complete subsequent run exited 0.

**Operational limits.** The requested live workflow completed on Windows with Edge, Neon, Pinata, Filebase and loopback Hardhat. Timeout, malformed input and size-limit rejection were tested with controlled fixtures. This run did not simulate a production sandbox or quantify sustained load. A restricted recipient can retain rendered pixels. File verification and provider retrieval run again on every preview page.

### Changed-file inventory

| Area | Paths |
|---|---|
| Backend API and access | `backend/app/api/v1/routes.py`, `backend/app/main.py`, `backend/app/models/tables.py`, `backend/app/schemas/api.py`, `backend/app/services/files.py` |
| Rendering and dependencies | `backend/app/services/preview.py`, `backend/app/services/preview_worker.py`, `backend/requirements.txt`, `backend/requirements.lock` |
| Migration | `backend/migrations/env.py`, `backend/migrations/versions/0004_permission_levels.py`, `backend/scripts/migrate_permissions.py` |
| Backend tests | Under `backend/tests/`: `test_database.py`, `test_live_logout.py`, `test_workflows.py`, `test_previews.py`, `inspect_preview_fixture.py` |
| Frontend | `frontend/package.json`, `frontend/src/App.jsx`, `components/FileDialog.jsx`, `components/FileTable.jsx`, `pages/FileDetails.jsx`, `pages/FilePreview.jsx`, `pages/MyFiles.jsx`, `services/permissions.js` and `services/useResource.js` under `frontend/src/` |
| Edge tests | Under `frontend/tests/`: `live-browser.mjs`, `preview-checks.mjs`, `ui-states.mjs` |
| Documentation | `README.md`, `PROJECT_SPEC.md`, and the API, architecture, schema, security, testing and implementation progress documents under `docs/` |

## React workspace integration, 11 December 2026

The imported frontend contained a React Router shell, sidebar and navbar, dashboard cards, file filters, sharing and deletion dialogs, and a drag-and-drop picker. The records and action feedback were local samples. Activity and incoming shares were placeholders, and the storage prototype described three fictional nodes. Tailwind and its Vite plugin were already declared. There was no nested frontend repository. Git ignores dependency trees, build outputs and actual environment files.

The workspace now reads live metadata and audit records, authenticates with FastAPI, and performs the upload, download, permission, deletion and verification workflows. File details show the local receipt and owner-only recorded replica information. Shared With Me reuses the file table with recipient actions. The frontend holds its bearer token in memory. See the [startup instructions and manual walkthrough](../README.md). Frontend and backend checkpoints are `41f0106` and `ed8e6d2`.

| Verification | Measured result |
|---|---|
| Dependencies and production build | Final `npm install` succeeded with the updated lockfile. Vite 8.4.1 built 2,295 modules in 1.68 seconds. ESLint exited 0. |
| Frontend unit tests | 4 passed. Covered complete pagination, failed later pages, safe download names and extension filters. |
| Edge with controlled API responses | 4 passed. Covered mobile loading and retry, in-memory session loss on reload, server-revoked sessions, logout network failure, upload size validation, partial upload inspection and HTTP 202 cleanup followed by retry. |
| Real browser and hosted services | Two Edge sessions registered and signed in through Vite and Uvicorn. A 5,243,904-byte file produced 2 chunks and 4 confirmed pins. The UI displayed the Hardhat receipt, ran verification, and downloaded the file for its owner and then its grantee. Both downloaded files matched the original SHA-256, `b169a4fb50a0b65331208aa9fbfd3c72270fb44a976c9fff756dbe34ca6c7cdd`. |
| Access, cleanup and audit | API requests with the recipient token were denied before sharing and on owner-only replica inspection. The browser confirmed username sharing, showed the revoked permission, rejected a subsequent recipient download, showed the empty shared list, previewed and completed owner deletion, and displayed the DELETE audit event. Both UI logouts succeeded and API replay returned 401. |
| Python 3.12 regressions | Default suite passed 39 tests with 5 opt-in skips and 2 dependency warnings in 8.77 seconds. The live Neon concurrent-logout regression separately passed in 38.97 seconds. The earlier full live backend run is recorded below. |

The first browser attempt selected a file before the upload-limit request finished and did not submit it. The test now waits for the displayed size limit. The successful run deleted its disposable file through the normal owner workflow. Disposable registrations and normal database audit, tombstone and local chain history remain. No development reset was performed.

**Remaining live checks and limitations.** Provider outages and pending cleanup were simulated in this phase. The browser run exercised healthy real providers. The earlier backend milestone covers retrieval failover and direct provider unpin checks. This run verified the backend deletion result through the UI. Users must sign in again after reload. Offset pagination loads all visible metadata for totals and filters, and downloads buffer plaintext in browser memory. Exact username lookup reveals whether a guessed name exists to an authenticated user. Keep the current Hardhat process running to retain this chain's history.

### Changed files

| Area | Paths |
|---|---|
| Phase and documentation | `AGENTS.md`, `PROJECT_SPEC.md`, `README.md`, `docs/API_DOCUMENTATION.md`, `docs/SECURITY.md`, `docs/IMPLEMENTATION_PROGRESS.md`, `frontend/README.md` |
| Backend | `backend/app/api/v1/routes.py` and `backend/tests/test_api.py`. Added authenticated exact username lookup and the configured upload byte limit. No schema migration. |
| Frontend setup | Under `frontend/`: `.gitignore`, `index.html`, `public/favicon.svg`, `package.json`, `package-lock.json`, `eslint.config.js`, `vite.config.js` |
| React shell | Under `frontend/src/`: `main.jsx`, `App.jsx`, `index.css`, `layouts/DashboardLayout.jsx`, `components/Navbar.jsx`, `components/Sidebar.jsx`, `components/StatCard.jsx` |
| File and activity UI | Under `frontend/src/`: `components/FileTable.jsx`, `components/FileDialog.jsx`, `components/ResourceState.jsx`, `pages/AuthPage.jsx`, `pages/Dashboard.jsx`, `pages/MyFiles.jsx`, `pages/UploadFile.jsx`, `pages/FileDetails.jsx`, `pages/StorageNodes.jsx`, `pages/IntegrityLogs.jsx` |
| Integration and tests | Under `frontend/src/services/`: `api.js`, `session.js`, `format.js`, `useResource.js`. Under `frontend/tests/`: `workspace.test.mjs`, `ui-states.mjs`, `live-browser.mjs` |

## Per-token logout

At the logout milestone the development database reached revision `0003_revoked_tokens`. Migration preserved all previous table counts and Alembic reported no schema drift. The reset utility derives its scope from ORM metadata. Its read-only preview included all eleven application tables.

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
