# SecureShare project specification
## Current frontend integration phase

Build on the existing SecureShare backend and React workspace. Use the README for current startup instructions and docs/IMPLEMENTATION_PROGRESS.md for measured outcomes. The fresh-PC setup sections below document how to recreate the original backend.

The current implementation uses Neon PostgreSQL, trusted-backend cryptography, Pinata and Filebase replicas, and a loopback Hardhat registry. Apply docs/REPLICATION.md where the original storage design describes one provider.

Prioritize working authentication, file operations, and measured integration tests.

---

# 1. PROJECT DETAILS

**Project Title:**

An Enhanced Blockchain-Based Secure and Reliable Data Management Framework for Decentralized Cloud Computing Environments.

**Project Aim:**

To design and implement a secure data management framework for decentralized cloud environments using encrypted off-chain storage, post-quantum cryptography, blockchain-based integrity verification, and controlled data sharing.

## Main objectives

1. Securely upload and download files.
2. Encrypt files using AES-256-GCM.
3. Use ML-KEM for post-quantum key establishment and protection of file encryption keys.
4. Use ML-DSA for digital signatures and manifest verification.
5. Store encrypted file chunks using Pinata-hosted IPFS.
6. Store file metadata, manifests, permissions, and key envelopes in Neon PostgreSQL.
7. Use SHA-256 to verify file and chunk integrity.
8. Use Solidity smart contracts and a local Hardhat blockchain for integrity commitments and audit events.
9. Implement permission-based sharing and application-level access revocation.
10. Verify file integrity before returning decrypted files.

---

# 2. FINAL APPROVED TECHNOLOGY STACK

Use only the following selected architecture:

| Component | Technology |
|---|---|
| Operating system | Fresh Windows PC |
| Code editor | Visual Studio Code |
| Programming language | Python 3.12 |
| Backend | FastAPI |
| Backend server | Uvicorn |
| Frontend | React + Vite, integrated with the existing FastAPI routes |
| Database | Neon PostgreSQL |
| ORM | SQLAlchemy |
| Database migrations | Alembic |
| File storage | IPFS through Pinata |
| File encryption | AES-256-GCM |
| Key establishment | ML-KEM (NIST FIPS 203) |
| Digital signatures | ML-DSA (NIST FIPS 204) |
| Key derivation | HKDF-SHA-256 |
| Hashing | SHA-256 |
| Smart contracts | Solidity |
| Blockchain development | Hardhat |
| Blockchain integration | web3.py |
| Testing | pytest |
| API testing | FastAPI Swagger /docs |
| Version control | Git and GitHub |

## Strict architecture decisions

- Pinata is the only selected hosted IPFS pinning provider.
- Neon PostgreSQL is the only selected application metadata database.
- Do not use OCI, AWS S3, Google Cloud Storage, Backblaze, Supabase Storage, Tigris, or any other object-storage provider.
- Do not use SQLite as a production or fallback database.
- Do not install or configure local Kubo nodes as part of the active architecture.
- Integrate the existing SecureShare frontend. Keep cryptographic operations and access control on the trusted backend.
- Do not introduce Redis, Kafka, Kubernetes, microservices, or unnecessary infrastructure.
- Use a local Hardhat development blockchain. Do not deploy to a paid public blockchain.
- Do not silently replace ML-KEM or ML-DSA with RSA, ECDH, Ed25519, or other classical cryptography.

---

# 3. FRESH PC ENVIRONMENT SETUP

First inspect the machine and available tools.

Check:

- Windows version
- Python installation
- Node.js and npm
- Git
- VS Code availability
- PowerShell version
- Available disk space

Do not assume that any dependency is installed.

Set up the required development environment:

1. Install or guide installation of Python 3.12.
2. Install Node.js LTS compatible with Hardhat.
3. Install Git.
4. Install VS Code if unavailable.
5. Create a fresh project directory:

`BE_final_year_Project`

6. Initialize Git.
7. Create a Python virtual environment.
8. Install backend dependencies.
9. Initialize the Hardhat blockchain project.
10. Create environment configuration files.
11. Create a clear README with exact PowerShell setup and run commands.

Use PowerShell-compatible commands.

Do not install duplicate software if a compatible version is already available.

If administrative permission or user interaction is needed for an installer, provide the exact command and continue with other independent setup tasks.

Do not expose API keys, passwords, private keys, or connection strings in terminal output or source files.

---

# 4. REQUIRED PROJECT STRUCTURE

Create a clean, modular structure similar to:

