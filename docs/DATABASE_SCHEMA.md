# Neon schema

Revision `0004_permission_levels` adds the required string column `access_permissions.permission_level`. PostgreSQL defaults it to `VIEW_DOWNLOAD` and enforces the two allowed values with `ck_permission_level`. Existing active and inactive grants retain their previous level of access. The file/recipient pair remains unique. PATCH changes the active grant under a file lock. Re-sharing a revoked grant creates a new envelope and applies the selected level. Downgrade refuses to widen an active view-only grant. The upgrade utility compares all pre-existing row values on all eleven application tables before committing. [Migration verifier](../backend/scripts/migrate_permissions.py)

Revision `0003_revoked_tokens` added the eleventh application table. Its UUID primary key `jti` identifies one signed access token. Each row stores a required, indexed `user_id` foreign key to `users.id`, an indexed `expires_at` copied from the token, and a server-generated `revoked_at`. Both timestamps include the timezone. The row and its successful logout audit event commit together. The reset utility includes this table through SQLAlchemy metadata.

For periodic maintenance, an operator can run the following statement in the Neon SQL Editor on the development database. The one-day grace period keeps recently expired entries through minor clock differences. Audit history is retained.

```sql
DELETE FROM revoked_tokens
WHERE expires_at < CURRENT_TIMESTAMP - INTERVAL '1 day';
```

Revision `0002_chunk_replicas` adds the tenth application table, `chunk_replicas`, unique on `(chunk_id, provider)`. It stores provider-specific CIDs, object IDs, state, safe failure code and pin verification time. Existing files retain their original manifests and Pinata receipts. Chunk CID and pin ID can be null while an upload is incomplete. [Migration and replication policy](REPLICATION.md)

Alembic revision `0001_initial` creates nine application tables. Every row has a UUID primary key and timezone-aware creation and update timestamps. SQLAlchemy sets the update timestamp on ORM changes. PostgreSQL enforces references and uniqueness.

| Table | Data and relationships |
|---|---|
| users | Unique normalized username and Argon2id password hash |
| user_crypto_keys | One suite-versioned key set per user, public keys and AES-GCM-protected private key blobs |
| files | Owner foreign key, safe display name, version, size, upload and last verification states |
| file_chunks | File ID, unique per-file position, Pinata file ID, CID, ciphertext length and SHA-256 |
| file_manifests | One JSONB manifest per file, signer key reference, canonical SHA-256 and ML-DSA signature |
| key_envelopes | One per file and recipient, ML-KEM encapsulation, authenticated wrapped DEK and suite version. Composite FK binds the key to its recipient. |
| access_permissions | Unique file/recipient grant with active flag. Revocation retains the inactive row. |
| audit_logs | Actor, optional file, event, outcome and time. API reads are actor-scoped. |
| blockchain_records | One per file, unique signed transaction hash, contract, chain ID, block and submission status |

Application uploads currently create version 1 for a new UUID. The contract accepts additional consecutive versions. Supporting content revisions through the API would require a revision table or equivalent migration. Chunk order, owners, recipients, file status and audit lookups have indexes or uniqueness constraints.

Use `alembic upgrade head` from `backend`. `alembic upgrade head --sql` generates PostgreSQL DDL offline. The live database test applies the revision to a disposable Neon branch and checks constraints and relationships.
