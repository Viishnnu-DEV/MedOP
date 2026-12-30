# CLAUDE.md — MediChain OP

> Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System.
> This file is the single source of truth for building the project. Read it fully before writing code. Follow it exactly; if something is ambiguous, choose the simplest option consistent with this file and record the decision in `docs/DECISIONS.md`.

---

## 1. What We Are Building

A web app for hospital outpatient department (OPD) queues.

- **Patients** get a digital token (e.g. `GM-014`) with a QR code and watch the queue live.
- **Receptionists** issue tokens and handle corrections/cancellations.
- **Doctors** call the next patient and mark consultations started/completed.
- **Admins** manage hospitals, departments, staff, and view the audit log and blockchain anchors.
- **Auditors** verify that audit events match on-chain commitments.

**Hybrid architecture:** PostgreSQL is the operational source of truth. A tiny Solidity contract stores **only Merkle roots** of batched, non-identifying event hashes. The chain never sees names, phones, emails, diagnoses, or medical data.

**Blockchain does not make the queue faster.** It provides tamper-evident auditability. Do not claim otherwise anywhere in the UI or docs.

### Non-goals (do NOT build)
Diagnosis/treatment suggestions, EHR replacement, medical data on-chain, exact-time consultation guarantees, triage/emergency decisions, tradable/transferable tokens, crypto payments, NFTs, AI features, cross-hospital identity, claims of legal compliance.

---

## 2. Tech Stack (fixed — do not substitute)

| Layer | Choice |
|---|---|
| Monorepo | npm workspaces |
| Frontend | React 18 + Vite + TypeScript + Tailwind CSS + React Router + TanStack Query |
| Backend | Node.js 20 + Express + TypeScript |
| Validation | Zod (every request body/query/params) |
| Database | PostgreSQL 16 (Docker Compose) |
| ORM/migrations | Prisma (raw SQL via `$transaction` / `$queryRaw` where locking is needed) |
| Auth | Email/phone + password, **argon2** hashing, JWT access token in **httpOnly, Secure, SameSite=Lax cookie**; short expiry + refresh. Abstract behind an `AuthService` so Supabase Auth can replace it later |
| Realtime | Socket.IO (rooms per department+date); fall back to polling every 10s |
| Contracts | Solidity ^0.8.20 + Hardhat + TypeScript |
| Chain client | ethers.js v6 (backend only) |
| QR | `qrcode` (generate), `html5-qrcode` (scan in staff UI) |
| Tests | Vitest (api/web), Hardhat + Chai (contracts), Supertest (API), Playwright (one e2e smoke test) |
| Lint/format | ESLint + Prettier, `strict` TypeScript everywhere |
| Logging | pino (never log PII, passwords, tokens, or private keys) |
| Rate limiting | express-rate-limit; helmet; CORS allow-list |

Targets: local Hardhat node for dev/tests; Polygon Amoy (or any currently supported EVM testnet) optional via env. Check testnet status before deploying; testnet tokens have no monetary value.

---

## 3. Repository Layout

```
medichain-op/
├── CLAUDE.md
├── README.md
├── docker-compose.yml            # postgres (+ optional adminer)
├── package.json                  # workspaces
├── .env.example                  # root-level docs of all vars
├── docs/
│   ├── DECISIONS.md
│   ├── ARCHITECTURE.md
│   ├── PRIVACY.md                # what is on-chain vs off-chain
│   └── DEMO.md                   # demo script (Section 15)
├── apps/
│   ├── api/
│   │   ├── prisma/{schema.prisma,seed.ts,migrations/}
│   │   ├── src/
│   │   │   ├── index.ts, app.ts, config.ts
│   │   │   ├── middleware/       # auth, rbac, validate, rateLimit, error
│   │   │   ├── modules/
│   │   │   │   ├── auth/ hospitals/ departments/ tokens/ queue/
│   │   │   │   ├── audit/ anchoring/ admin/ verify/
│   │   │   ├── lib/              # canonical.ts, merkle.ts, qr.ts, stateMachine.ts, wait.ts
│   │   │   ├── blockchain/       # chainClient.ts, anchorWorker.ts
│   │   │   └── realtime/         # socket.ts
│   │   └── test/
│   └── web/
│       ├── src/
│       │   ├── pages/{patient,reception,doctor,admin,auditor,public}/
│       │   ├── components/ hooks/ api/ lib/ routes/
│       └── e2e/
└── packages/
    └── contracts/
        ├── contracts/OPQueueAudit.sol
        ├── test/OPQueueAudit.test.ts
        ├── scripts/deploy.ts
        └── hardhat.config.ts
```

