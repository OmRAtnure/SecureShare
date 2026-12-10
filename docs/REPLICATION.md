# IPFS replication in SecureShare

## Storage contract

Each new file requires **two confirmed pins for every encrypted chunk**. The upload generates one per-file AES-256-GCM ciphertext with its tag, then submits the same chunk buffer to Pinata public IPFS and directly to the Filebase IPFS bucket. Pinata confirms custody through its authenticated file record (ID and CID). Filebase confirms the result of RPC `add` with a bucket-scoped `pin/ls` lookup. A public gateway fetch alone cannot prove custody. Neither service imports the other's CID.

The version 1 manifest retains its original Pinata CID, index, byte length and SHA-256 per chunk. Its canonical bytes, ML-DSA signature and local Hardhat commitment remain compatible with old records. Revision `0002_chunk_replicas` adds a row per chunk/provider with its CID, remote identifier, status, safe error code, timestamps and last pin verification time. Earlier Pinata receipts migrate as `LEGACY` with an unknown verification time. Legacy files have one known copy. Migrating the schema does not reconstruct a lost chain or manufacture a second copy.

On retrieval, authorization, signature and chain verification precede storage access. Pinata is tried first. A transport, credential, size or digest failure triggers Filebase for that individual chunk. A fallback locator can change without resigning a manifest because the fetched bytes must still match the signed digest and size. The complete ciphertext digest and GCM tag must also verify before releasing plaintext. Two unavailable copies produce HTTP 503. Detected corruption with no valid copy produces 409.

## Failures and ownership

| Recorded state | Meaning and operator action |
|---|---|
| PENDING / WRITING | Durable local intent before the remote request. A crash during WRITING requires reconciliation. |
| STORED / UNCONFIRMED | A remote ID is known. Pin confirmation was pending or failed. |
| PINNED / LEGACY | Successful provider pin check, or a pre-migration receipt without a new pin check. The inspection endpoint returns the last observation. Read errors are recorded per provider. |
| REJECTED / UNKNOWN | A definitive refusal, or a request whose effect is uncertain. A write timeout or malformed receipt can leave an object at the provider. |
| DELETE_PENDING / REMOVED / REFERENCE_RELEASED | Removal needs a retry, the receipt is cleared, or another tracked reference still owns the object. |

A second provider is attempted even when the first upload fails. Partial replication, manifest failure or an uncertain chain receipt keeps the file unavailable for download in `CLEANUP_PENDING`. Use the owner preview and confirmed deletion to release known pins, then start a fresh upload with a new idempotency key. There is no automatic blind retry of external writes. Read-only calls retry transient network, 408, 429 and 5xx failures once after a short delay. The application uses HTTPX connect and operation timeouts. HTTP 401 and 403 surface as safe per-replica codes without tokens or provider response bodies.

The database records an intent before each upload, and the remote receipt before pin verification. A database failure after a remote success can still leave a pin without a known ID. Reconcile that file ID and index against provider records before retrying cleanup. Unidentified objects are left untouched. This release has no automatic orphan discovery, repair worker or transparent re-upload of a failed attempt.

Confirmed deletion first blocks new downloads and removes the file's envelopes and active grants. The backend checks other tracked references to the same provider object before unpinning. PostgreSQL advisory locks coordinate the last-reference check with concurrent custody writes. Tombstones, replica history, audit records and immutable local commitments survive normal deletion. HTTP 202 means cleanup needs another identical request or operator reconciliation. Unpinning cannot erase public IPFS caches or prior downloads.

## Filebase credentials

Set `FILEBASE_RPC_URL=https://rpc.filebase.io`, `FILEBASE_BUCKET=secureshare-ipfs` and `FILEBASE_API_TOKEN` in the ignored backend environment. RPC authority comes from the **bucket selected when generating the token**. The bucket label in the environment is for operations and reset scoping. The RPC API does not select a bucket with a request parameter. Keep the dedicated bucket scoped to application pins.