```text
BE_final_year_Project/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   ├── core/
│   │   ├── crypto/
│   │   ├── database/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   │   ├── storage/
│   │   │   ├── blockchain/
│   │   │   └── security/
│   │   ├── utils/
│   │   └── main.py
│   │
│   ├── migrations/
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
│
├── blockchain/
│   ├── contracts/
│   ├── scripts/
│   ├── test/
│   ├── hardhat.config.js
│   └── package.json
│
├── frontend/
│   └── README.md
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── CRYPTOGRAPHY_DESIGN.md
│   ├── BLOCKCHAIN_DESIGN.md
│   ├── API_DOCUMENTATION.md
│   ├── SECURITY.md
│   ├── TESTING.md
│   └── IMPLEMENTATION_PROGRESS.md
│
├── .gitignore
└── README.md
```

Adjust the structure if technically necessary, but maintain clear separation of responsibilities.

Maintain the React and Vite workspace in frontend/. The current scope includes owner-managed VIEW_ONLY and VIEW_DOWNLOAD grants, server-side authorization, and raster previews of verified files. Apply the two-provider design in docs/REPLICATION.md. Client-side encryption remains a future enhancement. Edge computing is outside the project scope.

---

# 5. NEON POSTGRESQL DATABASE

Set up Neon PostgreSQL as the application metadata database.

Create a database connection layer using SQLAlchemy and environment-based configuration.

Use Alembic for schema migrations.

Create suitable tables for:

- users
- user_crypto_keys
- files
- file_chunks
- file_manifests
- key_envelopes
- access_permissions
- audit_logs
- blockchain_records

Include:

- Primary keys
- Foreign keys
- Unique constraints
- Indexes
- Created and updated timestamps
- Appropriate relationships
- File upload status
- Storage and verification status
- Key and algorithm version information

Do not store plaintext passwords, raw DEKs, unprotected private keys, or shared secrets.

Use Argon2id for password hashing.

Create `.env.example` with placeholders for:

```env
DATABASE_URL=

PINATA_JWT=
PINATA_GATEWAY_URL=
PINATA_GATEWAY_TOKEN=

BLOCKCHAIN_RPC_URL=http://127.0.0.1:8545
BLOCKCHAIN_CHAIN_ID=
BLOCKCHAIN_CONTRACT_ADDRESS=
BLOCKCHAIN_PRIVATE_KEY=

JWT_SECRET_KEY=
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30

CHUNK_SIZE_MB=5
MAX_UPLOAD_SIZE_MB=100
```

Add other necessary settings if required.

Never commit `.env`.

**Important:** Do not claim that Neon is connected until a real connection has been tested with valid credentials. If credentials are unavailable, complete the implementation and provide the exact setup instructions.

---

# 6. PINATA IPFS STORAGE IMPLEMENTATION

Integrate Pinata through its official API.

The backend must:

1. Accept a file upload.
2. Encrypt the file before any external storage operation.
3. Split encrypted content into application-level chunks.
4. Calculate SHA-256 for every chunk.
5. Upload each encrypted chunk to Pinata.
6. Capture the CID returned for each chunk.
7. Preserve chunk ordering.
8. Store the CID, hash, index, size, and file relationship in Neon.
9. Retrieve encrypted chunks using their CIDs.
10. Verify hashes before reconstructing the encrypted file.

Create a dedicated Pinata storage service.

Requirements:

- Keep the Pinata JWT strictly on the backend.
- Never expose credentials to the frontend.
- Use timeouts and appropriate error handling.
- Handle failed uploads.
- Do not mark a file as completed if required chunks have not been uploaded and recorded successfully.
- Avoid duplicate uploads when retrying where practical.
- Use official, documented Pinata endpoints and current API authentication requirements.
- Do not invent API endpoints or pretend an upload succeeded.

Use Pinata as hosted IPFS pinning. Do not configure local Kubo nodes.

**Important storage limitation:** One Pinata account/provider does not automatically provide independently verified multi-provider redundancy. Application-level chunking is not erasure coding. Do not claim guaranteed fault tolerance, replica recovery, or node-failure recovery unless actually implemented and tested.

---

# 7. CRYPTOGRAPHIC IMPLEMENTATION

Implement real cryptographic functionality using maintained libraries.

## A. AES-256-GCM

Use Python's maintained cryptography library.

- Generate a cryptographically secure random 256-bit DEK for each file.
- Generate a unique 96-bit nonce for each encryption operation.
- Encrypt file content using AES-256-GCM.
- Preserve nonce and authentication tag information correctly.
- Use suitable authenticated additional data (AAD), such as file ID and version, where appropriate.
- Verify the authentication tag during decryption.
- Reject corrupted or modified ciphertext.