Shared types (status enums, event types, role enums) live in `packages/shared` (add it) and are imported by api and web so they cannot drift.

---

## 4. Roles and Permissions (enforced in the backend)

Roles: `PATIENT`, `RECEPTIONIST`, `DOCTOR`, `QUEUE_MANAGER`, `ADMIN`, `AUDITOR`.

| Capability | PATIENT | RECEPTIONIST | DOCTOR | QUEUE_MANAGER | ADMIN | AUDITOR |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Register / sign in | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Request token for self | ✔ | | | | | |
| Issue token for a patient | | ✔ | | | | |
| View own tokens/queue position | ✔ | | | | | |
| View department queue | | ✔ | ✔ (assigned) | ✔ | ✔ | |
| Call next / start / complete | | | ✔ (assigned dept) | ✔ | | |
| Cancel own WAITING token | ✔ | | | | | |
| Cancel / no-show / correction (with reason) | | ✔ | ✔ | ✔ | | |
| Configure departments, hours, rules | | | | ✔ | ✔ | |
| Manage staff & roles | | | | | ✔ | |
| View audit log (PII-minimized) | | | | | ✔ | ✔ |
| Verify blockchain commitments | | | | | ✔ | ✔ |
| Verify QR token | | ✔ | ✔ | ✔ | ✔ | |

Rules:
- Authorization is **server-side only**. Hiding UI buttons is never sufficient.
- Every token/queue route checks **role + ownership/assignment** (a patient may only see their own tokens; a doctor only their assigned departments; staff only their hospital).
- Return 404 (not 403) when a patient requests another patient's token, to avoid existence leaks.
- Auditors see event type, status transition, timestamps, hashes, and anchors — **never** patient name/phone/email.
- Staff accounts are created by ADMIN only. Public registration creates `PATIENT` only.

---

## 5. Data Model (Prisma → PostgreSQL)

Use UUID primary keys, `timestamptz`, and enums for status/role.

**users**: id, role, display_name, phone? (unique), email? (unique), password_hash, hospital_id? (staff), is_active, created_at. At least one of phone/email required.
**hospitals**: id, name, address, is_active.
**departments**: id, hospital_id, name, code (e.g. `GM`, `CARD`), service_hours JSONB, avg_consult_minutes (default 10), max_tokens_per_day?, token_issuance_open (bool), is_active.
**doctor_assignments**: user_id, department_id (many-to-many).
**department_counters**: (department_id, service_date) PK, last_number int. Used for atomic numbering.
**op_tokens**: id (UUID), token_number (`CODE-###`, zero-padded), sequence int, patient_id, hospital_id, department_id, service_date, status, qr_reference_hash, qr_expires_at, public_ref (random UUID used in audit events — **not** the DB id), created_at, updated_at.
  - `UNIQUE (hospital_id, department_id, service_date, token_number)`
  - `UNIQUE (department_id, service_date, sequence)`
  - **Partial unique index:** one *active* (WAITING/CALLED/IN_CONSULTATION) token per patient per department per service date.
**queue_events**: id, token_id, actor_id?, event_type, old_status?, new_status, reason?, created_at, event_hash, anchoring_status (`PENDING|ANCHORED|FAILED`), batch_id?, leaf_index?, merkle_proof JSONB?
**blockchain_anchors**: id, batch_id (bytes32 hex, unique), batch_root, event_count, transaction_hash?, network, contract_address, submitted_at?, confirmed_at?, status (`PENDING|SUBMITTED|CONFIRMED|FAILED`), attempts int, last_error?
**admin_audit_log**: id, actor_id, action, target_type, target_id, details JSONB (no PII), created_at — for privileged actions (staff creation, config changes).

Queue events are **append-only**: no UPDATE/DELETE from application code; add a DB trigger that raises on UPDATE/DELETE of the immutable columns (anchoring bookkeeping columns — `anchoring_status`, `batch_id`, `leaf_index`, `merkle_proof` — are the only mutable ones).

---

## 6. Token Status State Machine

Statuses: `WAITING`, `CALLED`, `IN_CONSULTATION`, `COMPLETED`, `CANCELLED`, `NO_SHOW`.

Allowed transitions (implement in `lib/stateMachine.ts` as a pure, unit-tested function; reject everything else with 409):