The official RPC reference specifies a bucket-specific bearer token. It gives no contractual lifetime or refresh endpoint. This console-issued token had no readable expiry hint. If authentication fails, generate a fresh RPC token for the same bucket and restart the API to reload it. A 403 may also indicate insufficient permissions. Downloads can still use Pinata during a Filebase auth outage. New uploads require both providers. [Filebase RPC documentation](https://filebase.com/docs/ipfs/rpc-api)

For unattended operation, Filebase also documents direct uploads to IPFS buckets through its S3-compatible endpoint at `s3.filebase.com`, using SigV4, an access-key ID and secret access key. These are additional credentials. The code uses RPC only. [Filebase IPFS uploads](https://filebase.com/docs/ipfs/pinning/pinning-files). [S3 authentication](https://filebase.com/docs/s3-api/authentication)

## Manual test in Postman

1. Use the backend startup steps in the [README](../README.md). Set a local Postman variable `base` to `http://127.0.0.1:8000`. Check `GET {{base}}/ready`. Keep tokens in local secret variables.
2. Register two disposable users at `POST /api/v1/auth/register` with JSON fields `username` and `password`. Save the second user's public `id` as `guestId`. Log in as each using `POST /api/v1/auth/login`, body `x-www-form-urlencoded`, fields `username` and `password`. Save the two access tokens locally.
3. As the owner, send `POST /api/v1/files/upload` with Bearer authorization and form-data field `file` of type **File**. Use a dummy file larger than the configured chunk size (default 5 MiB). Save the returned `id` as `fileId`. Expect 201 and `COMPLETED`.
4. As the owner, inspect `GET /api/v1/files/{{fileId}}/replicas`. Expect one Pinata and one Filebase receipt per index and `fully_replicated_at_last_check` true. Compare provider CIDs by index. Inspect `GET /api/v1/files/{{fileId}}/integrity` for the commitment and receipt.
5. Send `GET /api/v1/files/{{fileId}}/download` as the guest. Expect 404. As owner, `POST /api/v1/files/{{fileId}}/share` with JSON `{"recipient_id":"{{guestId}}"}`. Repeat the guest download using **Send and Download**. Compare the original and recovered files with `Get-FileHash -Algorithm SHA256`.
6. As owner, `DELETE /api/v1/files/{{fileId}}/share/{{guestId}}`. The next guest download should return 404. The automated live test exercises controlled per-provider outages without changing real tokens, gateways or pins.
7. Only for a disposable file you intend to remove, preview `GET /api/v1/files/{{fileId}}/deletion-preview` as owner, then `DELETE /api/v1/files/{{fileId}}?confirm={{fileId}}`. Expect 200 with `DELETED` or 202 with `DELETE_PENDING`. Recheck the replica history before retrying.

## Development reset

From the repository root, run the **read-only preview**. The detailed option lists file IDs, CIDs and remote object references held by this installation.

```powershell
.\.venv\Scripts\python.exe backend\scripts\dev_reset.py
.\.venv\Scripts\python.exe backend\scripts\dev_reset.py --details
```

Review **all accounts and files** in the selected development branch, the object counts, unresolved requests and the scope fingerprint. Objects without a SecureShare database receipt, including standalone provider probes or unrelated uploads, are excluded. Resolve ambiguous writes before clearing their evidence. Keep the API and any other development writers stopped during an approved reset.

Only after the operator explicitly approves that preview, rerun with `--apply <preview-scope>` and type the matching interactive confirmation. Any provider failure preserves the remaining database ledger. Preview again before retrying. The final transaction clears only the fixed application tables, uses RESTRICT, and preserves the Alembic revision and schema. No credentials, keys on disk, source, buckets or projects are changed. Clearing the user key rows intentionally makes the removed users' encrypted private keys unavailable.

For a crashed upload left in an intermediate file state, first stop writers and inspect its chunks, per-provider intents, provider receipts and any stored transaction hash. Resolve ambiguous WRITING/UNKNOWN receipts using independently verified provider records. Preserve uncertain records for investigation. Only a reconciled, abandoned upload should be transitioned to CLEANUP_PENDING by a development operator. Never infer a remote object identity from a filename alone.

The script leaves Hardhat alone. If the operator separately approves discarding the entire local development chain, stop that specific Hardhat node, start `npm.cmd run node` in `blockchain`, then run `npm.cmd run deploy` in a second terminal. Restart the backend to reload the deployment address. This operation loses all earlier local commitments.

## Availability boundary

The target tolerates loss of one storage provider for reads of fully replicated files. It requires both providers for new writes and still depends on Neon, the trusted backend, its custody key and the correct local chain. The design uses full replicas, with roughly twice the remote storage. It provides neither erasure coding nor a guarantee of regional independence, permanent pin retention or continuous availability.
