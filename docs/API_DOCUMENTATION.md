# API guide

Base URL `http://127.0.0.1:8000`. [Swagger UI](http://127.0.0.1:8000/docs) lists request and response schemas. Usernames are case-insensitive, 3–64 characters. Passwords are 12–128 characters. Login uses OAuth2 form fields `username` and `password`. Other `/api/v1` endpoints require a bearer JWT, except registration. The authenticated subject supplies the acting identity.

| Method and path | Result |
|---|---|
| GET /health, GET /ready | Liveness and dependency checks. Readiness returns 503 when configuration, the Neon revision or the local registry is unavailable. |
| POST /api/v1/auth/register | JSON fields `username`, `password`. Returns public user identity, 201. |
| POST /api/v1/auth/login | URL-encoded credentials. Returns `access_token` and `token_type`. |
| POST /api/v1/auth/logout | Bearer token, empty body. Returns 204 with an empty body after committing revocation. Reusing that token returns 401. |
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

### Test logout in Postman

Set a local variable `base` to `http://127.0.0.1:8000`. Set local variables `username` and `password` to a fresh username and a password of 12–128 characters. Keep both token variables local.

| Step | Request | Body and authorization | Expected |
|---|---|---|---|
| 1 | `POST {{base}}/api/v1/auth/register` | No Auth. Raw JSON, Content-Type `application/json`: `{"username":"{{username}}","password":"{{password}}"}` | 201 and a public user ID |
| 2 | `POST {{base}}/api/v1/auth/login` | No Auth. Body `x-www-form-urlencoded`, fields `username={{username}}` and `password={{password}}` | 200. Save `access_token` as `tokenA` |
| 3 | Repeat step 2 | Same credentials | 200. Save the new token as `tokenB` |
| 4 | `GET {{base}}/api/v1/auth/me` | Bearer Token `{{tokenA}}`, no body | 200 and the user ID from step 1 |
| 5 | `POST {{base}}/api/v1/auth/logout` | Bearer Token `{{tokenA}}`, no body | 204 and zero response bytes |
| 6 | Repeat steps 4 and 5 | Keep `{{tokenA}}` selected | Both requests return 401 |
| 7 | `GET {{base}}/api/v1/auth/me`, then `GET {{base}}/api/v1/audit` | Bearer Token `{{tokenB}}`, no body | Both return 200. The audit includes one successful `LOGOUT` |
| 8 | Repeat step 2 and then step 4 with the newly issued token | Same credentials | Login succeeds and the new token authenticates |

### Test file sharing in Swagger

1. In Swagger, register an owner and a second user using separate passwords. Save the second user's public UUID.
2. Authorize as the owner. Upload a dummy file, copy its ID and use the download endpoint.
3. Share the file with the second user's UUID. Authorize as the second user and download it.
4. Authorize as the owner and revoke. A later download as the second user returns 404.

Unauthorized file lookups return 404. Invalid credentials return 401. Oversize uploads return 413. Incomplete files and detected integrity mismatches return 409. Provider failures return 503. Upload failure responses include the attempt ID once allocated. The API never returns protected key blobs.
## Frontend discovery endpoints

Both endpoints require the existing bearer token and use the same revocation check as the file API.

| Method and path | Successful response | Validation |
|---|---|---|
| `GET /api/v1/users/lookup?username={username}` | `{"id":"<uuid>","username":"<canonical username>"}` | Exact case-insensitive username, 3–64 ASCII letters, digits, underscores, periods or hyphens. Invalid syntax returns 422 and an absent account returns 404. |
| `GET /api/v1/upload-config` | `{"max_upload_bytes":104857600}` with the configured byte limit | Read from the server's active settings. |

Lookup supports authenticated individual account discovery. There is no prefix search or directory listing. An authenticated caller can test individual guesses. The current single-machine service has no per-client rate limiter. Existing upload, permission and token schemas remain compatible.