```
WAITING         -> CALLED              (doctor / queue manager)
CALLED          -> IN_CONSULTATION     (doctor / queue manager)
IN_CONSULTATION -> COMPLETED           (doctor / queue manager)
WAITING         -> CANCELLED           (patient self, receptionist, queue manager)
CALLED          -> NO_SHOW             (doctor / receptionist / queue manager)
NO_SHOW         -> WAITING             (only if department policy allows; reason required; audited)
CALLED          -> WAITING             (audited correction; reason required)
```

- The client sends a **requested transition** (`action` or target status); the server validates actor role, ownership, current status (use `SELECT ... FOR UPDATE`), and transition legality.
- Every successful transition inside one DB transaction: update token → insert `queue_event` (with computed `event_hash`) → commit → emit realtime update.
- Corrections/cancellations/no-shows/reversions **require a `reason`** (min 3 chars, max 500).
- Final states (`COMPLETED`, `CANCELLED`) have no outgoing transitions. Corrections of history are **new events**, never edits.

---

## 7. Token Issuance (concurrency-safe)

1. Validate: hospital & department active, `token_issuance_open`, within service hours (if configured), service date is today (or future only if enabled), daily cap not exceeded, patient has no active token in that department/date.
2. In **one transaction**: upsert `department_counters` row and `UPDATE ... SET last_number = last_number + 1 RETURNING last_number` (row lock) → build `token_number = CODE-` + zero-padded 3 digits → insert token → insert `ISSUED` queue_event.
3. Generate QR reference: `crypto.randomBytes(32)` base64url. Store only **SHA-256 hash** of it plus `qr_expires_at` (end of service date, or configurable). Return the raw reference once in the response.
4. Unique constraints are the last line of defence; on unique violation retry once, then 409.
5. Must pass a concurrency test: 50 parallel issue requests → 50 distinct sequential numbers, zero duplicates.

Display text on confirmation page: *"This token is subject to hospital rules and does not guarantee a consultation at an exact time."*

---

## 8. QR Verification

- QR payload = URL like `https://<host>/v/<opaque_reference>`. **No** names, phones, diagnoses, or sequential IDs.
- `POST /api/tokens/verify` (staff roles, rate-limited): hash the presented reference, look up, check not expired, status valid for the operation, hospital matches staff's hospital. Return token number, department, date, status and a **first-name-initial + masked contact** only if needed for identity check.
- UI copy must state: *"A QR code identifies a token, not a person. Verify identity per hospital procedure."*
- Support revocation (regenerate QR → old hash invalidated). Log every verification attempt (success/failure) in the app log without PII.

---

## 9. Queue Logic and Wait Estimates

- Order: FIFO by `sequence` within (department, service_date) over `WAITING` tokens. Priority rules are a **configurable hook** (`queuePolicy.ts`) that defaults to FIFO; do NOT implement any medical urgency logic.
- "Ahead of me" = count of `WAITING`/`CALLED`/`IN_CONSULTATION` tokens with lower sequence.
- Wait estimate (`lib/wait.ts`): `ahead × avg_consult_minutes`, where average comes from the last N (default 20) completed consultations today (`started→completed` durations) falling back to department default. Return a **range** (e.g. 0.7×–1.4× of estimate, rounded to 5 min), `null` if ahead = 0, and a `confidence: "low"|"medium"` flag (low when <5 samples).
- UI label: *"Approximate — actual time may vary."* Never present as guaranteed.
- Public/waiting-room displays show **token numbers only** (no names, no patient department history).

---

## 10. Audit Events, Hashing, Merkle Batching

### 10.1 Event types
`TOKEN_ISSUED`, `TOKEN_CALLED`, `CONSULTATION_STARTED`, `CONSULTATION_COMPLETED`, `TOKEN_CANCELLED`, `TOKEN_NO_SHOW`, `TOKEN_REQUEUED`, `CORRECTION_RECORDED`.

### 10.2 Canonical event (hash input) — non-identifying only
```json
{
  "v": 1,
  "eventId": "<uuid>",
  "eventType": "TOKEN_CALLED",
  "tokenRef": "<op_tokens.public_ref random uuid>",
  "deptRef": "<department random public ref>",
  "oldStatus": "WAITING",
  "newStatus": "CALLED",
  "occurredAt": "2026-12-08T10:00:00.000Z"
}
```
- **Never** include patient id, name, phone, email, reason text, token_number, or actor identity in the hashed payload.
- `lib/canonical.ts`: fixed field order (explicit key list, not object iteration), UTC ISO-8601 with milliseconds and `Z`, no whitespace, UTF-8. Hash = `keccak256(utf8(canonicalString))`. Export a golden-vector test (known input → known hash) so any change breaks CI.

