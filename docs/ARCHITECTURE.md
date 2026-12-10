# Architecture

The trusted FastAPI process authenticates a user, enforces permission checks and performs cryptographic operations. Neon holds queryable metadata and encrypted key material. Pinata and Filebase independently receive identical encrypted chunk bytes. Hardhat holds file IDs, versions, registration times and commitments.

```mermaid
flowchart LR
  User -->|JWT and multipart upload| API[FastAPI on loopback]
  API -->|Metadata and envelopes| DB[(Neon PostgreSQL)]
  API -->|Encrypted chunks| IPFS[Pinata]
  API -->|Same encrypted chunks| FB[Filebase RPC]
  API -->|Signed transaction| Chain[Hardhat registry]
```

Upload creates a pending file, encrypts to a temporary file, adds the owner envelope, sends chunks sequentially and commits each CID and pin ID. The service signs a canonical manifest and checkpoints metadata before sending the registration. A successful receipt and contract read-back precede COMPLETED.

Download locks the file row to coordinate authorization with revocation. It checks the signature and blockchain commitment, matches ordered metadata, downloads and hashes every chunk, unwraps the requester's key and verifies the GCM tag. Only then can a response stream begin.

The prototype uses one Uvicorn worker with a process-local lock around signer nonce allocation and broadcast. Run one API instance per signer. Neon row locks serialize concurrent permission changes. Adding more workers requires coordinated nonce management.

## Failure and retry

- A caller can send an `Idempotency-Key` UUID. The owner and key identify a single attempt. A repeated key returns 409 with the original file ID. Inspect the file status before starting a new attempt.
- A failure before external writes records FAILED. A failure after pinning may have started records CLEANUP_PENDING, including ambiguous HTTP or transaction timeouts. A process crash can leave the last durable intermediate state. All these states block download.
- For a failed attempt, list its `file_chunks` in Neon. Reconcile `pin_id` and the Pinata filenames `<file-id>-<index>.bin` against the dashboard. A timeout can leave a pin without a DB row. Check whether a pin is still referenced before removing it.
- A SUBMITTING blockchain row preserves the expected signed transaction hash. Inspect the local receipt and registry before deciding whether to retry. A new upload attempt uses fresh encryption and a new file ID. Confirmed owner deletion cleans up recorded pins. Partial resume and chain reconciliation require operator action.
- The backend does not re-send uncertain Pinata POSTs. Public content can persist after a provider unpins it. See [replication and failure handling](REPLICATION.md) for the two-provider policy.
