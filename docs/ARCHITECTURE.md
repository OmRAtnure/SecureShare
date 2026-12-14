# Architecture

## Protected previews

For each preview metadata or page request, FastAPI authenticates the user, locks the file row and resolves the current grant. For supported input it verifies the signed manifest and registry commitment, retrieves and verifies replicated ciphertext, recovers the DEK with the requester's envelope, and authenticates the decryption. It holds the row lock through rendering and the delivery audit, serializing permission changes against preview generation.

A one-shot worker reads the verified temporary file. PDFium rasterizes the requested PDF page. Pillow decodes still images, draws text and CSV tables, applies any watermark and produces a new PNG. The standard pypdfium2 wheel omits the optional JavaScript/XFA build. The worker does not initialize forms, execute embedded actions or install external-resource fetching callbacks. Each process handles one request, avoiding concurrent PDFium calls inside a process. The API releases the temporary plaintext and returns the result directly to the authenticated browser.

The tested Windows Python 3.12 wheels are Pillow 13.0.0 and pypdfium2 5.15.2. Pillow uses MIT-CMU. The pypdfium2 binding offers Apache-2.0 or BSD-3-Clause terms. Retain the PDFium and third-party notices distributed with its binary wheel when redistributing the software. [Pillow licensing](https://pillow.readthedocs.io/en/stable/about.html#license) · [PDFium wheel and licenses](https://pypi.org/project/pypdfium2/)

The trusted FastAPI process authenticates a user, enforces permission checks and performs cryptographic operations. Neon holds queryable metadata and encrypted key material. Pinata and Filebase independently receive identical encrypted chunk bytes. The [selected registry](BLOCKCHAIN_DESIGN.md) holds file IDs, versions, registration times and commitments.

```mermaid
flowchart LR
  User -->|JWT and multipart upload| API[FastAPI on loopback]
  API -->|Metadata and envelopes| DB[(Neon PostgreSQL)]
  API -->|Encrypted chunks| IPFS[Pinata]
  API -->|Same encrypted chunks| FB[Filebase RPC]
  API -->|Signed transaction| Chain[Hardhat or Sepolia registry]
```

Upload creates a pending file, encrypts to a temporary file, adds the owner envelope, sends chunks sequentially and commits each CID and pin ID. The service signs a canonical manifest and checkpoints metadata before sending the registration. A successful receipt and contract read-back precede COMPLETED.

Download locks the file row to coordinate authorization with revocation. It checks the signature and blockchain commitment, matches ordered metadata, downloads and hashes every chunk, unwraps the requester's key and verifies the GCM tag. Only then can a response stream begin.

The prototype uses one Uvicorn worker with a process-local lock around signer nonce allocation, broadcast and receipt confirmation. Run one API instance per signer. Neon row locks serialize concurrent permission changes. Adding more workers requires coordinated nonce management.

## Failure and retry

- A caller can send an `Idempotency-Key` UUID. The owner and key identify a single attempt. A repeated key returns 409 with the original file ID. Inspect the file status before starting a new attempt.
- A failure before external writes records FAILED. A failure after pinning may have started records CLEANUP_PENDING, including ambiguous HTTP or transaction timeouts. A process crash can leave the last durable intermediate state. All these states block download.
- For a failed attempt, list its `file_chunks` in Neon. Reconcile `pin_id` and the Pinata filenames `<file-id>-<index>.bin` against the dashboard. A timeout can leave a pin without a DB row. Check whether a pin is still referenced before removing it.
- A SUBMITTING blockchain row preserves the expected signed transaction hash. Inspect the receipt and registry on the recorded chain before deciding whether to retry. A new upload attempt uses fresh encryption and a new file ID. Confirmed owner deletion cleans up recorded pins. Partial resume and chain reconciliation require operator action.
- The backend does not re-send uncertain Pinata POSTs. Public content can persist after a provider unpins it. See [replication and failure handling](REPLICATION.md) for the two-provider policy.