### 10.3 Batching (`anchoring` module)
1. Worker runs every `ANCHOR_INTERVAL_SECONDS` (default 60) or when `ANCHOR_BATCH_SIZE` (default 50) pending events accumulate.
2. Select `PENDING` events ordered by `created_at, id`, `FOR UPDATE SKIP LOCKED`.
3. Build Merkle tree in `lib/merkle.ts`: leaves = event hashes; **sorted-pair keccak256** hashing; odd node promoted/duplicated (document which, and test it); deterministic ordering. Store per-event `leaf_index` and `merkle_proof` (array of sibling hashes).
4. Create `blockchain_anchors` row (`PENDING`), `batch_id = keccak256(randomBytes(32))`.
5. Call `anchorBatch(batchId, root)` via ethers with the backend signer; set `SUBMITTED` with tx hash; wait for `CONFIRMATIONS` (default 1 local / 2 testnet) → `CONFIRMED`, mark events `ANCHORED`.
6. **Failure ≠ outage.** If the chain is down, queue operations continue untouched; anchor stays `PENDING`/`FAILED` with `attempts++` and exponential backoff (cap 5 min), retried idempotently (never double-anchor: check `getAnchor(batchId)` before resubmitting).
7. Events are marked `ANCHORED` only after confirmation.

### 10.4 Verification (`GET /api/audit/:eventId/verify`, AUDITOR/ADMIN)
1. Load event + anchor. 2. **Recompute** the hash from stored fields. 3. Compare with stored `event_hash`. 4. Verify Merkle proof → recomputed root. 5. Read `getAnchor(batchId)` from the contract. 6. Compare roots.
Return a structured result:
```json
{ "eventId": "...", "hashMatches": true, "proofValid": true, "onChainRootMatches": true,
  "batchId": "0x..", "txHash": "0x..", "network": "hardhat", "anchoredAt": "...",
  "verdict": "VERIFIED" | "MISMATCH" | "PENDING_ANCHOR" | "CHAIN_UNAVAILABLE" }
```
A `MISMATCH` is displayed as **"Flagged for investigation"** — never as proof of fraud. Also add `POST /api/audit/verify-batch/:batchId` that re-verifies every event in a batch.

---

## 11. Smart Contract — `OPQueueAudit.sol`

