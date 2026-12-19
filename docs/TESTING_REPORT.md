# SecureShare testing report

## Local responsive retest · 19 December 2026

This retest covers the working tree following `84b6dd3`. The hosted report below remains a record of the 14 December deployment. The [before and after gallery](evidence/responsive-2026-12-19/README.md) compares hosted captures with controlled local Edge fixtures. [Test setup and regression results](TESTING.md) describe the separate two-account checks.

| Width in CSS pixels | Layout checks passed | Observed behavior |
| --- | ---: | --- |
| 320, 360, 390, 430 | 20 each | Drawer, stacked rows, full-screen dialogs, form visible with reduced height |
| 768 | 19 | Drawer, stacked rows, centered access dialog |
| 1024, 1366, 1440 | 17 each | Desktop sidebar, tables, shared owner and permission columns |

All 150 sampled states passed root and dialog width, horizontal control bounds and pairwise control overlap checks. The initial run found a mobile filename link extending into the actions button. Reserving space outside the link removed the overlap. The retest also checked long names, full CID inspection and copying, confirmation controls, preview retry, internal zoom scrolling, focus revalidation after revocation, and retained 100% file transfer progress. Synthetic delays represent test inputs and have no bearing on production latency.

**Defect status.** V03 and V04 passed locally for owned, recent, shared and replica layouts. V05 passed for Sepolia (11155111), Hardhat (31337) and a neutral unknown chain, including transaction link checks. Navigation now collapses below 1024 px and delete controls have separate targets. V07 improved with a readable footer, page selection and zoom, but small source text on a whole page can still require zoom. Physical handset readability remains open. All deployment findings remain unverified on the hosted site until release. Cold-start attribution, quotas, capacity and live resource usage are unchanged.

## Historical hosted report · 14 December 2026

**14 December 2026 · Full application · Hosted run 5fab257f**

**Verdict — ready for a supervised desktop demonstration on Sepolia.** Both hosted files survived encryption, replication, on-chain registration, fresh verification and byte-for-byte recovery by SHA-256. The restricted user obtained watermarked pages and could download the original only after permission was granted. Both application deletions and JWT revocations were independently confirmed. The deployment still has a misleading network label and severe narrow-screen table wrapping. Evidence for unrestricted public use, sustained capacity and provider quotas is incomplete.

