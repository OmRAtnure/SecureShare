# API guide

Base URL `http://127.0.0.1:8000`. [Swagger UI](http://127.0.0.1:8000/docs) lists request and response schemas. Usernames are case-insensitive, 3–64 characters. Passwords are 12–128 characters. Login uses OAuth2 form fields `username` and `password`. Other `/api/v1` endpoints require a bearer JWT, except registration. The authenticated subject supplies the acting identity.

| Method and path | Result |
|---|---|
| GET /health, GET /ready | Liveness and dependency checks. Readiness returns 503 when configuration, the Neon revision or the local registry is unavailable. |
| POST /api/v1/auth/register | JSON fields `username`, `password`. Returns public user identity, 201. |
| POST /api/v1/auth/login | URL-encoded credentials. Returns `access_token` and `token_type`. |
| GET /api/v1/auth/me | Current public user identity and recipient UUID. |
| POST /api/v1/files/upload | Multipart field `file`. Optional UUID header `Idempotency-Key`. Returns the completed file, 201. |
| GET /api/v1/files | Owned files and completed files shared with the requester. Optional `limit` and `offset`. |
| GET /api/v1/files/{id} | Accessible metadata and upload status. |
| GET /api/v1/files/{id}/download | Verified file bytes with a safe attachment name. |
| POST /api/v1/files/{id}/share | Owner submits JSON `{"recipient_id":"<registered-user-uuid>"}`. Adds a grant and key envelope atomically. |
| GET /api/v1/files/{id}/permissions | Owner retrieves active and revoked grants. |
| DELETE /api/v1/files/{id}/share/{recipient_id} | Owner revokes access and removes the envelope, 204. |
| POST /api/v1/files/{id}/verify | Runs the download verification pipeline and discards the verified plaintext. |
| GET /api/v1/files/{id}/integrity | Stored commitment, receipt metadata and last verification outcome. |
| GET /api/v1/audit | Current user's actions and outcomes. Optional `limit` and `offset`. |

Owner replica status, deletion preview and confirmed file deletion are documented in the [Postman walkthrough](REPLICATION.md).

## Example session

1. In Swagger, register an owner and a second user using separate passwords. Save the second user's public UUID.
2. Authorize as the owner. Upload a dummy file, copy its ID and use the download endpoint.
3. Share the file with the second user's UUID. Authorize as the second user and download it.
4. Authorize as the owner and revoke. A later download as the second user returns 404.

Unauthorized file lookups return 404. Invalid credentials return 401. Oversize uploads return 413. Incomplete files and detected integrity mismatches return 409. Provider failures return 503. Upload failure responses include the attempt ID once allocated. The API never returns protected key blobs.