Keep it deliberately small. Start from this and improve (do not add features beyond these):

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract OPQueueAudit {
    address public owner;

    struct Anchor { bytes32 root; uint256 timestamp; address submittedBy; }
    mapping(bytes32 => Anchor) private anchors;

    event BatchAnchored(bytes32 indexed batchId, bytes32 root, address indexed submittedBy, uint256 timestamp);

    modifier onlyOwner() { require(msg.sender == owner, "Not authorized"); _; }
    constructor() { owner = msg.sender; }

    function anchorBatch(bytes32 batchId, bytes32 root) external onlyOwner {
        require(batchId != bytes32(0), "Invalid batch ID");
        require(root != bytes32(0), "Invalid root");
        require(anchors[batchId].timestamp == 0, "Already anchored");
        anchors[batchId] = Anchor(root, block.timestamp, msg.sender);
        emit BatchAnchored(batchId, root, msg.sender, block.timestamp);
    }

    function getAnchor(bytes32 batchId) external view returns (bytes32 root, uint256 timestamp, address submittedBy) {
        Anchor memory a = anchors[batchId];
        return (a.root, a.timestamp, a.submittedBy);
    }
}
```
It must **not**: store patient/medical data, hold funds, decide priority, allow queue position to be bought/traded. No `payable` functions, no token standards.

Optional (only after MVP passes): two-step ownership transfer (`transferOwnership`/`acceptOwnership`) and OpenZeppelin `AccessControl` for an `ANCHORER_ROLE`. Document that production ownership should be a multisig and the contract needs an independent audit.

### Contract tests (Hardhat/Chai) — all required
- Owner anchors a batch → stored values + `BatchAnchored` event correct.
- Duplicate `batchId` reverts `"Already anchored"`.
- Non-owner reverts `"Not authorized"`.
- Zero `batchId` / zero `root` revert.
- `getAnchor` for unknown id returns zeros.

### Backend chain config (env)
`CHAIN_RPC_URL`, `CHAIN_ID`, `CHAIN_NETWORK_NAME`, `AUDIT_CONTRACT_ADDRESS`, `ANCHOR_SIGNER_PRIVATE_KEY`. The signer key lives **only** in backend env/secret storage — never in the frontend, repo, logs, or API responses. For local dev, use Hardhat's default account #0 and make `scripts/deploy.ts` write the address into `apps/api/.env`-compatible output.

---

## 12. REST API

All under `/api`, JSON, Zod-validated, consistent error shape `{ "error": { "code": "STRING", "message": "human text" } }`. Never leak stack traces or SQL errors.

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | `/auth/register` | Patient registration | Public, rate-limited |
| POST | `/auth/login` | Sign in | Public, rate-limited |
| POST | `/auth/logout` | Clear session | Authenticated |
| GET | `/auth/me` | Current user | Authenticated |
| GET | `/hospitals` | List active hospitals | Public |
| GET | `/hospitals/:id/departments` | List departments + issuance status | Public |
| POST | `/tokens` | Request token (patient: self; receptionist: `patientId` or inline walk-in registration) | PATIENT / RECEPTIONIST |
| GET | `/tokens/:id` | Token details (+ position, wait range) | Owner or authorized staff |
| GET | `/me/tokens` | My active & past tokens | PATIENT |
| POST | `/tokens/:id/qr/regenerate` | Rotate QR reference | Owner / RECEPTIONIST |
| POST | `/tokens/verify` | Verify QR reference | Staff |
| PATCH | `/tokens/:id/status` | Apply allowed transition `{action, reason?}` | Authorized staff / patient (cancel own) |
| GET | `/departments/:id/queue` | Department queue for date | Authorized staff |
| POST | `/departments/:id/call-next` | Call next eligible token (atomic) | DOCTOR / QUEUE_MANAGER |
| GET | `/departments/:id/report` | Daily queue report | Staff / ADMIN |
| GET | `/audit/events` | Paginated audit list (PII-minimized) | ADMIN / AUDITOR |
| GET | `/audit/:eventId` | Permitted event details | ADMIN / AUDITOR |
| GET | `/audit/:eventId/verify` | Verify event vs chain | ADMIN / AUDITOR |
| POST | `/audit/verify-batch/:batchId` | Verify a whole batch | ADMIN / AUDITOR |
| GET | `/anchors` | Anchor status list | ADMIN / AUDITOR |
| POST | `/anchors/run` | Trigger anchoring now (demo) | ADMIN |
| CRUD | `/admin/hospitals`, `/admin/departments`, `/admin/staff` | Management | ADMIN (departments config also QUEUE_MANAGER) |
| GET | `/health` | Liveness + DB + chain status | Public (no secrets) |

Call-next must be atomic (`FOR UPDATE SKIP LOCKED` on the lowest-sequence WAITING token) so two doctors cannot call the same token.

Realtime (Socket.IO): server emits `queue:update` `{departmentId, serviceDate}` and `token:update` `{tokenId}` — payloads carry **no PII**; clients refetch via REST. Sockets must authenticate (cookie/JWT) and only join rooms they are authorized for; patients may join only a room for their own token.

---

## 13. Frontend Pages

**Public/Patient:** Landing · Register / Sign in · Hospital selection · Department selection (shows open/closed + disclaimer) · Token confirmation · **Digital token card with QR** · **Live queue tracker** (status badge, ahead count, wait *range*, last updated) · Token history · Profile & help.
**Receptionist:** Staff login · Department queue dashboard · Patient lookup/walk-in registration · Issue token · QR scan/verify · Correction & cancellation (reason required) · Daily report.
**Doctor:** Assigned-department queue · **Call next** · Start consultation · Complete · Permitted history.
**Admin:** Hospitals/departments CRUD · Staff & roles · Queue configuration · Audit log · **Blockchain anchor status** · Analytics (tokens/day, avg consult time, no-show rate).
**Auditor:** Audit events list · **Verification screen** (green VERIFIED / amber PENDING / red "Flagged for investigation", with hash, proof, tx hash, block explorer link or local output) · Batch verify.

UX requirements: mobile-first and responsive; WCAG 2.1 AA basics (semantic HTML, labels, focus states, contrast ≥ 4.5:1, keyboard navigable, `aria-live` for queue changes); large readable token number; loading/empty/error states everywhere; no PII on any shared/public display; clear copy that estimates are approximate and a QR is not identity proof. Route guards in the UI are UX only — the API is the real gate.

---

## 14. Security & Privacy Requirements (non-negotiable)

- **Nothing identifying or medical on-chain or in QR codes.** Add an automated test that scans the canonical event schema and QR payload for forbidden fields.
- HTTPS-only assumption; `helmet`, strict CORS allow-list, cookies `httpOnly; Secure; SameSite=Lax` (Secure relaxed only in dev).
- argon2id password hashing; login lockout/backoff; generic auth errors (no user enumeration).
- Rate limits: login, register, token issuance, QR verification.
- Zod validation + parameterized queries only; output encoding; no `dangerouslySetInnerHTML`.
- CSRF protection for cookie auth (double-submit token or SameSite + custom header check).
- Least-privilege DB role for the app; secrets only from env; `.env` git-ignored; `.env.example` has placeholders only.
- No PII in logs, error messages, or realtime payloads.
- Admin/privileged actions written to `admin_audit_log`.
- Use **synthetic data only**. README must state this is a proof of concept, not legal advice or a compliance certification; real deployment (e.g. under India's DPDP Act 2023 and hospital data-governance rules) needs legal, privacy, and security review plus a contract audit.
- Define retention/deletion note in `docs/PRIVACY.md` (off-chain PII deletable; on-chain data contains only random identifiers/hashes).

---

## 15. Seed Data and Demo Scenario

`prisma/seed.ts` (idempotent) creates synthetic data only:

- Hospital: **DemoCare Hospital**. Departments: General Medicine (`GM`), Cardiology (`CARD`), Pediatrics (`PED`), Orthopedics (`ORTH`).
- Users (password `Demo@12345`, dev only): `patient.a@demo.test`, `patient.b@demo.test`, `reception@demo.test`, `doctor.gm@demo.test`, `manager@demo.test`, `admin@demo.test`, `auditor@demo.test`.
- Pre-seed `GM` counter so the demo patient's token is **`GM-014`**.

Demo script (`docs/DEMO.md`): patient requests `GM-014` → show QR + live tracker → receptionist sees queue → doctor calls next → `IN_CONSULTATION` → `COMPLETED` → show audit events → admin runs anchor → auditor verifies event/Merkle proof against chain → show that on-chain data contains only a root and random IDs, no patient data.

Add `npm run demo:reset` to reseed and redeploy locally.

---

## 16. Testing Requirements

Must exist and pass in CI (`npm test`):

| Test | Expected |
|---|---|
| Patient requests token | One valid token created |
| 50 concurrent issue requests | Unique sequential numbers, no duplicates |
| Patient views another's token | 404/denied |
| Patient calls staff-only status update | 403 |
| Staff calls WAITING token | → CALLED + event logged |
| Invalid transition | 409 rejected |
| Two doctors call-next simultaneously | Different tokens, never the same |
| Expired / revoked QR | Verification rejected |
| Canonicalization golden vector | Hash stable |
| Merkle build + proof verify (incl. odd leaf counts, 1 leaf) | Correct |
| Tamper with stored event, then verify | `MISMATCH` |
| Chain unavailable | Queue works; anchor stays pending, retried, no double-anchor |
| Same `batchId` twice (contract) | Reverts |
| Non-owner anchors (contract) | Reverts |
| Forbidden-field scan on event schema/QR | Passes (no PII) |
| Rate limiting on login | 429 after threshold |
| One Playwright smoke flow | patient → token → staff call → complete → audit verify |

Aim for ≥ 80% coverage on `modules/tokens`, `lib/*`, and the contract (100% of its branches).

---

## 17. Commands (create these npm scripts)

```
npm run dev            # db + hardhat node + deploy + api + web (concurrently)
npm run db:up          # docker compose up -d postgres
npm run db:migrate     # prisma migrate dev
npm run db:seed        # seed synthetic data
npm run chain:node     # hardhat node
npm run chain:deploy   # deploy OPQueueAudit locally, print address
npm run test           # all workspaces
npm run lint && npm run typecheck
npm run demo:reset
```

---

## 18. Environment Variables (`.env.example`, placeholders only)

```
DATABASE_URL=postgresql://medichain:medichain@localhost:5432/medichain
JWT_SECRET=change-me
JWT_REFRESH_SECRET=change-me-too
COOKIE_DOMAIN=localhost
CORS_ORIGIN=http://localhost:5173
QR_BASE_URL=http://localhost:5173
CHAIN_RPC_URL=http://127.0.0.1:8545
CHAIN_ID=31337
CHAIN_NETWORK_NAME=hardhat-local
AUDIT_CONTRACT_ADDRESS=
ANCHOR_SIGNER_PRIVATE_KEY=
ANCHOR_INTERVAL_SECONDS=60
ANCHOR_BATCH_SIZE=50
ANCHOR_CONFIRMATIONS=1
VITE_API_URL=http://localhost:4000
```

---

## 19. Build Order (work in this order; commit after each phase; do not skip ahead)

1. **Scaffold** monorepo, Docker Postgres, TypeScript/ESLint/Prettier, shared package, CI script.
2. **Database** Prisma schema, migrations, constraints, append-only trigger, seed.
3. **Auth + RBAC** middleware, register/login, role guards, tests.
4. **Hospitals/departments** read APIs + admin CRUD.
5. **Token issuance** (atomic numbering), QR generation/verification, tests incl. concurrency.
6. **State machine + queue APIs**, call-next, audit events with hashes, realtime.
7. **Frontend** patient flow → reception → doctor → admin (mock nothing; talk to the real API).
8. **Smart contract** + tests + deploy script.
9. **Anchoring worker**, Merkle, verification endpoints, failure/retry tests.
10. **Auditor UI**, admin anchor status, analytics.
11. **Hardening** security review pass, accessibility pass, docs (`README`, `ARCHITECTURE`, `PRIVACY`, `DEMO`).
12. **E2E** smoke test and `demo:reset` verification.

After each phase: run lint, typecheck, and tests; fix failures before continuing. Keep commits small with clear messages.

---

## 20. Definition of Done (MVP)

- [ ] Patient signs in, selects a department, gets a unique token with QR.
- [ ] Live queue shows status, ahead count, approximate wait range.
- [ ] Receptionist and doctor dashboards work with enforced state machine.
- [ ] Every transition writes an append-only, hashed audit event.
- [ ] Events are batched into Merkle roots and anchored on a local chain (testnet optional via env).
- [ ] Verification screen correctly shows VERIFIED / PENDING / flagged MISMATCH.
- [ ] Queue keeps working when the chain is down.
- [ ] No patient-identifying data on-chain or in QR codes (tested).
- [ ] All tests in Section 16 pass; `npm run dev` brings up the whole demo from a clean clone; `docs/DEMO.md` walks through it.

---

## 21. Rules for Claude Code

- Do not add features outside this file. No AI diagnosis, payments, NFTs, token trading, or cross-hospital identity.
- Never put secrets in code or commits. Never log PII.
- Prefer small, pure, tested functions for the state machine, canonicalization, Merkle tree, and wait estimate.
- If a requirement conflicts with another, privacy and security win, then correctness, then convenience.
- When blocked, pick the simplest compliant option, note it in `docs/DECISIONS.md`, and continue.
- Verify claims by running the code and tests before saying something works.
- Position the project as: **"MediChain OP — A Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System."** Be honest in all UI copy and docs: blockchain adds auditability, not speed; estimates are approximate; this is a prototype.

## 22. v2 Scope

Extend the working MVP, do not rebuild it. This section authorizes the following additions to the original scope. All existing privacy, security, RBAC, append-only history, synthetic-only, FIFO and non-goal constraints still apply. No identifying or medical data on-chain, in QR codes, realtime messages or logs. No AI diagnosis, payments, NFTs, trading, medical triage, urgency ordering or cross-hospital identity. Blockchain adds auditability, not speed.

### Delivery sequence

1. Stabilize: review and commit outstanding redesign, registration fixes, tests and handover; exclude secrets, local environment files and real data. Preserve Docker Compose and PostgreSQL local development. Keep database URLs environment-configurable for future hosted PostgreSQL.
2. Phase 1 backend and tests, then Phase 1 frontend. Add tests for every feature. Extend the seed with synthetic patients, completed visits and sample feedback.
3. Phase 2 design system, then screen-by-screen redesign, then polish, documentation and measurements.
4. Run `npm run ci` and commit after each step. Use strict TypeScript, Zod for inputs, parameterized queries, existing RBAC middleware and rate limits on public endpoints. Record decisions in `docs/DECISIONS.md`. Update README, architecture, privacy, demo and status handover. Demonstrate notifications, running late, display, receipts, analytics and Merkle verification.

### Phase 1 features

- Patient notifications: in-app feed and opt-in browser Notification API for next, called, delay and cancellation. A `NotificationProvider` interface with a mock/console adapter permits later SMS/email. No PII in messages.
- One-time, policy-limited running-late request near the front or when called, with staff approval/rejection, visible hold duration and an audited event for each action. No automatic reorder or change to the state machine.
- Minimal strictly owned dependent profiles and token requests. Completed visits support public opaque audit receipts containing only token reference, event types, timestamps, hashes, proof status and verdict. Accept a 1–5 feedback rating and optional short sanitized queue-only comment, rejecting medical and long free text. Admin sees aggregates.
- Remember English, Tamil or Hindi via JSON localization. Installable PWA with icons, manifest and an offline last-token card including QR.
- Public full-screen `/display/:departmentId`: now serving and next five numbers, optional toggleable SpeechSynthesis, realtime and polling fallback. No names. Printable self-check-in QR opens the department request screen using an opaque identifier.
- Reception: arrival flag and event, operational-only notes and quick search. Doctors: department pause/resume, optional delay announcements to patients/display, N/S/C keyboard actions and arrival sound cue. Managers/admins: department broadcasts, holidays/closed days, CSV daily reports, configurable staff-only assistance flag that never affects order.
- Admin analytics: hourly load heatmap, average wait by hour, estimated vs actual wait, no-show trend, feedback score and busiest day using charts. Optional TOTP for admins and auditors.
- Auditors: animated Merkle path from event hash through each sibling to root, compared with on-chain root side by side. Clearly indicate verified, pending, flagged for investigation or chain unavailable. Network, chain ID, address, last anchor and pending count widget; configured public explorer links; visible Hardhat restart warning. PII-free printable batch report with hashes, proofs and verdicts. Document environment-driven persistent testnet support; never claim an unperformed deployment.
- Extend forbidden-field tests to receipts, notifications, displays, realtime and new events. Route new event types through the existing canonical hashing, batching and verification pipeline with deliberate golden vectors.

### Phase 2 — Ticket × Ledger

- Calm premium dark-first design and polished light alternative; follow system preference until explicitly switched and remember the selection. Aurora mesh, glass surfaces, inner highlights, CSS tokens for navy, mint/teal success, violet/blue accents and coral alerts. Every status has an icon and text. Distinct display, body and mono typography with fallbacks.
- Perforated, notched ticket with shimmer, large number, department, hospital and QR; issuance flip/tear. Live queue road with glowing you and now-serving markers, progress pulses and a called ring. Linked audit trail lights for anchored/verified events. Accurate animated Merkle visualizer. Keep and refine the Three.js chain, reduced-motion handling and static fallback.
- Motion for transitions, reordering, counters, skeletons and toasts; no motion-only meaning. Inline SVG empty queue, no token, offline, error and success illustrations. Patient bottom navigation and generous touch targets. Collapsible staff sidebar, compact tables, sticky actions and Ctrl/Cmd+K palette. High-contrast TV display.
- Landing page with interactive ticket and chain, three steps, privacy explanation, interactive demo teaser and FAQs. Estimates are approximate; QR identifies a token, not a person.
- Build and use `apps/web/src/components/ui` tokens, Button, Card, Badge, Input, Modal, Toast, Tabs, Table, Skeleton, EmptyState, Stepper and StatusPill. Show all in a development-only `/design` gallery.
- WCAG 2.1 AA basics: 4.5:1 contrast, visible focus, keyboard access, live updates, accessible labels, landmarks and status text. Test 320/390/768/1280/1440px without overflow. Lazy-load 3D and charts; optimize fonts and images. Aim for Lighthouse performance ≥90 and accessibility ≥95 on landing and token pages. Run Playwright screenshot and axe checks in both themes.
- Run the app, exercise features, capture light/dark screenshots, and report actual checks, counts, scores, deviations and remaining privacy/legal, security, contract audit, persistent-chain, signer custody and provider risks. No unverified claims.

## 24. Simple Mode

Simple Mode takes priority over older conflicting product and delivery instructions.
Extend the existing app with default mobile/kiosk guest check-in, combined consent,
immediate fixed-rule alerts, live doctor and nurse desks and salted form proofs
through existing Merkle batches. Keep advanced features available but off by
default. Preserve all safety, privacy, access, encryption and synthetic-only rules.

## 25. MediChain One

The approved two-user workflow supersedes conflicting feature and delivery rules.
Complete all steps without approval pauses. Expose only the four-language voice
and touch kiosk and the assigned doctor desk. Keep older screens in source.
Use opaque patient cards, consent, encrypted expiring drafts, immediate fixed
doctor alerts, manual audited movement, immutable doctor-verified versions and
salted Merkle seals. Bhashini is backend-only; fall back to browser speech and
touch. Never retain recordings. All privacy and safety rules remain in force.