[Case register](TEST_CASES.md) · [Commands and original measurements](TESTING.md) · [Milestones and remaining work](IMPLEMENTATION_PROGRESS.md) · [Hosted timings](#performance-comparison) · [Open findings](#defects-and-remediation)

## Objectives and scope

The acceptance question was whether an owner can store a file, prove its integrity, delegate precisely the intended access and withdraw managed access using the deployed site. Secondary objectives were to distinguish independent custody from gateway availability, check the transition from Hardhat to Sepolia, measure user-visible latency and assess free-tier and mobile limitations. The scope follows [the project specification](../PROJECT_SPEC.md) and [replication extension](REPLICATION.md). SecureShare-Lite is excluded throughout.

The latest exercise used the operator's existing Vercel, Render, Neon, Pinata, Filebase and Alchemy configuration. No local web service, Hardhat listener or second Sepolia writer was started. Only the hosted application wrote the two registrations to Sepolia. No deployment, configuration change, application source change, database reset, deliberate hosted fault, stress test or direct provider deletion was performed.

## Methods and evidence

| Level | Method | What the result establishes |
|---|---|---|
| Unit | pytest, Node test runner, in-process Solidity tests | Primitive correctness, validation, state transitions and rejection paths in defined fixtures |
| Integration | FastAPI TestClient with explicit test doubles or selected real adapters, PostgreSQL migrations, real Hardhat RPC, authenticated provider lookups | Compatibility of the particular components enabled in each run |
| System | Windows service checks, native Linux runtime and isolated cgroups, controlled Edge responses | Packaging, middleware, UI error handling and bounded workloads |
| End to end | Independent owner and recipient Edge contexts using actual APIs, plus scoped evidence checks | User-visible completion, permissions, stored evidence and cleanup for the recorded fixtures |
| Manual review | Operator-reported deployment, visual inspection of actual Edge captures, inspection of code and historical records | Layout, misleading labels and operational interpretation. Documented Postman walkthroughs alone do not count as executions. |

Browser workflows were automated in headless Microsoft Edge 159.0.4402.55 with Playwright on Windows. Hosted interactions ran from 23:17:42 to 23:23:25 IST on 14 December, after the public probes. The two browser contexts used disposable identities and held credentials in memory. Direct checks used the same user permissions. A separate Python 3.12 client read the two scoped Neon records, provider receipts and chain data without serving the application. It reused project primitives and adapters, so this is a cross-check against the hosted API, not a separate cryptographic implementation. Screenshot review used normal desktop rendering at four viewport sizes.

The clean local reference at the start was `64cc5ec` on `main`. This identifies the reviewed SPA routing and source. Provider build SHAs were unavailable. Historical revisions below identify the source or the checkpoint recording the result. The [test-case register](TEST_CASES.md) separates Pass, Fail, Skipped and Not Tested. A rejected invalid action can pass its case.

## Regression history

All dates are in December 2026. Suites evolved, focused tests overlap full runs and the same tests ran on multiple platforms. **Do not sum these rows.** A prior checkpoint remains evidence for its original environment, even when the current offline run skipped the live adapter.

| Date | Git checkpoint | Environment and measured result |
|---|---|---|
| 7 | `c0db6aa` | Windows 11 25H2, Python 3.12.16, Node 24.16.0. 21 Python passes, 3 missing-credential skips, 2 warnings. One Solidity test passed. Real Hardhat plus database and storage doubles. Readiness correctly returned 503. |
| 7 | `0ec4427`, `cc2ab46`, `b59bc72` | Pinata gateway fix and signature test. Three selected real Neon, Pinata and Hardhat tests passed in 108.86 s, 22 deselected, 2 warnings. Readiness 200. |
| 10 | `022b93c`, `888e366` | Replication with real Filebase, Pinata, Neon and Hardhat. 38 passed in 191.94 s with 2 warnings and one contract test passed. Two later focused cases passed. The 14-case cleanup run overlaps this evidence. |
| 10 | `0494b3d` | Per-token logout. Focused 11 passed. Full live 43 passed in 273.27 s with 2 warnings after correcting the test connection. |
| 11 | `ed8e6d2`, `41f0106`, `f5d513a` | Workspace. 39 passed, 5 skipped, 2 warnings in 8.77 s. Separate Neon concurrency case passed in 38.97 s. Four frontend units, four controlled browser cases, lint, build and real two-user Edge workflow passed. |
| 12 | `912b2f8`, `b7ebb91`, `3f21608` | Grants and previews. Live 63 passed in 257.18 s with 2 warnings. After three more fixtures, default 60 passed, 6 skipped in 28.35 s. Four frontend units, five controlled browser tests, lint, build and live Edge passed. |
| 14 | `3f65da9`, `bef1500` | Owner names and dashboard. 60 passed, 7 skipped, 2 warnings in 24.93 s. Real Neon listing passed in 14.58 s with rollback. Eight controlled Edge cases passed in 15.46 s. Lint, build and four units passed. |
| 14 | `36697ad`, `0b0bf94`, `b1bfe56` | Network selection. 90 passed, 6 skipped, 2 warnings in 20.36 s including real Hardhat RPC. Seven contract/deployment tests passed in 1.85 s, plus four frontend units, lint and build. Sepolia failure paths at this stage were simulated. |
| 14 | `af775f0` | Local Vite and FastAPI with real Sepolia and both providers. Two files passed. Separate offline regression 89 passed, 7 skipped, 2 warnings in 23.32 s. Frontend lint, build and four units passed. |
| 14 | `3e055e1`, `9d528b6`, `c286de3` | Render preparation. Ubuntu 102 passed in 50.04 s and Windows 102 passed in 83.31 s, each with 7 skipped and 2 warnings. Seven contract tests including ABI parity, lint, build and four frontend units passed. |
| 14 | `64cc5ec` | Hosted run below. Separate Windows offline regression **102 passed, 7 skipped, 2 warnings in 34.26 s**. ESLint passed, Vite 8.4.1 built 2,298 modules in 1.59 s and all four Node units passed. |

The latest skips were four database cases, a standalone Pinata case, the real local RPC workflow and the combined live Hardhat workflow. The two upstream warnings concern Starlette TestClient with httpx and websockets. The deployment exercise did not repeat the contract suite or earlier controlled Edge suites. See the [chronological evidence by phase](IMPLEMENTATION_PROGRESS.md) and [original test log](TESTING.md).

## Component and integration coverage

### Cryptography and application security

- [Primitive tests](../backend/tests/test_crypto.py) used real ML-KEM-768 encapsulation and decapsulation, ML-DSA-65 signing and changed-message rejection, and AES-256-GCM streams. Empty and multi-block inputs, incorrect authenticated context, a flipped tag and the byte limit were exercised. Envelope recovery binds the recipient and file context. HKDF and backend custody protect per-recipient key recovery.
- [API tests](../backend/tests/test_api.py) covered credential redaction, TLS settings, safe filenames, password handling, mandatory JWT claims, token uniqueness in the same second and denial on revocation-store failure. The hosted workflow exercised the normal login and grant boundaries only. No production records were modified to simulate corruption.
- [Workflow tests](../backend/tests/test_workflows.py) mixed real cryptography with fixture services. On 7 December, separate changes to an isolated live dummy signature and chunk digest each caused 409. Restoring the fixture restored verification. Repeat upload identity also returned 409. The backend must be trusted with plaintext and keys. This evidence does not imply client-side encryption or an independent security audit.

### Database, authentication and authorization

The first Neon checks verified schema drift, a persisted user/key relationship, unique and foreign key constraints and rollback. Revision `0002_chunk_replicas` represents old Pinata receipts as legacy records. The `0003_revoked_tokens` upgrade preserved earlier counts. In [the live logout regression](../backend/tests/test_live_logout.py), two concurrent attempts on one JWT produced one 204 and one 401, a single revocation row with original expiry and one success audit event. Other tokens remained usable. Replay across protected route families returned 401.

At `0004_permission_levels`, fingerprints of the old columns matched across eleven tables. Both legacy grants received View & Download while preserving active and revoked states. The [migration and listing tests](../backend/tests/test_database.py) covered old grant states, authorized owner names, pagination, upgrade and revocation. The detailed [migration counts](IMPLEMENTATION_PROGRESS.md#recipient-permission-levels-and-protected-previews-12-december-2026) belong to the development database. The Sepolia profile has a separate database.

### Registry and distributed storage

[Solidity tests](../blockchain/test/registry.test.mjs) and [deployment checks](../blockchain/test/deployment.test.mjs) exercised registrar restrictions, the registration event, digest lookup, version sequence, preservation of earlier versions, deployment reuse and ABI agreement. The [Python registry suite](../backend/tests/test_registry.py) checked chain-bound signing, code, wrong registrar, pending nonce, insufficient balance, failed receipts, reorganization or insufficient depth and lost responses. Simulated faults exercised rejection and reconciliation. Real chain success is documented separately below.

In the 7 December single-provider run, 1,260,000 bytes produced ordered chunks of 1,048,576 and 211,440 encrypted bytes. On 10 December the replicated run checked four real receipts and fetched both chunks from both providers. Both CIDs agreed for each chunk in that sample. The design validates provider-specific content by signed size and digest even if CIDs differ.

The [replication fixtures](../backend/tests/test_replication.py) and [Pinata transport tests](../backend/tests/test_pinata.py) exercised retryable errors, partial writes, corrupt bytes, ambiguous removal, shared references, provider aliases and total unavailability. In separate live Hardhat and local Sepolia exercises a test client disabled one read adapter at a time. Filebase supplied the chunks when Pinata failed. Pinata supplied the primary reads when Filebase was disabled. All four local Sepolia file/provider combinations recovered the expected hashes. These were injected faults with a real surviving provider. Neither a physical outage nor hosted fault injection was tested.

### Frontend, functional and system tests

[Node units](../frontend/tests/workspace.test.mjs) cover exact pagination boundaries, a failed later page, safe download names and extension filters. [Controlled Edge tests](../frontend/tests/ui-states.mjs) cover loading, retry, duplicate prevention, in-memory session loss on reload, logout network failure, partial uploads, cleanup retry, preview navigation and revoked access. [Preview tests](../backend/tests/test_previews.py) exercise real isolated rendering, unsupported or malformed inputs, size limits and timeout behavior. The original remains downloadable for an authorized user when preview is unavailable.

The 11 December [live Edge workflow](../frontend/tests/live-browser.mjs) used a 5,243,904-byte file, two chunks and four confirmed pins. Owner and recipient downloads matched `b169a4fb50a0b65331208aa9fbfd3c72270fb44a976c9fff756dbe34ca6c7cdd`. On 12 December, Edge checked both pages of a 23,785-byte PDF and both authorized downloads matched `911bf8e11d0fe2de6d789446d31791348c305689ed11d66128de0f6e6ada51a4`. PNG, TXT and CSV responses were also checked through the API. Neon confirmed unchanged integrity records across permission changes, envelope removal on revocation and a fresh envelope after re-sharing. Four completed fixtures ended deleted with eight replicas removed. Those checks used loopback Hardhat.

## Hosted connectivity and browser workflow

The public [Vercel site](https://secureshare-blush.vercel.app) used [Render](https://secureshare-09d2.onrender.com/health) over HTTPS. Initial measurements used a Python HTTP client. Times include network overhead and, where applicable, connection establishment.

| Request | HTTP | Seconds | Evidence |
|---|---:|---:|---|
| First Render GET `/health` | 200 | 42.459 | Naturally slow first response. Possible cold start, no lifecycle log to confirm it. |
| GET [`/ready`](https://secureshare-09d2.onrender.com/ready) | 200 | 8.094 | Database schema, Filebase RPC, registry, Pinata configuration and security reported ready or configured. Origin matched Vercel. |
| OPTIONS `/api/v1/files/upload` | 200 | 0.798 | Actual Vercel origin, POST with Authorization, Content-Type and Idempotency-Key allowed |
| Warm GET `/health` | 200 | 0.273 | Same client, no keep-awake loop |
| Vercel GET `/` and `/my-files` | 200 | 0.092 / 0.233 | HTML returned at both paths |

- Anonymous Edge navigation to `/my-files`, `/shared-files` and a fresh tab at `/files/:id` returned the SPA and led to login. Reloading login returned 200. After logout, a direct `/integrity-logs` request did the same. The protected API list returned 401 without a token. Authenticated hard reload was covered previously with controlled responses and was not repeated on the hosted session.
- Both accounts registered with 201 and logged in with 200. A bad password gave 401 and a duplicate username gave 409 with the expected alerts. Auth responses carried the correct CORS origin. Both identities matched `/auth/me`.
- The owner opened My Files, Total Storage and Shared With Me from the overview. The first two led to the owned list and the third to incoming shares. Status messages covered session checks, lists, upload, [server processing](evidence/hosted-2026-12-14/processing.png), details, storage, verification, download and both preview pages. The browser detected processing at 0.907 s for PDF and 0.886 s for binary. This is a UI state transition, not the server's total work time. Intermediate percentage accuracy was not sampled.
- Both uploads returned 201 and `COMPLETED`. File details matched the registry evidence below. Both fresh verify requests returned 200 and `VERIFIED`. Both owner downloads matched their filenames and SHA-256. The [details screenshot](evidence/hosted-2026-12-14/detail-1440.png) precedes fresh verification, hence `UNCHECKED`. [Activity](evidence/hosted-2026-12-14/activity-1440.png) shows both later successes.
- The two instrumented owner and guest pages initiated 140 fetch/XHR requests to Render, zero to other API origins and zero requests to localhost or loopback. This count excludes direct probe clients and includes requests the browser canceled. No uncaught page exceptions or warnings appeared. The two console errors corresponded to the expected 401 and 409. No observed 5xx or 429 responses.
- Eight requests ended with `net::ERR_ABORTED`. Two favicon requests coincided with early navigation. The icon subsequently returned 200. One list, three integrity and two replica reads coincided with route changes. [useResource](../frontend/src/services/useResource.js) cancels pending reads on unmount. Successful reads and workflow completion support navigation cancellation as the likely cause. Server-side outcomes of canceled requests remain unknown.

### Sharing and session boundaries

| Step | Observed result |
|---|---|
| Before sharing | Guest original download returned 404. |
| Lookup and share | Owner found the exact username, confirmed the default [View Only](evidence/hosted-2026-12-14/share-360.png) and saw an active grant. [Shared By](evidence/hosted-2026-12-14/shared-1440.png) matched the owner. |
| Preview | Owner and recipient navigated pages 1 and 2. The [browser helper](../frontend/tests/preview-checks.mjs) checked first-page PNG signature, no-store and raster footer ink. The restricted rendition had watermark pixels and the owner control did not. |
| Restricted download | Download button absent and direct request returned 403. |
| Upgrade | View & Download appeared after reloading the list. Browser download matched the PDF hash. |
| Downgrade | Original returned 403 again. |
| Revoke | Grant showed revoked, list became empty, page one and original returned 404. |
| Re-share | Fresh View Only grant restored the file and [marked first page](evidence/hosted-2026-12-14/watermark-360.png). |
| Sign out | For each identity, `/auth/me` returned 200, logout returned 204, UI confirmed server revocation and replay of the same token returned 401. Neon contained revocations for the test identities. |

### Hosted cryptographic and custody evidence

| File | Plaintext bytes | Ordered encrypted chunk sizes | Confirmed replicas |
|---|---:|---|---|
| `demo-5fab257f.pdf` · `5dc8535c-77a2-5393-abea-652c9e9f9b4d` | 23,785 | 23,801 | 1 Pinata + 1 Filebase |
| `demo-5fab257f.bin` · `846bfea5-9c31-56aa-b0c4-a98a58ff93a7` | 5,251,072 | 5,242,880 + 8,208 | 2 Pinata + 2 Filebase |

| Hosted evidence | SHA-256 |
|---|---|
| PDF original, owner and upgraded recipient downloads | `59bb78f908cf0a95c365b9e3ce7cecc13bfe2a402d24efb8b3c7be3c5149935d` |
| PDF canonical signed manifest | `90d4673a1a5556025388d032f07e7b896d7a9f8d15db07d0f78a43c53a05e745` |
| Binary original and owner download | `0d332f38e66acd2e4ffc7f91496335c2eb22a15a567689cb3e833d1f38524a71` |
| Binary canonical signed manifest | `6893b1dc81175ecec471b2db84dbd7f2e7f342e2e969a6081c993dc6b44c8e5f` |

For each file the scoped check matched owner, file ID, version, suite, size, ordered chunks, Pinata CID and canonical digest against Neon and the API. ML-DSA verified with the owner's public key. Both authenticated provider lookups and six content reads passed the corresponding size and SHA-256 checks. The Pinata chunks reconstructed the signed ciphertext digest. Each ciphertext contained 16 bytes of GCM overhead. Recovery of a 32-byte key from the owner's envelope and AES-GCM decryption with the file, version and owner context reproduced the plaintext hash. No private key material is included here.

### Sepolia receipts

Both runs used [IntegrityRegistry](https://sepolia.etherscan.io/address/0x1f2902B0582AA68901623842166c09F10C588C97) on chain 11155111. The first pair came from the [local Sepolia record](TESTING.md#sepolia-evidence). The second pair is the entire hosted exercise. Depth is the value when checked, including the receipt block.

| Run and file | Transaction | Block | Depth | Nonce | Gas | Wei per gas | Fee in wei |
|---|---|---:|---:|---:|---:|---:|---:|
| Local PDF | [0x7ef97d4207256afddfaa18b281f255da7b79372b9296a4f50ac6fe21e04b8bfe](https://sepolia.etherscan.io/tx/0x7ef97d4207256afddfaa18b281f255da7b79372b9296a4f50ac6fe21e04b8bfe) | 12335430 | 11 | 1 | 350525 | 1032969 | 362081458725 |
| Local binary | [0x5a339b4a662520d4bf471d0e9c84758e3a76fb55f1b7f1064c87e7d5499520ee](https://sepolia.etherscan.io/tx/0x5a339b4a662520d4bf471d0e9c84758e3a76fb55f1b7f1064c87e7d5499520ee) | 12335435 | 6 | 2 | 350525 | 977763 | 342730375575 |
| Hosted PDF | [0xe6f20c2e17cee8e0c25bc3ffc9a3488f2d64cc5ee98948b06b134f7af75f3e28](https://sepolia.etherscan.io/tx/0xe6f20c2e17cee8e0c25bc3ffc9a3488f2d64cc5ee98948b06b134f7af75f3e28) | 12337436 | 17 | 3 | 350525 | 915823 | 321018857075 |
| Hosted binary | [0x36c821d9d14299145111fcc077f734ded33dec36ecf476802b247190ca6b33f9](https://sepolia.etherscan.io/tx/0x36c821d9d14299145111fcc077f734ded33dec36ecf476802b247190ca6b33f9) | 12337439 | 15 | 4 | 350525 | 912411 | 319822865775 |

Hosted RPC read-back through Alchemy confirmed chain ID, contract, configured signer, transaction and receipt hashes, status 1, canonical block, height, and one matching `Registered` event per upload with writer, UUID, version 1 and digest. The contract's `verify` call returned true twice. Both Neon records were `CONFIRMED`. The hosted total was **701,050 gas and 640,841,722,850 wei** (0.000000640841722850 Sepolia ETH). The local pair used the same gas and 704,811,834,300 wei. Variation came from effective gas prices. Fees exclude contract deployment. Explorer links are for inspection.

### Deletion and retention

Before confirming each [owner deletion](evidence/hosted-2026-12-14/delete-360.png), the test checked the new owner, filename, ID, completed state, eligible preview and every provider, index, CID and removal action against the inspected records. Both DELETE calls returned 200 and `DELETED`. Subsequent owner downloads returned 409 and guest downloads 404. Activity showed both deletions. No retries were necessary.

A second read-only check matched the original receipts, found all six rows `REMOVED`, all three Pinata records HTTP 404 and all three Filebase lookups `PIN_MISSING`. Both tombstones had deletion audit events, zero active grants and zero key envelopes. The two disposable accounts, revocations, audit history, tombstones, signed manifests and immutable commitments remain. Managed unpinning cannot recall downloaded plaintext, screenshots or independently cached IPFS data.

## Performance comparison

Timings are seconds on the client unless specified. Each cell represents one observation. The two Sepolia runs used identical file sizes and different contents. Upload runs from the click through the completed 201 response. Download includes browser retrieval and SHA-256 comparison. Verification and deletion include the response body. Preview starts at navigation and includes metadata and page one. The final column is local time minus hosted time.

| Operation | Local Sepolia | Hosted Sepolia | Seconds saved in this sample |
|---|---:|---:|---:|
| PDF upload | 60.311 | 27.959 | 32.352 |
| Binary upload | 54.901 | 32.640 | 22.261 |
| Owner PDF download | 6.384 | 2.922 | 3.462 |
| Owner binary download | 10.563 | 5.132 | 5.431 |
| Recipient PDF download | 8.889 | 3.567 | 5.322 |
| PDF fresh verification | 4.989 | 2.440 | 2.549 |
| Binary fresh verification | 14.555 | 4.304 | 10.251 |
| Owner first page | 12.989 | 8.740 | 4.249 |
| View Only first page | 16.705 | 7.849 | 8.856 |
| PDF deletion | 11.268 | 4.294 | 6.974 |
| Binary deletion | 17.727 | 6.698 | 11.029 |

Hosted registration took 2.477 s for the owner and 1.896 s for the recipient. Login took 1.964 and 1.950 s respectively. Invalid credentials took 2.020 s and duplicate registration 2.257 s. No comparable local authentication timings were recorded. Browser page requests alone took 4.224 and 3.122 s for owner pages 1 and 2, and 3.842 and 3.384 s for the restricted pages. These include network and backend work. Page one is already included in the first-page figures. The earlier isolated local PDF render took 0.4342 s. Hosted renderer CPU time was unavailable.

Hosted upload times were 53.6% and 40.5% shorter in these samples. Earlier local receipt waits alone were 37.467 and 19.127 s. Network paths, confirmation timing and service state vary. There is no basis for a throughput guarantee, percentile or causal attribution to hosting. The faster marked preview does not establish that watermarking reduces work.

### Cross-environment comparison

| Environment | Workload and outcome | Comparison limit |
|---|---|---|
| Loopback Hardhat 31337 | Real two-provider Edge recovery of 5,243,904 bytes in two chunks with four pins. Both owner and recipient matched. | Different file and local block production. No comparable end-to-end seconds or gas recorded. |
| Local Sepolia 11155111 | Real provider calls, two registered files and six pins. Receipt timing instrumented locally. | Workstation API and UI, live external services |
| Constrained Linux | 25 MiB upload in 6.299 s, download in 3.999 s and matched digest. Six chunks including a trailing 16-byte tag. | In-process client, fixture stores, chain and database. No external I/O or receipt wait. |
| Vercel Hobby and Render Free | Two uploads, three chunks, six pins, two successful live receipts. Actual ingress reached 5,251,072 bytes. | No hosted maximum-size test, load generation or isolated server timing |

## Linux compatibility and resources

On 14 December Ubuntu 26.04.1 x86-64 under WSL 2 used CPython 3.12.16 and 75 locked Linux wheels. A clean pip install and dependency check passed with the Windows-only pywin32 marker. The checked-in ABI removed the need to compile Hardhat artifacts on Render. Native crypto, PostgreSQL, PDF, image and Web3 imports worked. Live read-only checks reached Neon, Pinata, Filebase and Sepolia. Real Neon advisory lock contention and release on rollback passed separately on Windows. [Hosted guard tests](../backend/tests/test_render.py) exercised startup, origin restrictions, throttling and admission control with fixtures.

The Linux cgroup enforced 512 MiB, zero swap and 0.1 CPU. The following jobs were separate. CPU seconds differ from elapsed seconds and peaks must not be added.

| Job | Elapsed s | CPU s | Peak MiB | Result |
|---|---:|---:|---:|---|
| Uvicorn to health | 57.900 | 6.102 | 152.0 | Health and CORS 200, credential-free readiness 503 |
| [Offline probe](../backend/scripts/profile_render.py) | 83.978 | 8.399 | 174.4 | Real authentication, cryptography and rendering with simulated HTTP and database |
| Maximum upload fixture | 74.637 | 7.447 | 372.2 | At limit 201, download 200, one byte over 413. Includes test buffers and temporary files. |

No swap or OOM events were observed in the recorded constrained workloads. [Detailed probe timings](TESTING.md#resource-probe) include the watermarked PDF at 6.516 s and PNG at 8.491 s. The one-worker configuration, 224 MiB preview address-space limit, 30 s child deadline and 25 MiB upload limit are configuration values. These Linux measurements do not establish hosted memory headroom.

| Hosted resource | Evidence and status |
|---|---|
| Render memory, CPU, restarts, OOM events and lifecycle state | **Not Tested**. No authorized host metrics or event stream was available. Successful requests cannot exclude a restart or prove absence of OOM. |
| Request failures | **Observed client-side**. Expected denials and eight cancellations are described above. No unexpected HTTP failures observed. Host-wide failure rate unavailable. |
| Storage | **Calculated** from verified chunk lengths. 5,274,889 encrypted bytes per provider and 10,549,778 across both before deletion. Metadata, IPFS overhead, cache retention and provider accounting are excluded. |
| Quotas and usage | **Not Tested**. Render and Vercel allowances, Neon consumption, provider storage counters and Alchemy credits were unavailable. No billed usage or quota release inferred. |
| Chain expense | **Measured** from the two receipts. 701,050 gas, with the fees shown above. |

## Responsive review

Ten states were recorded at each size with Edge viewport emulation. These covered login, picker, overview, owned list, file details, sharing dialog, incoming shares, marked preview, deletion dialog and Activity. Measurements compare document width with viewport width and each table's scroll width with its visible container. Screenshots are full-page captures or viewport captures for dialogs. No physical phone, virtual keyboard, alternate browser engine or touch interaction was tested.

| Viewport | Navigation and space | Tables and actions | Visual evidence |
|---|---|---|---|
| 360 × 800 | 217 px static navigation. My Files starts at y=293. | Owned table 488 px in 286 px. Incoming 540 in 286. Replica table 426 in 286. Details main area 3,979 px tall. | [My Files](evidence/hosted-2026-12-14/list-360.png), [replicas](evidence/hosted-2026-12-14/detail-360.png) |
| 390 × 844 | Same navigation. Wrapped Shared With Me header pushes main area to y=306. | Owned 488 in 316. Incoming 540 in 316. Access and Shared By require scrolling. | [Incoming shares](evidence/hosted-2026-12-14/shared-390.png) |
| 768 × 1024 | Fixed sidebar consumes 256 px and leaves 512 px for main. | Owned 488 in 398. Incoming 540 in 398. Recent filenames still stack vertically. | [Overview](evidence/hosted-2026-12-14/overview-768.png) |
| 1440 × 900 | Fixed 256 px sidebar and 1,184 px main region. | Tables fit the 1,054 px panel interior. Both identity and grant columns are legible. | [Incoming shares](evidence/hosted-2026-12-14/shared-1440.png), [Activity](evidence/hosted-2026-12-14/activity-1440.png) |

All 40 document widths matched their viewports. Horizontal overflow remained inside table containers. The Activity table required 449 px and also scrolled at all three smaller widths. No overlapping panels or clipped dialog controls were evident in the sampled captures. At 360 px the share dialog was 322 × 559 and deletion 322 × 475. No dialog control measured below 24 px in either dimension. The delete and close buttons touched visually. Some inline links measured under 24 px in one dimension. This is a usability flag, not a formal accessibility assessment. Default fit made the sample PDF text and watermark very small on the phone.

## Defects and remediation

Open items are ordered by impact on the observed demonstration. Recommendations have **not** been applied.

| Priority | Finding and cause | Proposed correction and acceptance check |
|---|---|---|
| High for mobile | [Filenames stack almost one character per line](evidence/hosted-2026-12-14/list-360.png). [FileTable](../frontend/src/components/FileTable.jsx) uses a break-all inline link with a fixed icon in an auto-sized multi-column table. [Replica CIDs](evidence/hosted-2026-12-14/detail-360.png) collapse similarly in [StorageNodes](../frontend/src/pages/StorageNodes.jsx). Horizontal scrolling hides actions and sharing data. | Use compact rows or cards at narrow container widths, reserve readable name width, offer abbreviated CIDs with full value and copy action. Check all three smaller sizes with long and short names, owner, permission and primary actions visible. |
| Medium for evidence accuracy | [File details](evidence/hosted-2026-12-14/detail-1440.png) say “Local Hardhat commitment” on both Sepolia records. [FileDetails.jsx line 18](../frontend/src/pages/FileDetails.jsx#L18) renders a constant. Chain ID, receipt and registry are correct. | Derive the label from chain ID with a neutral fallback. Assert 31337, 11155111 and unknown chain labels separately. |
| Medium for navigation | [Sidebar](../frontend/src/components/Sidebar.jsx) wraps its full menu above phone content and switches to a fixed 256 px panel at tablet width. | Offer compact navigation and defer the wide sidebar until content fits. Recheck at 360, 390 and 768 px with long account names. |
| Low for interaction | [Deletion dialog](evidence/hosted-2026-12-14/delete-360.png) puts destructive and close controls edge to edge. [FileDialog](../frontend/src/components/FileDialog.jsx) renders adjacent buttons. Small inline links provide limited hit area. | Group actions with explicit spacing and padding. Check touch, keyboard focus and virtual keyboard behavior on devices. |
| Low for readability | [Marked preview](evidence/hosted-2026-12-14/watermark-360.png) scales a whole A4 page to the available space. [FilePreview](../frontend/src/pages/FilePreview.jsx) starts at 100% of the container. | Make zoom and panning easier to discover and test legibility on an actual handset while retaining server-rendered marks. |

### Resolved historical issues

| Issue | Resolution and evidence |
|---|---|
| Initial Pinata dashboard hostname handling | Normalized gateway handling at `0ec4427`. Subsequent real encrypted gateway round trip passed. |
| Two failures during isolated Neon schema tests | Transaction pooling did not preserve session search path. The direct endpoint supported the isolated fixture, the temporary schema was removed and the 43-case run passed. Application connection settings were preserved. |
| Interrupted preview run and brittle denial assertion | The disposable PDF was cleaned up. The exact alert assertion had included a Retry button. Correcting the test selector allowed the full run to exit 0 with revoked access denied. |
| Linux dependency and artifact portability | Platform-gated pywin32, packaged ABI and checked ABI parity. Clean Linux build passed. |
| WSL read-only root and mounted temporary-file capture failure | After freeing space C: had 22.07 GiB available and ext4 was writable. Native Linux temporary storage resolved the capture problem. Eleven targeted checks and the full Linux suite passed. |
| SPA deep links | Routing checkpoint `64cc5ec`. Protected paths served the SPA and redirected anonymous users to login in the hosted run. |

## Final assessment

The hosted workflow is suitable for a supervised academic demonstration with disposable data. Use desktop for the clearest evidence and allow for a slow first response. Explain the network label using chain ID and the matching receipts. For a mobile presentation, resolve the table layout first.

Broader enrollment remains unverified. Review real service metrics, quota and spending controls, durable rate limiting, provider isolation, signer exclusivity and interrupted-write reconciliation before increasing usage. The storage accounts have been shared across development and Sepolia databases, so one database cannot establish global ownership of every provider object. Preserve the existing registry and avoid bulk cleanup. No sustained load, destructive security testing, uptime study or provider-wide audit was performed.