Design the implementation to avoid unnecessary memory usage for larger files. Document any size limitations.

## B. ML-KEM — NIST FIPS 203

Implement post-quantum key establishment.

Use a maintained implementation that genuinely supports standardized ML-KEM.

Workflow:

1. Recipient has an ML-KEM key pair.
2. Obtain and validate the recipient's public key.
3. Encapsulate using the recipient's public key.
4. Obtain the shared secret.
5. Derive a wrapping key using HKDF-SHA-256.
6. Protect the file DEK using authenticated encryption.
7. Store the encapsulation output and wrapped DEK as a recipient-specific key envelope.
8. Recipient decapsulates using their private key.
9. Recipient derives the same wrapping key and recovers the DEK.

The file owner must also have a valid owner-access envelope.

Do not store raw DEKs or shared secrets in Neon.

Do not store unprotected private keys.

## C. ML-DSA — NIST FIPS 204

Implement actual ML-DSA digital signatures.

Use it to:

- Generate signing keys.
- Sign canonical manifests.
- Verify signatures during file retrieval.
- Reject invalid or modified manifests.

Store public keys and appropriate key identifiers.

Protect private signing keys and document their custody.

## D. Library compatibility

Check real compatibility with the selected Python version and Windows.

Open Quantum Safe/liboqs may be evaluated, but do not assume that a package installs or works merely because it exists.

If a required library cannot be installed or used:

- Do not write a fake implementation.
- Do not substitute a classical algorithm and call it post-quantum.
- Isolate the cryptographic interface.
- Document the exact blocker.
- Implement and test all independent modules that can proceed.
- Provide a clear next action.

Never implement cryptographic algorithms from scratch.

---

# 8. MANIFEST AND INTEGRITY MANAGEMENT

Create a canonical, versioned file manifest.

It should contain appropriate fields such as:

- File ID
- Owner ID
- File name or safe display metadata
- File version
- Original file size
- Encryption algorithm and version
- Encryption nonce
- Ordered chunk CIDs
- Individual chunk SHA-256 hashes
- Complete ciphertext SHA-256 hash
- Key-envelope references
- Signing key identifier
- Manifest creation timestamp
- Manifest format version

Do not include:

- DEKs
- Private keys
- Shared secrets
- Plaintext file content

Serialize the manifest deterministically before signing.

Sign the canonical manifest using ML-DSA.

Verify its signature before trusting the manifest during retrieval.

Use SHA-256 for chunk and complete ciphertext verification.

Keep CID addressing, SHA-256 hashes, AES-GCM authentication, ML-DSA signatures, and blockchain commitments as distinct security mechanisms. Do not describe them as interchangeable.

---

# 9. SMART CONTRACT AND BLOCKCHAIN INTEGRATION

After database and storage foundations are implemented, integrate a local blockchain.

Use:

- Solidity
- Hardhat
- web3.py
- Local Hardhat development network

Create a smart contract to record and verify file integrity commitments.

The contract should support:

- File identifier
- File version
- Manifest commitment or hash
- Owner or authorized account reference where appropriate
- Registration timestamp
- Integrity-related audit events

Implement functions to:

1. Register a file manifest commitment.
2. Verify a stored commitment.
3. Emit appropriate events.
4. Prevent unauthorized updates or duplicate registration where applicable.
5. Handle version updates safely.

Do not store:

- Actual files
- Plaintext data
- DEKs
- Private keys
- Shared secrets
- Sensitive personal information

Connect the backend using web3.py.

Wait for a successful transaction receipt before marking blockchain registration successful.

Store transaction hash, block number, contract address, chain ID, and registration status in Neon.

Create deployment scripts and automated contract tests.

Use only a local development network for this sprint.

Do not claim public blockchain deployment.

---

# 10. COMPLETE FILE UPLOAD WORKFLOW

Implement this sequence:

1. Authenticate the uploader.
2. Validate file and request.
3. Generate a unique file ID.
4. Generate a random AES-256 DEK.
5. Encrypt the original file using AES-256-GCM.
6. Create an owner-access key envelope using ML-KEM and HKDF-SHA-256.
7. Split encrypted bytes into application-level chunks.
8. Calculate SHA-256 for each chunk.
9. Upload encrypted chunks through Pinata.
10. Receive and record each CID.
11. Create the ordered manifest.
12. Calculate the manifest commitment.
13. Sign the canonical manifest using ML-DSA.
14. Save metadata, CIDs, hashes, signature, and key envelopes in Neon.
15. Register the manifest commitment on the local blockchain.
16. Wait for a successful transaction receipt.
17. Mark the file as COMPLETED only after all required steps succeed.

