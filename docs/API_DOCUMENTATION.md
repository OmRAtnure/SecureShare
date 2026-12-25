# API guide

The [Render demo profile](RENDER.md) restricts cross-origin browser requests to configured origins. It returns 403 for disabled registration or upload, and 429 with `Retry-After` when demo capacity or a rate limit is reached. Local Vite proxy requests do not require a CORS origin entry.

Base URL `http://127.0.0.1:8000`. [Swagger UI](http://127.0.0.1:8000/docs) lists request and response schemas. Usernames are case-insensitive, 3–64 characters. Passwords are 12–128 characters. Login uses OAuth2 form fields `username` and `password`. Other `/api/v1` endpoints accept a bearer JWT or the session cookie, except registration. Browser calls include credentials and `X-SecureShare-Client: web` on every request. Browser writes require an exact trusted Origin. An explicit Authorization header takes priority. The authenticated subject supplies the acting identity.

| Method and path | Result |
|---|---|
| GET /health, GET /ready | Liveness and dependency checks. Readiness returns 503 when a required dependency is unavailable. The selected Hardhat or Sepolia registry is reported as `blockchain_registry`. |
| POST /api/v1/auth/register | JSON fields `username`, `password`. Returns public user identity, 201. |
| POST /api/v1/auth/login | URL-encoded credentials. Browser mode sets an HttpOnly cookie and returns 204 with no body. Other clients receive 200 with `access_token` and `token_type`. |
| POST /api/v1/auth/logout | Cookie or bearer token, empty body. Cookie logout also clears the cookie. Returns 204 with an empty body after committing revocation. Reusing that token returns 401. |
| GET /api/v1/auth/me | Current public user identity and recipient UUID. `X-Session-Expires` gives the original expiry in Unix seconds. |
| POST /api/v1/files/upload | Multipart field `file`. Optional UUID header `Idempotency-Key`. Returns the completed file, 201. |
| GET /api/v1/files | Owned files and completed files shared with the requester. Optional `limit` and `offset`. |
| GET /api/v1/files/{id} | Accessible metadata and upload status. |
| GET /api/v1/files/{id}/download | Verified original bytes for the owner or an active VIEW_DOWNLOAD grant. An active VIEW_ONLY grant receives 403. |
| POST /api/v1/files/{id}/share | Owner submits recipient_id and optional permission_level. Omission defaults to VIEW_DOWNLOAD. Repeating the same active level is idempotent. Requesting a different level on an active grant returns 409. |
| PATCH /api/v1/files/{id}/share/{recipient_id} | Owner sends a required permission_level. Updates an active grant in place and returns the updated grant. Missing or inactive grant returns 404. |
| GET /api/v1/files/{id}/permissions | Owner retrieves active and revoked grants with recipient_id, recipient_username, permission_level and active. |
| GET /api/v1/files/{id}/preview | Verified preview metadata with name, type, pages, available and effective_permission. |
| GET /api/v1/files/{id}/preview/{page} | One-based rendered page, image/png and Cache-Control no-store. View-only pages include a server-side watermark. |
| DELETE /api/v1/files/{id}/share/{recipient_id} | Owner revokes access and removes the envelope, 204. |
| POST /api/v1/files/{id}/verify | Runs the download verification pipeline and discards the verified plaintext. |
| GET /api/v1/files/{id}/integrity | Stored commitment, receipt metadata and last verification outcome. |
| GET /api/v1/audit | Current user's actions and outcomes. Optional `limit` and `offset`. Alongside `file_id`, nullable `file_name` contains the current name for owned records or completed files with an active grant. It is null for non-file events, inaccessible files and revoked shares. |

Upload, list and detail responses include `owner_username` in each `FileView`. This public display name comes from the existing user identified by `owner_id`. The list query joins the owner username once per page. Clients use the UUID for identity and the existing `effective_permission` for displaying actions. FastAPI independently authorizes each request. This response addition requires no database migration.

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

## Test protected previews in Postman

Set the local variable `base` to `http://127.0.0.1:8000/api/v1` for this table. Use secret local variables for passwords and tokens. Owner and Guest mean Bearer Token authorization with `{{ownerToken}}` and `{{guestToken}}`, respectively. For raw JSON select `application/json`. File listing and detail include `effective_permission` as OWNER, VIEW_ONLY or VIEW_DOWNLOAD.

| Request | Authorization and body | Expected |
|---|---|---|
| `POST {{base}}/auth/register` twice | No auth. `{"username":"{{ownerName}}","password":"{{password}}"}`, then use `{{guestName}}` | 201 for each disposable account |
| `POST {{base}}/auth/login` twice | No auth. x-www-form-urlencoded fields `username` and `password` for each account | Save each access_token locally |
| `POST {{base}}/files/upload` | Owner. form-data field `file` of type File, choose a disposable PDF | 201 COMPLETED. Save id as `fileId` |
| `GET {{base}}/files/{{fileId}}/preview/1` and `GET {{base}}/files/{{fileId}}/download` | Owner, no body | A PNG rendition and the original PDF, respectively |
| `GET {{base}}/users/lookup?username={{guestName}}` | Owner | Save id as `guestId` |
| `POST {{base}}/files/{{fileId}}/share` | Owner. `{"recipient_id":"{{guestId}}","permission_level":"VIEW_ONLY"}` | 200, recipient username and active grant |
| `GET {{base}}/files/{{fileId}}/permissions` | Owner | Username, UUID, permission level and status |
| `GET {{base}}/files/{{fileId}}/preview` | Guest | 200, page count and VIEW_ONLY |
| `GET {{base}}/files/{{fileId}}/preview/1` | Guest | 200, watermarked PNG |
| `GET {{base}}/files/{{fileId}}/download` | Guest | 403 |
| `PATCH {{base}}/files/{{fileId}}/share/{{guestId}}` | Owner. `{"permission_level":"VIEW_DOWNLOAD"}` | 200. Repeat guest preview and download. Use Send and Download, then compare SHA-256 with the source |
| Same PATCH | Owner. `{"permission_level":"VIEW_ONLY"}` | 200. Guest download returns 403 again |
| `DELETE {{base}}/files/{{fileId}}/share/{{guestId}}` | Owner | 204. Guest metadata, verify, preview and download return 404 |
| Repeat POST share | Owner, same view-only body | Active grant with a fresh envelope. Guest preview succeeds |
| `GET {{base}}/audit` | Owner, then guest | Actor-scoped share, change, revoke, preview and denial history |
| `GET {{base}}/files/{{fileId}}/deletion-preview`, then `DELETE {{base}}/files/{{fileId}}?confirm={{fileId}}` | Owner, disposable file only | Inspect managed cleanup according to returned status |

Use the same preview requests for supported images, TXT and CSV. Unsupported types return 415. Size and complexity limits return 413. Invalid page syntax, malformed or password-protected input and worker timeout return 422. A positive page beyond the document returns 404. A busy renderer returns 429. Integrity and storage failures retain the verified retrieval pipeline's 409 or 503 response.
