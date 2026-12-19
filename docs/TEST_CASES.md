# SecureShare test-case register

## Local responsive cases · 19 December 2026

[Edge fixtures](../frontend/tests/responsive.mjs) · [Gallery](evidence/responsive-2026-12-19/README.md) · [Execution details](TESTING.md)

| ID | Test and expected result | Observed local result | Status |
| --- | --- | --- | --- |
| R01 · V01/V03/V06 | Navigate at all eight widths, inspect dashboard and both lists with a long name and 64-character owner | 150 sampled layouts fit. Drawer closes on selection. Two-line mobile names expand, Shared By remains present, Preview column remains owner-only | Pass |
| R02 · V02 | Validate lookup, confirm match and default, change then revoke, check deletion actions | Invalid input rejected, View Only default, confirmation required, separate controls. Focused form fit four short viewports | Pass |
| R03 · V04 | Inspect replica groups, recorded error and complete CID | Both providers per chunk, full CID expanded and clipboard matched | Pass |
| R04 · V05 | Supply 11155111, 31337 and unknown chain IDs | Correct three headings, valid Sepolia explorer target, unknown chain has no link | Pass |
| R05 · V07 | Hold metadata, reject first raster, retry, jump pages, zoom, fit and revoke | Frame retained, retry succeeded, scrolling stayed inside viewer, raster removed on revalidation. Whole-page small text on a physical phone still needs review | Functional pass, device review open |
| R06 | Hold the upload response after transfer, try duplicate actions, simulate partial failure and retry cleanup | Selected file and 100% transfer retained, single request, recorded file opened and 202 cleanup retried successfully | Pass |
| R07 | Filter readable activity, copy fallback ID and check audit scope after revocation | Clipboard matched. Revoked actor's history retained events without names. Owner saw deleted file name | Pass |
| R08 | Compare owner and recipient recovery, preview, permissions, deletion and logout in two Edge sessions | Both local FastAPI workflows passed. View Only original denied with 403, revoked file unavailable with 404 | Pass |

## Historical register · 7–14 December 2026