Use explicit upload states, for example:

- PENDING
- ENCRYPTING
- CHUNKING
- UPLOADING_TO_IPFS
- STORING_METADATA
- SIGNING_MANIFEST
- REGISTERING_BLOCKCHAIN
- COMPLETED
- FAILED
- PARTIALLY_FAILED
- CLEANUP_PENDING

Handle partial failures safely. Do not leave a file marked as completed if a required operation failed.

Document retry and cleanup behavior.

---

# 11. COMPLETE FILE DOWNLOAD WORKFLOW

Implement this sequence:

1. Authenticate the requester.
2. Check file access permission.
3. Retrieve file metadata and manifest from Neon.
4. Verify ML-DSA manifest signature.
5. Verify manifest commitment against the blockchain record.
6. Retrieve encrypted chunks from Pinata using their CIDs.
7. Verify each chunk's SHA-256 hash.
8. Reconstruct encrypted content in the correct order.
9. Verify the complete ciphertext SHA-256 hash.
10. Recover the DEK through the user's ML-KEM key envelope.
11. Decrypt using AES-256-GCM.
12. Verify the GCM authentication tag.
13. Return the original file only after every required check succeeds.
14. Record the download and verification result in audit logs.

Reject tampered data and unauthorized requests.

---

# 12. AUTHENTICATION, SHARING AND ACCESS CONTROL

Implement backend authentication and authorization.

Required capabilities:

- User registration
- User login
- JWT authentication
- Password hashing with Argon2id
- File ownership
- Permission-based sharing
- Recipient-specific key envelopes
- Access revocation
- Audit logging

Revocation must prevent future downloads through the application.

Clearly document that revocation cannot erase a file or key that a recipient has already downloaded.

Do not trust frontend-supplied user IDs or permission claims.

All permission checks must be enforced by the backend.

---

# 13. REQUIRED FASTAPI ENDPOINTS

Implement a clean API structure with appropriate request and response schemas.

Suggested endpoints:

```text
GET    /health
GET    /ready

POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/me

POST   /api/v1/files/upload
GET    /api/v1/files
GET    /api/v1/files/{file_id}
GET    /api/v1/files/{file_id}/download

POST   /api/v1/files/{file_id}/share
GET    /api/v1/files/{file_id}/permissions
PATCH  /api/v1/files/{file_id}/share/{recipient_id}
GET    /api/v1/files/{file_id}/preview
GET    /api/v1/files/{file_id}/preview/{page}
DELETE /api/v1/files/{file_id}/share/{recipient_id}

POST   /api/v1/files/{file_id}/verify
GET    /api/v1/files/{file_id}/integrity

GET    /api/v1/audit
```

Use proper HTTP status codes, input validation, authentication dependencies, and safe error responses.

Expose API documentation through FastAPI Swagger at `/docs`.

---

# 14. TESTING REQUIREMENTS

Write automated tests throughout implementation.

At minimum:

### Environment and backend
- Backend starts successfully.
- Health endpoint works.
- Database configuration is validated.

### Database
- Connection test.
- Table creation/migrations.
- Metadata persistence.
- Relationships and constraints.

### Cryptography
- AES-GCM encryption/decryption round trip.
- AES-GCM tampering rejection.
- ML-KEM encapsulation/decapsulation round trip.
- ML-DSA signing/verification round trip.
- Invalid signature rejection.
- Key-envelope round trip.

### Pinata
- Encrypted chunk upload.
- CID persistence.
- Chunk retrieval.
- SHA-256 verification.
- Failure handling.

Use mocks for isolated tests, but label them as mocked tests. Do not present mocks as real Pinata or Neon integration tests.

### Blockchain
- Contract compilation.
- Local deployment.
- Commitment registration.
- Commitment verification.
- Unauthorized operation rejection.

### End-to-end
- Upload a dummy file.
- Encrypt it.
- Upload encrypted chunks.
- Store metadata.
- Register commitment.
- Download and verify.
- Decrypt and compare with the original file.
- Tamper with data and verify rejection.

Never invent successful test results. Report actual test outcomes.

---

# 15. SECURITY AND QUALITY RULES

- Never hardcode credentials.
- Never commit `.env`.
- Never log plaintext files, passwords, DEKs, private keys, or shared secrets.
- Never upload plaintext files to IPFS.
- Never return files before all integrity and authentication checks pass.
- Never claim a feature works unless it has been implemented and tested.
- Use secure random number generation.
- Use maintained libraries.
- Validate uploads and enforce size limits.
- Use safe filenames and prevent path traversal.
- Add appropriate request timeouts.
- Avoid unrestricted CORS.
- Use database transactions where needed.
- Handle external service failures.
- Keep blockchain private keys in local environment configuration for development only.
- Do not expose secrets through API responses or logs.
- Clearly document the trusted-backend security boundary.

---

# 16. DOCUMENTATION

Create concise but useful documentation:

1. README.md — project overview and complete setup.
2. ARCHITECTURE.md — system architecture and components.
3. DATABASE_SCHEMA.md — tables and relationships.
4. CRYPTOGRAPHY_DESIGN.md — AES-GCM, ML-KEM, ML-DSA and key envelopes.
5. BLOCKCHAIN_DESIGN.md — contract functions and integrity workflow.
6. API_DOCUMENTATION.md — endpoints and examples.
7. SECURITY.md — security decisions and limitations.
8. TESTING.md — test commands and actual test results.
9. IMPLEMENTATION_PROGRESS.md — completed, pending, blocked features.

Include PowerShell commands for installing, configuring, running, and testing the application.

---

# 17. FIVE-HOUR EXECUTION PRIORITY

Work in this order. Adjust time allocation based on actual blockers.

| Phase | Target time |
|---|---:|
| Fresh PC inspection and project setup | 20 min |
| Backend foundation and Neon schema | 35 min |
| Pinata integration | 35 min |
| AES-GCM and chunking | 35 min |
| ML-KEM and ML-DSA integration | 60 min |
| Manifest and integrity management | 25 min |
| Solidity, Hardhat and web3.py | 45 min |
| API integration and testing | 35 min |
| Documentation and final verification | 10 min |
| **Total** | **300 min** |

Do not spend excessive time explaining plans. Inspect, implement, test, and document.

If a dependency or external credential blocks a phase, continue with independent tasks rather than wasting the remaining time.

Prioritize a working, honest prototype over superficial completion of every feature.

---

# 18. FINAL COMPLETION REPORT

At the end, provide a concise report containing:

1. New project folder location.
2. Installed software and versions.
3. Created project structure.
4. Implemented backend modules.
5. Neon integration status.
6. Pinata integration status.
7. AES-GCM implementation and test status.
8. ML-KEM implementation and test status.
9. ML-DSA implementation and test status.
10. Smart contract and Hardhat status.
11. web3.py integration status.
12. Automated test results.
13. Features that are incomplete or blocked.
14. Credentials or manual steps still required.
15. Exact PowerShell commands to start the backend and blockchain.
16. Any security limitations that must be acknowledged.

Clearly distinguish:

- Implemented and tested
- Implemented but not integration-tested
- Mocked for testing
- Blocked by missing credentials or compatibility
- Not implemented

Do not claim completion just to satisfy the time budget.

---

# FINAL INSTRUCTION

Start by inspecting the fresh PC and setting up the project from zero.

Do not assume the previous PC's setup or files exist.

Use the current frontend integration and test instructions in README.md for this phase.

Do not change the approved technology architecture.

Do not substitute fake cryptography, fake storage, fake database operations, or fake blockchain functionality.

Use the available time and credits efficiently. Implement the most important working components first, run tests, fix errors, and leave the project in a clean, reproducible state.

The currently opened workspace is already the root directory of BE_final_year_Project. Do not create another nested project folder.

Save the complete specification as PROJECT_SPEC.md and create AGENTS.md and IMPLEMENTATION_PLAN.md.

I have a limited Codex usage allowance. Optimize implementation for minimum token and credit consumption without compromising functionality or security.

- Prioritize implementation over explanations.
- Avoid unnecessary tool calls and repeated file inspection.
- Avoid overengineering and unnecessary abstractions.
- Run only essential, targeted tests after implementing major components.
- Do not repeatedly execute the entire test suite after minor changes.
- Never skip critical cryptographic, authentication or integrity tests.
- Perform comprehensive end-to-end testing at the final integration stage.
- Keep documentation concise.
- Maintain Git checkpoints after major milestones.
- Update docs/IMPLEMENTATION_PROGRESS.md with completed tasks, pending tasks, blockers, test results and the exact next step.
- Keep the project in a resumable state because I may continue implementation through regular ChatGPT or a new Codex session if my usage limit is reached.
- Proceed without unnecessary confirmation requests.
- Do not compromise security or fabricate successful results to save credits.

Begin implementation immediately.