**Full application · 7–14 December 2026** · [Report](TESTING_REPORT.md) · [Test commands](TESTING.md) · [Dated revisions and runs](TESTING_REPORT.md#regression-history)

Each row is an acceptance scenario. Several automated checks may support one row and one execution can supply evidence for multiple rows. The rows are not a count of unique automated tests. SecureShare-Lite is excluded. Dates below are in December 2026. Historical checkpoints identify the evidence available at that stage. The latest source reference is `64cc5ec`.

**Pass** means the observed result met the expectation, including expected denial. **Fail** means an observed mismatch. **Skipped** marks an intentionally disabled or omitted execution. **Not Tested** marks a check with no adequate evidence. Historical failures corrected before a passing rerun appear in [resolved issues](TESTING_REPORT.md#resolved-historical-issues). Production safety restrictions apply to every case. Fault injection and destructive fixtures belong only in isolated test environments.

## Units, API and security

| Test case ID | Module | Test objective | Preconditions | Test steps | Expected result | Actual result | Status | Supporting evidence |
|---|---|---|---|---|---|---|---|---|
| U01 | Crypto | Recover shared secret | Real ML-KEM-768 | Generate pair, encapsulate and decapsulate | Same secret | Matched | Pass | [Crypto](../backend/tests/test_crypto.py), 14 |
| U02 | Crypto | Authenticate manifest | Real ML-DSA-65 | Sign, verify and change message | Only original accepted | Change raised integrity error | Pass | [Crypto](../backend/tests/test_crypto.py) |
| U03 | Crypto | Authenticate streams | AES-GCM, empty and multi-block inputs | Round trip, alter tag and context, exceed byte cap | Match original and reject alterations and excess | Both sizes matched, negative cases rejected | Pass | [Crypto](../backend/tests/test_crypto.py) |
| U04 | Custody | Bind keys to identities | Two fixture key pairs | Wrap same key for each, recover and alter envelope identity | Authorized recovery only | Key matched, altered context rejected | Pass | [Crypto](../backend/tests/test_crypto.py) |
| U05 | Authentication | Validate JWT claims | Frozen clock and fixture users | Issue twice, inspect IDs, try invalid and expired tokens | Distinct tokens and rejected invalid claims | Unique IDs, malformed and expired tokens denied | Pass | [API](../backend/tests/test_api.py), `0494b3d` |
| U06 | Authorization | Fail closed | Simulated revocation store failure | Request a protected resource | No protected access | Denied | Pass | [API](../backend/tests/test_api.py) |
| U07 | Configuration | Protect credentials | Test settings | Exercise invalid Neon settings, TLS and public diagnostics | Invalid settings rejected and secrets absent | TLS validation and redaction assertions passed | Pass | [API](../backend/tests/test_api.py) |
| U08 | Files | Prevent release on tampering | Mock services, real crypto | Change manifest, commitment or fetched bytes | Reject invalid copy | Integrity checks prevented release | Pass | [Workflows](../backend/tests/test_workflows.py) |
| U09 | Preview | Safely handle unsupported input | Local worker and file fixtures | Render valid, malformed, oversized and unsupported samples, exercise deadline | Produce supported pages and limit invalid work | Rejections and deadline passed, authorized original preserved | Pass | [Worker](../backend/tests/test_previews.py), `3f21608` |
| U10 | UI units | Avoid partial totals and unsafe names | Node fixtures | Traverse exact page boundary, fail later page, sanitize names and filter extensions | Complete counts or error, safe names and correct matching | All four passed | Pass | [Workspace](../frontend/tests/workspace.test.mjs), 14 |
| U11 | UI states | Handle interrupted workflows | Edge with controlled API | Simulate retry, session loss, 401, failed logout, 202 cleanup and retry | Accurate UI state and recovery paths | Controlled cases passed | Pass | [Edge states](../frontend/tests/ui-states.mjs), `f5d513a` |
| U12 | UI navigation | Check client interactions | Controlled Edge responses | Open dashboard links, filter names, exercise loaders, prevent duplicate actions | Correct routes and feedback | Eight-case browser suite passed | Pass | [Navigation](IMPLEMENTATION_PROGRESS.md#dashboard-navigation-loading-states-and-owner-names-14-december-2026), `bef1500` |

## Database, storage and blockchain integration

| Test case ID | Module | Test objective | Preconditions | Test steps | Expected result | Actual result | Status | Supporting evidence |
|---|---|---|---|---|---|---|---|---|
| I01 | Schema | Verify initial migration | Offline SQL then disposable Neon | Generate SQL, apply migrations and compare metadata | Nine initial tables and no drift | Schema, keys and indexes confirmed | Pass | [Initial](TESTING.md#initial-setup-run), `b59bc72` |
| I02 | Database | Enforce relationships | Real Neon transaction | Load user and keys, try invalid foreign and duplicate values, roll back | Violations and rollback | Constraints held | Pass | [Database](../backend/tests/test_database.py), 7 |
| I03 | Logout | Handle concurrent requests | Two real tokens and Neon | Race two logouts for one token, replay and check alternative token | One revocation, second token usable | 204 and 401, one row and success audit, replay denied | Pass | [JWT](TESTING.md#jwt-revocation), `0494b3d` |
| I04 | Migration | Preserve legacy rights | Development Neon at previous revision | Compare old fields before and after 0004 | No lost records or changed grant activity | Eleven tables matched, both grants received View & Download | Pass | [Migration](IMPLEMENTATION_PROGRESS.md#recipient-permission-levels-and-protected-previews-12-december-2026) |
| I05 | Listing | Return authorized owner name | Real Neon fixtures | Page owner and recipient lists, upgrade and revoke | Correct name and access, then disappearance | Passed in 14.58 s, rolled back | Pass | [Database](../backend/tests/test_database.py), `bef1500` |
| I06 | Pinata | Confirm encrypted round trip | Configured gateway and API | Pin fixture and fetch by CID | Same ciphertext hash | Matched via configured hostname | Pass | [Initial live](TESTING.md#earlier-single-provider-hosted-integration-run), 7 |
| I07 | Filebase | Confirm direct RPC | Dedicated test object | Check version, add, list, cat and unpin | Success and matching bytes | HTTP 200 and content match | Pass | [Replication](TESTING.md#replicated-storage-10-december-2026), 10 |
| I08 | Replication | Prove independent custody | Live dual-provider fixture | Upload 1,260,000 bytes, check receipts and read both chunks from each | Four matching copies | Four confirmed, ciphertext 1,260,016 bytes | Pass | `022b93c`, `888e366` |
| I09 | Failover | Recover with one reader unavailable | Local Hardhat or local Sepolia, real surviving store | Disable each read adapter separately and recover | Original digest on either path | Both Hardhat paths and four Sepolia combinations matched | Pass | [Injected failures](TESTING.md#simulated-outages-with-real-storage) |
| I10 | Transport | Handle bad responses | Mocked HTTP | Exercise 401, 403, 429, 5xx, malformed listings and custom origin | Controlled retries, no false removal or leaked token | Fixture assertions passed | Pass | [Replication](../backend/tests/test_replication.py) |
| I11 | Recovery | Prevent substitution | Simulated distinct CIDs and outages | Return alternate valid bytes, corrupt bytes or no copy | Verify bytes and reject bad or absent copies | Valid fallback worked, invalid recovery blocked | Pass | [Replication](../backend/tests/test_replication.py) |
| I12 | Cleanup | Protect uncertain or shared objects | Mock providers and references | Simulate partial writes, lost unpin response, aliases and retries | Avoid deletion without ownership evidence | Cleanup and retry fixtures passed | Pass | [Replication](../backend/tests/test_replication.py) |
| I13 | Registry | Enforce authority and versions | In-process Hardhat | Register versions, try wrong writer, duplicate and gap, read earlier entry | Valid history only | Events and rejection assertions passed | Pass | [Contract](../blockchain/test/registry.test.mjs), `c286de3` |
| I14 | Deployment | Verify deployment checks | Disposable Hardhat and simulated Sepolia | Test deployment reuse, registrar, signed creation and ABI | Consistent contract and fail-safe validation | Seven-test blockchain suite passed including registry checks | Pass | [Deployment](../blockchain/test/deployment.test.mjs), 14 |
| I15 | RPC | Reject inconsistent network or receipt | Simulated chain | Test wrong chain, code, registrar, nonce, funds, depth and reorg | No false confirmation | Invalid or unresolved states blocked | Pass | [Registry](../backend/tests/test_registry.py), `b1bfe56` |
| I16 | Signing | Avoid duplicate submission | Simulated loss and restart | Lose response, poll original hash and try another write | Unresolved record preserved, new signing blocked | Recovery assertions passed | Pass | [Workflow](../backend/tests/test_workflows.py), `9d528b6` |
| I17 | Coordination | Serialize competing writers | Two real Neon transactions | Contend for advisory lock and roll back | Contention then release | Observed, no persistent records | Pass | [Preparation](TESTING.md#render-preparation-14-december-2026) |
| I18 | Integrity | Detect modified live test metadata | Isolated 7 December dummy record | Change signature and digest separately, restore and verify | 409 on tamper, success after restore | Both rejected and final verification passed | Pass | [Live dummy](TESTING.md#earlier-single-provider-hosted-integration-run), `cc2ab46` |
| I19 | Hardhat system | Exercise actual Edge recovery | Local app with both real stores | Upload 5,243,904 bytes and download as two users | Two chunks, four pins and same original | Both hashes matched | Pass | [Browser](IMPLEMENTATION_PROGRESS.md#react-workspace-integration-11-december-2026), `f5d513a` |
| I20 | Permissions | Preserve custody across grant changes | Real local app, Neon and Edge | Change levels, revoke, re-share and inspect envelopes | Unchanged file records and fresh re-share envelope | Matched, PDF and PNG, TXT, CSV checks passed | Pass | [Preview milestone](IMPLEMENTATION_PROGRESS.md#recipient-permission-levels-and-protected-previews-12-december-2026) |
| I21 | Local Sepolia | Prove real commitments | Loopback UI and API, live external services | Register PDF and binary, reconcile RPC, recover and delete | Two canonical receipts, matching hashes and no test pins | Blocks 12335430 and 12335435, six removals | Pass | [Local evidence](TESTING.md#live-sepolia-integration-14-december-2026), `af775f0` |

## Linux, limits and regression

| Test case ID | Module | Test objective | Preconditions | Test steps | Expected result | Actual result | Status | Supporting evidence |
|---|---|---|---|---|---|---|---|---|
| L01 | Packaging | Check native build | Ubuntu WSL 2 and Python 3.12.16 | Install Linux wheels, clean pip build, dependency and import checks | No Windows-only dependency | 75 packages and clean check | Pass | [Preparation](TESTING.md#render-preparation-14-december-2026), `c286de3` |
| L02 | Linux | Run isolated tests | Native temporary storage | Run pytest with external switches disabled | Offline cases pass | 102 passed, 7 skipped, 2 warnings in 50.04 s | Pass | `c286de3` |
| L03 | Startup | Bind with limits | 512 MiB, no swap, 0.1 CPU, no secrets | Start single worker and check health, preflight, readiness | Public health works, readiness fails closed | 200, 200, 503. Health 57.90 s and peak 152 MiB | Pass | [Preparation](TESTING.md#render-preparation-14-december-2026) |
| L04 | Resources | Exercise crypto and rendering | Constrained Linux fixtures | Run offline probe and inspect group counters | Complete without OOM | 83.978 s elapsed, 8.399 CPU s, 174.4 MiB peak | Pass | [Probe](TESTING.md#resource-probe) |
| L05 | File limits | Enforce maximum input | Separate constrained client with doubles | Upload 25 MiB, download, exceed by one byte | 201, matching SHA-256 and 413 | Matched, peak 372.2 MiB, no OOM | Pass | [Maximum](TESTING.md#maximum-size-upload-and-recovery-of-the-linux-test-environment) |
| L06 | Linux services | Check native connectivity | Sepolia settings in memory | Test readiness and authenticated provider probes | Connect without writes | Schema, RPC, registry, registrar and Pinata passed | Pass | `c286de3` |
| L07 | Middleware | Bound expensive requests | Offline hosted configuration | Test invalid origins, rate limit, held admission and competing registration | Reject unsafe requests | Middleware fixtures passed | Pass | [Render tests](../backend/tests/test_render.py) |
| R01 | Regression | Check latest backend | Windows project Python 3.12, `64cc5ec` | Run offline pytest suite | All selected tests pass | 102 passed, 2 warnings in 34.26 s | Pass | [Regression](TESTING_REPORT.md#regression-history) |
| R02 | Regression | Re-execute optional services | Same offline run | Leave external switches disabled | No additional live side effects | Seven opt-in tests skipped | Skipped | [Regression](TESTING_REPORT.md#regression-history) |
| R03 | Regression | Check current client | Frontend dependencies installed | Lint, production build and Node units | Exit 0 | Lint clean, 2,298 modules, four passed | Pass | [Regression](TESTING_REPORT.md#regression-history) |

## Hosted end to end

Run `5fab257f` on 14 December used the public Vercel and Render URLs. “Owner” and “guest” refer only to its disposable identities. The two files have been deleted. Historical checks do not require a repeat broadcast.

| Test case ID | Module | Test objective | Preconditions | Test steps | Expected result | Actual result | Status | Supporting evidence |
|---|---|---|---|---|---|---|---|---|
| H01 | Connectivity | Check frontend and API | Public HTTPS | GET root, first health, readiness and warm health | All 200 | 0.092, 42.459, 8.094 and 0.273 s respectively | Pass | [Probes](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H02 | CORS | Use actual origin | Vercel frontend | Preflight upload and check auth responses | Correct origin and headers | 200 in 0.798 s and origin matched | Pass | [Probes](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H03 | Routing | Remove local dependency | Instrumented Edge pages | Record API destinations in both sessions | Render only | 140 fetch/XHR starts to Render, none to localhost | Pass | [Network](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H04 | SPA | Serve direct paths and refresh | Anonymous sessions | Open owned, shared and file paths, reload login, visit Activity after logout | SPA handles paths and prompts login | HTML 200 and expected login behavior | Pass | [Navigation](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H05 | Access | Reject anonymous API access | No JWT | GET protected files | 401 | 401 in 0.613 s | Pass | [Navigation](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H06 | Registration | Create disposable identities | Two new usernames | Submit forms and check success | 201 twice | 2.477 and 1.896 s | Pass | [Timings](TESTING_REPORT.md#performance-comparison) |
| H07 | Registration | Reject duplicate | Owner exists | Try same username once | 409 with clear error | Username unavailable in 2.257 s | Pass | [Auth](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H08 | Login | Reject wrong password | Registered user | Submit invalid password once | 401 with clear error | Invalid credentials in 2.020 s | Pass | [Auth](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| H09 | Login | Authenticate both | Registered users | Sign in and compare identity response | Two 200s and matching IDs | 1.964 and 1.950 s, IDs matched | Pass | [Timings](TESTING_REPORT.md#performance-comparison) |
| H10 | Dashboard | Verify routes and feedback | Owner session | Follow three cards and watch data loads | Correct destinations and loading states | Both owned links and incoming route worked | Pass | [Overview](evidence/hosted-2026-12-14/overview-768.png) |
| H11 | Upload | Distinguish transfer and processing | Owner, selected fixtures | Submit once each and observe status | Transfer followed by processing and completion | Processing at 0.907 and 0.886 s, both completed | Pass | [Processing](evidence/hosted-2026-12-14/processing.png) |
| H12 | PDF | Store a small document | Two-page 23,785-byte A4 PDF | Upload and inspect details | 201, one encrypted chunk | 27.959 s, 23,801 encrypted bytes | Pass | [Custody](TESTING_REPORT.md#hosted-cryptographic-and-custody-evidence) |
| H13 | Binary | Cross chunk boundary | 5 MiB plus 8,192 random bytes | Upload and inspect details | 201, two ordered chunks | 32.640 s, 5,242,880 and 8,208 bytes | Pass | [Details](evidence/hosted-2026-12-14/detail-1440.png) |
| H14 | Crypto | Validate recorded file security | Matched test IDs and manifest | Verify signature, reconstruct ciphertext, recover key and decrypt | Valid signatures and source digests | Both matched with 16-byte overhead each | Pass | [Hashes](TESTING_REPORT.md#hosted-cryptographic-and-custody-evidence) |
| H15 | Storage | Prove custody and bytes | Three encrypted chunks | Confirm both receipts per chunk and read content | Six matching copies | Six confirmations and six size and hash matches | Pass | [Custody](TESTING_REPORT.md#hosted-cryptographic-and-custody-evidence) |
| H16 | Blockchain | Validate both commitments | Confirmed API details | Compare Neon with RPC, event and verify call | Matching chain, writer, block and digest | Status 1 at blocks 12337436 and 12337439, 350525 gas each | Pass | [Transactions](TESTING_REPORT.md#sepolia-receipts) |
| H17 | Integrity | Force fresh verification | Owner details | Select Verify integrity on each | 200 and VERIFIED | PDF 2.440 s, binary 4.304 s | Pass | [Activity](evidence/hosted-2026-12-14/activity-1440.png) |
| H18 | Download | Recover originals | Owner | Download both and compare filenames and SHA-256 | Both match | PDF 2.922 s, binary 5.132 s, both matched | Pass | [Hashes](TESTING_REPORT.md#hosted-cryptographic-and-custody-evidence) |
| H19 | Authorization | Conceal unshared file | Guest before grant | Request original | 404 | 404 | Pass | [Sharing](TESTING_REPORT.md#sharing-and-session-boundaries) |
| H20 | Sharing | Grant by username | Owner and guest | Look up guest and confirm default permission | Active View Only and correct Shared By | Owner username and level matched | Pass | [List](evidence/hosted-2026-12-14/shared-1440.png) |
| H21 | Preview | Confirm restricted rendering | Owner and guest | Inspect first PNG, no-store, footer and navigate to page two | Marked guest only, pagination works | Both pages loaded for each, footer check distinguished roles | Pass | [Marked page](evidence/hosted-2026-12-14/watermark-360.png) |
| H22 | Permission | Deny original under View Only | Restricted guest | Inspect actions and request download | Hidden action and 403 | Both confirmed | Pass | [Sharing](TESTING_REPORT.md#sharing-and-session-boundaries) |
| H23 | Permission | Upgrade and download | Existing grant | Select View & Download, refresh and save | Authorized and matching original | Guest PDF matched in 3.567 s | Pass | [Sharing](TESTING_REPORT.md#sharing-and-session-boundaries) |
| H24 | Permission | Downgrade | Upgraded guest | Restore View Only and request original | 403 | 403 | Pass | [Activity](evidence/hosted-2026-12-14/activity-1440.png) |
| H25 | Permission | Revoke | Active grant | Confirm revoke, request first page and download, reopen list | 404 twice and empty list | All confirmed | Pass | [Sharing](TESTING_REPORT.md#sharing-and-session-boundaries) |
| H26 | Permission | Restore restricted preview | Revoked guest | Re-share, refresh list and open page | Marked page visible | First page restored | Pass | [Preview](evidence/hosted-2026-12-14/watermark-360.png) |
| H27 | Deletion | Release only matched files | Verified owner and provider records | Match each deletion preview to IDs and CIDs, confirm through UI | Two 200s and DELETED | Binary 6.698 s, PDF 4.294 s | Pass | [Dialog](evidence/hosted-2026-12-14/delete-360.png) |
| H28 | Cleanup | Verify pin removal | Deleted fixtures | Look up original receipts at both providers | No managed pins | Three Pinata 404 and three Filebase PIN_MISSING | Pass | [Retention](TESTING_REPORT.md#deletion-and-retention) |
| H29 | Cleanup | Revoke access and retain audit | Tombstones | Inspect Neon and Activity, attempt downloads | No envelopes or active grants, owner 409 and guest 404 | Both matched, six REMOVED records and both audit entries | Pass | [Activity](evidence/hosted-2026-12-14/activity-1440.png) |
| H30 | Logout | Revoke both sessions | Valid tokens | Check identity, sign out and replay each | 200, 204, 401 for each | Both sequences and revocation records confirmed | Pass | [Sessions](TESTING_REPORT.md#sharing-and-session-boundaries) |
| H31 | Reliability | Inspect browser failures | Both instrumented pages | Review console, HTTP statuses and canceled requests | No unhandled exceptions or unexpected HTTP errors | Two expected errors, eight cancellations, no observed 5xx | Pass | [Analysis](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |

## Usability and evidence gaps

| Test case ID | Module | Test objective | Preconditions | Test steps | Expected result | Actual result | Status | Supporting evidence |
|---|---|---|---|---|---|---|---|---|
| V01 | Layout | Fit the document | Ten states at four viewports | Compare document and viewport widths | No root overflow | All 40 matched, tables scroll internally | Pass | [Measurements](TESTING_REPORT.md#responsive-review) |
| V02 | Dialogs | Keep actions visible | Share and delete dialogs | Measure boxes and inspect 360 px controls | No clipped actions | Both fit, destructive and close buttons touch | Pass | [Share](evidence/hosted-2026-12-14/share-360.png), [Delete](evidence/hosted-2026-12-14/delete-360.png) |
| V03 | File table | Read filenames and access at narrow widths | 360, 390 and 768 px | Inspect owned, recent and shared rows | Readable names and discoverable actions | Vertical letter stacks and hidden trailing columns | Fail | [Phone](evidence/hosted-2026-12-14/list-360.png), [Tablet](evidence/hosted-2026-12-14/overview-768.png) |
| V04 | Replicas | Inspect identifiers comfortably | Binary at 360 px | Read replica CIDs and metadata | Compact readable identifiers | CIDs collapse to narrow stacks, main content 3,979 px tall | Fail | [Replicas](evidence/hosted-2026-12-14/detail-360.png) |
| V05 | Chain label | Identify network accurately | Both Sepolia details | Compare heading with chain ID | Sepolia or neutral heading | Local Hardhat displayed with 11155111 | Fail | [Heading](evidence/hosted-2026-12-14/detail-1440.png) |
| V06 | Navigation | Avoid obscuring content | Four viewport sizes | Inspect sidebar and main region | No overlay or overlap | Static phone menu and fixed sidebar fit, substantial space consumed | Pass | [Layout](TESTING_REPORT.md#responsive-review) |
| V07 | Preview | Read sample at default phone zoom | 360 px, View Only | Inspect full-page rendering at 100% | Legible body and mark | Sample text and watermark extremely small at fit width | Fail | [Phone preview](evidence/hosted-2026-12-14/watermark-360.png) |
| V08 | Desktop | Read sharing information | 1440 × 900 | Compare owner and permission against grant | All columns visible | Both visible on one row | Pass | [Desktop](evidence/hosted-2026-12-14/shared-1440.png) |
| X01 | Cold start | Attribute first-request delay | Render lifecycle telemetry | Correlate startup and initial health | Confirm startup duration | 42.459 s response measured, startup attribution unavailable | Not Tested | [Probes](TESTING_REPORT.md#hosted-connectivity-and-browser-workflow) |
| X02 | Render | Quantify live resource consumption | Authorized metrics | Review CPU, memory, restarts, OOM and failed requests | Time-correlated counters | Dashboard metrics unavailable | Not Tested | [Resources](TESTING_REPORT.md#linux-compatibility-and-resources) |
| X03 | Quotas | Check provider usage | Provider metering | Compare before and after | Metered storage and service consumption | Only logical payload and receipt fees established | Not Tested | [Resources](TESTING_REPORT.md#linux-compatibility-and-resources) |
| X04 | Device | Validate touch usability | Physical phones and tablets | Test scrolling, target sizes and keyboard | Usable controls on hardware | Viewport emulation only | Not Tested | [Responsive review](TESTING_REPORT.md#responsive-review) |
| X05 | Hosted limits | Repeat maximum-size test on Render | Extra live writes required | Omit to minimize transactions | No extra hosted commitments | Only Linux fixture tested the boundary | Skipped | L05 |
| X06 | Hosted resilience | Exercise provider outage or load | Requires disruptive testing | Omit in deployed environment | No deliberate outage or exhaustion | Historical controlled evidence only | Skipped | I09–I12 |
| X07 | Session reload | Reload authenticated hosted page | Active hosted JWT | Separate sign-in and reload required | In-memory state cleared | Login reload and anonymous deep links tested, authenticated reload only in controlled Edge | Not Tested | U11, H04 |
