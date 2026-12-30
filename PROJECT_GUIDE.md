# MediChain OP — complete project guide

**A Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System.**

MediChain OP gives patients a digital place in a hospital outpatient queue. Reception staff issue and verify tickets, clinicians call patients, and auditors check the recorded history. PostgreSQL runs the queue. A blockchain commitment lets auditors check whether a recorded event matches an earlier batch. It does not make the queue faster.

This is a **synthetic-data proof of concept**. Use invented details only. Optional encrypted intake stores synthetic medical records. Five demo screening questions can alert assigned staff. Bundled synthetic documents use deterministic mock results. Other scans use local English OCR; extracted values stay unverified until a doctor confirms them. The rules are not clinically approved and do not determine queue order, diagnoses or treatment. Patients do not need a wallet.

**Simple Mode is the default.** Start at `/` or a department poster for guest access, `/kiosk` for a shared device or `/login` for staff. See [Simple Mode from check-in to verification](docs/DEMO.md#simple-mode). The account-based workspaces, optional tools and historical screenshots described below are available through **Advanced**.

## Contents

**Queue and consent release:** [Updated walkthrough](docs/DEMO.md) · [Original permission model](docs/PHASE1.md). Synthetic only. Existing token numbering, FIFO, public receipts and v1 verification continue independently of optional permissions.

1. [Install and start](#1-install-and-start)
2. [Complete a visit](#2-complete-a-visit)
3. [Use each workspace](#3-use-each-workspace)
4. [Screens and accessibility](#4-screens-and-accessibility)
5. [Application architecture](#5-application-architecture)
6. [Database and queue rules](#6-database-and-queue-rules)
7. [Audit and blockchain verification](#7-audit-and-blockchain-verification)
8. [HTTP and realtime interfaces](#8-http-and-realtime-interfaces)
9. [Configuration](#9-configuration)
10. [Security, privacy and retention](#10-security-privacy-and-retention)
11. [Tests and maintenance](#11-tests-and-maintenance)
12. [Troubleshooting and deployment](#12-troubleshooting-and-deployment)

## 1. Install and start

Use Node.js **20.19+ within 20.x** (the repository target), npm, Git, Docker with Compose, and a current browser. Start Docker Desktop or the Docker daemon. Open a terminal in the checked-out folder containing `package.json`, `docker-compose.yml` and `apps/`.

```sh
node --version
npm --version
docker compose version
npm ci
npm run dev
```

On first launch, `scripts/dev.mjs` generates a local, ignored `.env` if missing. It starts PostgreSQL, prepares Prisma and migrations, creates synthetic data and restricted runtime access, starts or connects to local Hardhat, prepares the contract, and launches the API and browser app. Keep this terminal open.

| Local address | Purpose |
|---|---|
| `http://localhost:5173` | Website; use this origin consistently for cookies |
| `http://localhost:4000/api/health` | API, database and chain status |
| `127.0.0.1:5432` | PostgreSQL 16 |
| `http://127.0.0.1:8545` | Local Hardhat JSON-RPC, not a web page |

An example healthy response is `{"live":true,"database":"up","chain":"up"}`. Database failure returns HTTP 503. Chain failure can still return 200; inspect both fields.

**Stop:** press Ctrl+C in the launcher terminal. `docker compose stop postgres` stops the database while keeping its volume. **Reset:** stop the app, then run the following **only if you intend to erase the local demo data**:

```sh
npm run demo:reset
npm run dev
```

Hardhat history is in memory. Database rows can outlive the local chain. Reseeding alone does not rewind the token counter or restore lost proofs.

## 2. Complete a visit

All accounts below are synthetic. The local seed password is `Demo@12345`. Use separate browser profiles or sign out when changing roles. Tabs in one profile generally share cookies.

| Account | Role | Try first |
|---|---|---|
| `patient.a@demo.test` | Patient | Request a General Medicine token |
| `patient.b@demo.test` | Patient | Try a dependent in Pediatrics |
| `reception@demo.test` | Receptionist | Search, verify QR and mark arrival |
| `doctor.gm@demo.test` | Doctor | Call the next General Medicine token |
| `nurse.gm@demo.test` | Nurse | View assigned active numbers, acknowledge alerts, record vitals and manually escalate with a reason |
| `manager@demo.test` | Queue manager | Configure a department and review reports |
| `admin@demo.test` | Administrator | Review analytics and run anchoring |
| `auditor@demo.test` | Auditor | Check event and batch proofs |

### From registration to a verified event

1. Visit the home page. **Demo token** cycles through sample states without creating a visit. Select **Sign in** for a seeded account. To try registration, select **Create patient account**, enter a synthetic display name, email and a password of at least ten characters. Registration creates a patient only.
2. As patient A, choose **My desk → DemoCare Hospital → General Medicine → Request token**. The fresh seeded counter starts at 13, so the first new ticket is **GM-014**. Other departments are Cardiology (`CARD`), Pediatrics (`PED`) and Orthopedics (`ORTH`).
3. Check the number, QR, status, people ahead and last update. Zero ahead means no wait range. Return to the desk and select **Open live queue** to resume an active visit. The history also links to individual passes.
4. As reception, choose General Medicine. Find the number, scan or paste the QR reference, verify the token and follow the separate identity procedure. Mark arrival. The arrival flag does not advance the queue.
5. As the assigned doctor, select **Call next → Start consultation → Complete consultation**. The owner's tracker should update. A second patient can demonstrate queue progress.
6. As the patient, submit a queue rating and open **Visit receipt**. A receipt may initially show pending verification.
7. As admin, locate the queue events and choose **Run anchoring now**. Wait for a confirmed batch. The automatic worker may already have picked up events.
8. As auditor, find `CONSULTATION_COMPLETED`, select **Verify event**, compare the calculated and on-chain roots, then **Verify batch**. Print the batch report if needed. Reopen the receipt for updated results.

## 3. Use each workspace

### Patient

- Select yourself or add an owned dependent using an invented nickname. Choose the hospital and an open department. A department poster preselects the destination; the patient still confirms the request.
- Use **Your tokens** to filter all, active or past visits. **Replace QR code** issues a new reference and invalidates the old one. A QR code identifies a token, not a person.
- Open notifications to see next-in-line, called, delay and cancellation messages. Browser alerts require permission and an open app. They are not SMS, email or guaranteed background delivery.
- **Running late** is a one-time request for one of the first two waiting positions or a called ticket. Staff may accept or reject. Approval protects the ticket for ten minutes without changing its sequence. An approved hold at the head can block the next call.
- Open **AYUSH & FHIR export** to enter optional AYUSH practices before consultation. The doctor can correct the record without replacing the original. Download the updated FHIR R4 bundle from the same link, including after completion. Linking the simulated ABHA identifier is optional and does not contact a registry.
- Cancel your own waiting ticket with a short operational reason. Ask reception about other corrections. After completion, submit a 1–5 rating and optional permitted queue comment. Keep medical details out of feedback and queue operations.

### Reception

Select a department, look up an existing patient or register a synthetic walk-in, issue the token and show the pass. Search the queue by number. Verify a QR with the camera or pasted reference. Record arrival and controlled operational notes. Handle holds, corrections, cancellations or no-shows when allowed. Open the waiting-room display or print a check-in poster. The poster is a department link, not a patient's pass.

### Doctor and queue manager

Doctors see assigned departments. Use **N**, **S** and **C** for next, start and complete when one eligible action is available outside form fields. Pause calls and publish a delay announcement when necessary; resume when available. A pause and a closure are different: a pause controls calls, while issuance settings control new requests.

Managers can operate the queue, configure department rules, closed weekdays and holidays, manage announcements and use daily reports. A staff-only assistance flag, when enabled, never changes priority. Use the CSV export for operational reporting.

### Administrator and auditor

Administrators manage hospital, department and staff settings. Deletion deactivates records to retain history. Review daily summaries, hourly load, wait by hour, estimate error, no-shows, busiest day and aggregate feedback. Insights use UTC; actual wait is issuance to first call. The estimate error is an absolute difference, not a measure of lateness.

Auditors inspect minimized event history, anchor status, proofs and reports. They do not manage visits. Admins and auditors can enroll an authenticator under **Profile & help**. Save the setup key privately, confirm a six-digit code and expand **Use an authenticator code** on future sign-ins. Use a disposable synthetic account for enrollment demos.

## 4. Screens and accessibility

View the updated landing page: [Light theme](docs/screens/landing-light.png) · [Dark theme](docs/screens/landing-dark.png).

| Browser route | Function |
|---|---|
| `/` | Sign-in and registration, interactive sample, three steps, privacy explanation and FAQs |
| `/login`, `/register` | Shared sign-in and patient enrollment |
| `/desk` | Role-specific workspace; patient anchors `#visit` and `#history` |
| `/tokens/:id` | Patient pass, live queue, QR controls and after-visit actions |
| `/profile` | Account, visit help and eligible authenticator settings |
| `/permissions` | Patient decisions, profile and hospital selector, and private history |
| `/intake/:id` | Optional questionnaire for an owned active token. Requires questionnaire and care-team grants. |
| `/v/:ref` | Staff verification of an opaque QR reference |
| `/check-in/:id` | Public department poster destination |
| `/display/:id` | Public number-only queue, announcements, optional speech and full screen |
| `/receipt/:id` | Public audit receipt accessed by bearer link |
| `/design` | Development-only UI component gallery |

Use **Tab** to reach the skip link and **Enter** to move to main content. Native buttons and disclosures work with the keyboard. On staff desks, **Ctrl/Cmd+K** opens section search and **Escape** dismisses it. Patients have mobile shortcuts for visits, history and profile. Theme follows the device until explicitly changed. English, Tamil, Hindi, Malayalam and Telugu preferences persist in the browser; untranslated text falls back to English.

The install option depends on browser support. The service worker caches generic offline HTML. After opening a live pass, disconnect and reload the **same tab** to see its saved snapshot. It is not a current queue reading. Reconnect and reload before making changes. Closing a tab, replacing a pass or signing out may remove access to the saved QR.

## 5. Application architecture

```mermaid
flowchart LR
  P[Patient and staff browsers] -->|REST and cookies| A[Express API]
  A -->|Socket.IO refresh hints| P
  T[Public display] -->|Read queue numbers| A
  A -->|SSE refresh hints| T
  A -->|Prisma and transactional SQL| D[(PostgreSQL)]
  W[Anchoring worker] -->|Reserve events and save proofs| D
  W -->|ethers v6| C[OPQueueAudit contract]
  A -->|Read anchor for verification| C
```

| Location | Responsibility |
|---|---|
| `apps/web/src/main.tsx` | React 18, Router, role workspaces and TanStack Query |
| `apps/web/src/pages/` | Public, patient, reception/doctor, admin and auditor screens |
| `apps/web/src/components/`, `i18n/` | UI tokens, reusable controls, SVG, lazy 3D scene and dictionaries |
| `apps/web/src/api/client.ts` | Same-origin requests, refresh handling, queries and live updates |
| `apps/web/public/` | Manifest, icons, offline page and service worker |
| `apps/api/src/app.ts`, `middleware/` | Express setup, authentication, validation, role checks and errors |
| `apps/api/src/modules/` | Auth, directory, token, queue, audit and admin logic |
| `apps/api/src/lib/`, `blockchain/`, `realtime/` | State machine, waits, QR, hashing, proofs, chain client and socket handling |
| `apps/api/prisma/` | PostgreSQL schema, migrations, constraints, triggers and seed |
| `packages/shared/` | Shared role, event and status vocabulary |
| `packages/contracts/` | Solidity registry, Hardhat deployment and Chai tests |
| `scripts/`, `apps/web/e2e/` | Local orchestration, isolated test setup, Playwright, axe and measurements |

Vite builds TypeScript, React and Tailwind/CSS. Browser requests use `/api`; local Vite proxies them to the backend. The backend alone talks to the contract. The doctor's controls share the department queue implementation. Heavy scanner, chart and 3D modules load separately.

## 6. Database and queue rules

Read `apps/api/prisma/schema.prisma` together with the SQL migrations. Prisma models alone do not describe every partial index or trigger.

| Models | What they store |
|---|---|
| `User`, `Session`, `LoginBackoff` | Accounts, roles, password digests, refresh lifecycle and throttling |
| `Hospital`, `Department`, `DoctorAssignment` | Scope, schedule, codes, limits and staff assignments |
| `DepartmentCounter`, `OpToken` | Department/date counter, sequence, status, QR digest, expiry and operational flags |
| `VisitEntry` | Encrypted append-only measurements, manual escalation reasons, doctor reviews and notes |
| `VisitDocument`, `DocumentEntry` | Encrypted scan bytes and metadata, plus append-only extraction results and one doctor correction per field |
| `PrivateCommitment`, `PrivateProof` | Version 4 encrypted record commitments and immutable Merkle paths, separate from public queue events |
| `Dependent`, `Notice` | Owner-scoped aliases and fixed notification messages |
| `ConsentRecord`, `NurseAssignment` | Encrypted v2 decisions and explicit department assignments |
| `QueueEvent`, `BlockchainAnchor` | Append-only history, event digests, proofs and batch submission state |
| `AdminAuditLog` | Privileged configuration actions |

**Issuance:** validate scope, active configuration, service date, service hours, closed days, capacity and existing active visits. In one transaction increment the department/date counter, format `CODE-###`, insert the ticket and append `TOKEN_ISSUED`. Unique constraints protect numbering and prevent overlapping active tickets for the same patient/profile, department and date. Service dates and configured hours use UTC; Sunday is weekday 0.

**Calling:** ordinary waiting tickets use FIFO by sequence. A manual, reasoned adjustment by an assigned nurse or doctor moves a waiting ticket ahead of the ordinary line, behind earlier staff adjustments. No screening answer makes this change. Row locking with `FOR UPDATE SKIP LOCKED` prevents simultaneous callers selecting the same waiting ticket. Updates lock and validate the ticket, apply the change, append the event and publish refresh hints after commit.

| From | To | Situation |
|---|---|---|
| `WAITING` | `CALLED` | Doctor or queue manager calls next |
| `CALLED` | `IN_CONSULTATION` | Consultation starts |
| `IN_CONSULTATION` | `COMPLETED` | Consultation ends |
| `WAITING` | `CANCELLED` | Permitted cancellation with reason |
| `CALLED` | `NO_SHOW` | Staff records absence with reason |
| `CALLED` | `WAITING` | Audited correction with reason |
| `NO_SHOW` | `WAITING` | Policy-permitted requeue with reason |

Completed and cancelled are terminal. Correction, cancellation, requeue and no-show reasons must be 3–500 trimmed characters. Arrival, hold, assistance and note events do not rewrite history or reorder the queue.

**Wait example:** three lower-sequence active tickets and a ten-minute average give a baseline of 30 minutes. The range is `0.7 × 30` to `1.4 × 30`, each rounded to five minutes: **20–40 minutes**. Recent completed consultations supply the average; otherwise the department default applies. Fewer than five samples gives low confidence, otherwise medium. With nobody ahead, the range is absent. Approximate — actual time may vary.

## 7. Audit and blockchain verification

1. Canonical event fields are `v`, `eventId`, `eventType`, `tokenRef`, `deptRef`, `oldStatus`, `newStatus`, `occurredAt`, in that order. The references are random. UTC time includes milliseconds. UTF-8 canonical JSON is hashed with Keccak-256.
2. A database trigger protects event content. Only anchoring bookkeeping can change. The worker reserves pending events in deterministic order, keeping each batch within one hospital.
3. The worker builds a Merkle tree from event hashes. Each pair is sorted before hashing. An unpaired node moves up unchanged. Each event gets a leaf index and sibling proof.
4. The backend sends a random batch ID and root to `OPQueueAudit.anchorBatch`. Only `ANCHORER_ROLE` can submit. The registry rejects duplicate IDs and zero values. `getAnchor` returns root, timestamp and submitting address. An unknown ID returns zero values.
5. After the configured confirmation depth, an anchor becomes `CONFIRMED` and events become `ANCHORED`. A failed RPC leaves operational visits intact. Recovery uses retry delays and checks the existing anchor before resubmission.
6. Verification recalculates the event hash, checks the stored hash, rebuilds the root from the proof and compares it to the contract. A verified commitment establishes consistency with that recorded batch, not the truth of the underlying action.

| Verdict | Interpretation and next action |
|---|---|
| `VERIFIED` | Event, proof and on-chain root agree |
| `PENDING_ANCHOR` | Wait for submission or confirmations; check worker status |
| `CHAIN_UNAVAILABLE` | Check RPC and network, then retry verification |
| `MISMATCH` | **Flagged for investigation**. Check network, contract, local restarts and stored evidence. This alone does not prove fraud. |

## 8. HTTP and realtime interfaces

All routes below are relative to `/api`. JSON writes require `Content-Type: application/json`, `X-MediChain-Request: 1` and the allowed browser origin. Use credentials for cookie sessions. The API validates input with Zod. Authorization is enforced on the server, including hospital, ownership and assignment checks.

| Method and path | Purpose |
|---|---|
| `GET /health` | Public dependency status |
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Session lifecycle |
| `GET /auth/me`, `POST /auth/factor` | Current account and eligible TOTP setup |
| `GET /hospitals`, `/hospitals/:id/departments` | Active public directory |
| `GET /me/departments`, `POST /patients/lookup` | Assigned staff departments and reception lookup |
| `GET /me/tokens`, `/me/notifications` | Patient ticket history and notices |
| `GET /consents`, `POST /consents`, `POST /consents/check` | Private decision history, change and server authorization check |
| `POST /consents/verify` | Patient-only verification of a revision against a separate consent batch |
| `GET /nurse/queue/:id` | Nurse-only active numbers for an assigned department |
| `GET /intake/visits/:id`, `POST /intake/visits/:id` | Patient: resume or save the next step for today's visit |
| `GET /intake/alerts`, `POST /intake/alerts/:id/acknowledge` | Assigned nurse or doctor: read permitted alerts or acknowledge one |
| `GET /visits/:departmentId/:number?date=YYYY-MM-DD`, `POST` at the same URL | Assigned staff: private visit view and revision-checked actions. Nurses record vitals; doctors verify and record notes in consultation. |
| `GET/POST /documents/:tokenId`, `GET /documents/:tokenId/:id`, `POST …/extract`, `POST …/review` | Patient: store and read own scans under `DOCUMENTS`/`EXTRACTION`. Doctor: view and correct extracted values during consultation. |
| `GET /documents/:tokenId/:id/proof` | Check the encrypted scan commitment and its Merkle path against the configured chain. |
| `POST /wallet/link`, `POST /wallet/login`, `GET/POST /wallet/notes/:tokenId` | Optional patient sign-in and doctor signatures. Signing requests first obtain typed data from the corresponding `/challenge` endpoint. See [the demo](docs/DEMO.md#phase-5--private-verification). |
| `GET/POST /exchange/:id`, `GET /exchange/:id/fhir` | Owner only: review saved values, submit AYUSH or link/unlink the mock identifier and download the current R4 collection. |
| `GET /admin/proof-summary` | Hospital administrator: counts of confirmed, pending and failed private commitments, no individual records. |
| `GET`, `POST /me/dependents` | Read or create owned aliases |
| `POST /tokens`, `GET /tokens/:id` | Issue and retrieve a scoped ticket |
| `POST /tokens/:id/qr/regenerate`, `/tokens/verify` | Rotate and verify opaque reference |
| `PATCH /tokens/:id/status` | Target status in `action`, optional or required `reason` |
| `POST /tokens/:id/operations`, `/tokens/:id/feedback` | Holds, arrival, notes, assistance and completed-visit rating |
| `GET /departments/:id/queue`, `/departments/:id/report`, `/departments/:id/report.csv` | Queue and daily reporting |
| `POST /departments/:id/call-next`, `PATCH /departments/:id/control` | Atomic next call and permitted settings |
| `GET /departments/:id/poster`, `/check-in/:id` | Staff poster and public department destination |
| `GET /display/:id`, `/display/:id/stream`, `/receipts/:id` | Public number display, SSE and minimized receipt |
| `GET /audit/events`, `/audit/:id`, `/audit/:id/verify` | Audit list, detail and verification |
| `POST /audit/verify-batch/:id`, `GET /anchors`, `/chain/health` | Batch verification and registry status |
| `POST /anchors/run` | Admin-triggered anchoring |
| `GET /admin/analytics`, `/admin/insights` | Admin summaries |
| `/admin/hospitals`, `/admin/departments`, `/admin/staff` | GET list/item, POST create, PATCH or DELETE `/:id` |

Example patient issuance body, replacing the placeholders with IDs from the directory:

```json
{"hospitalId":"<hospital UUID>","departmentId":"<department UUID>"}
```

Example cancellation body for an owned waiting ticket:

```json
{"action":"CANCELLED","reason":"Visit postponed"}
```

Errors follow `{"error":{"code":"…","message":"…"}}`. Check validation for 400, session for 401, role or request headers for 403, scope or missing resource for 404, stale state or duplicate requests for 409, and throttling for 429. Another patient's ticket is hidden behind 404.

Authenticated Socket.IO messages carry a token ID or a department ID plus date, not patient details. Clients refetch through authorized REST reads. Public displays receive server-sent refresh hints and read number-only queue data. Ten-second polling backs up live updates.

## 9. Configuration

Use `.env.example` as a reference, not working credentials. Keep local `.env` out of version control. Use separate secret storage outside development.

| Variables | Purpose |
|---|---|
| `POSTGRES_PASSWORD`, `DATABASE_URL` | Compose setup and migration access |
| `APP_DATABASE_URL` | Restricted API database login |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Independent backend secrets, each at least 32 characters |
| `CONSENT_KEY` | Independent secret, 32 random bytes encoded as 64 hexadecimal characters |
| `COOKIE_DOMAIN`, `CORS_ORIGIN` | Cookie scope and allowed browser origin |
| `QR_BASE_URL`, `VITE_API_URL` | Browser-accessible QR origin and local API proxy target |
| `CHAIN_RPC_URL`, `CHAIN_ID`, `CHAIN_NETWORK_NAME` | RPC endpoint and network identity; local chain ID 31337 |
| `AUDIT_CONTRACT_ADDRESS`, `ANCHOR_SIGNER_PRIVATE_KEY` | Registry and backend-only signer; local Hardhat uses unlocked development account zero |
| `ANCHOR_INTERVAL_SECONDS`, `ANCHOR_BATCH_SIZE`, `ANCHOR_CONFIRMATIONS` | Typical local values: 60 seconds, 50 events, one confirmation |
| `EXPLORER_URL` | Optional HTTPS explorer for `/tx/<hash>` links |

Never put a signing key, password or JWT secret in a `VITE_` variable. On another device, `localhost` means that device. Use a separately configured HTTPS environment for cross-device QR demonstrations.

## 10. Security, privacy and retention

- Passwords use Argon2id. Sessions use HTTP-only cookies, short-lived access and rotated refresh credentials. Use HTTPS and secure cookies outside development. Login backoff, rate limits, Helmet, origin checks and a custom write header reduce abuse.
- QR references use 32 random bytes. Only a SHA-256 digest and expiry are stored for verification. Rotation revokes the previous reference. A screenshot can remain on a disconnected device.
- Names, contacts, patient IDs, actor identity, sequential ticket numbers and reason text are excluded from the canonical hash input. The contract stores no patient or clinical details.
- A receipt is a **bearer link**: anyone with the link can see and correlate timestamps, event types, random reference, hashes, proof status and verdicts. Keep it private. Avoid request bodies, opaque URLs, credentials, identifiers and keys in logs, screenshots and monitoring.
- The offline snapshot stays in tab storage. Browser notifications may appear on lock screens. Sign out before leaving a shared device. Restrict reports, exports and small-group analytics.
- Define retention windows, deletion or anonymization procedures and backup expiry for off-chain contacts, dependent aliases, feedback, notices and restricted reasons. Preserve append-only event integrity. Commitments on persistent networks cannot be deleted through the app.

## 11. Tests and maintenance

Start Docker and prepare the local environment first. Stop `npm run dev` before running the suites: on Windows a running API can lock the Prisma driver and cause an `EPERM` rename error. Install Chromium once if needed. Windows can also use installed Chrome. Keep ports 4400, 5174 and 18545 free for isolated browser tests.

```sh
npx playwright install chromium
npm run ci
npm run build -w @medichain/web
```

| Command | Purpose |
|---|---|
| `npm run lint`, `npm run typecheck` | ESLint with zero warnings and strict TypeScript |
| `npm test` | Workspace suites including browser flow |
| `npm test -w @medichain/web` | Isolated Playwright tests against real API, PostgreSQL schema and local chain |
| `npm run db:up` | Start Compose PostgreSQL |
| `npm run db:migrate` | Develop Prisma migrations against a development database |
| `npm run db:seed` | Rerun the synthetic seed without rewinding counters |
| `npm run chain:node`, `npm run chain:deploy` | Manual local node and contract deployment |
| `npm run demo:reset` | Destructive local fixture reset; stop the app first |

Backend tests cover concurrency, ownership, role denial, state transitions, QR expiry and revocation, canonical hashes, proofs, privacy, retries and chain failure. Contract tests exercise owner authorization, duplicate batches, invalid inputs and reads. Browser tests cover navigation, registration, ticket issuance, offline access, doctor actions, feedback, receipts, anchoring, verification, reception and the public display.

`apps/web/e2e/quality.ts` checks horizontal overflow at 320, 390, 768, 1280 and 1440 pixels in both themes. It runs axe at the final width for each sampled screen and theme. Screenshots normally go to `apps/web/test-results/screens`. Automated checks cannot establish full accessibility conformance.

For Lighthouse, build the web app first, then run `npm test -w @medichain/web` with the environment variable `OP_MEASURE=1` in a separate terminal. This replaces smoke tests for that invocation. Do not run the two suites concurrently. Compare results under equivalent device and network conditions.

### Local verification snapshot — 24 December 2026

On Windows with Node 22.20.0, `npm run ci` passed lint, type checking, 21 API tests, four Playwright flows, six contract tests and one shared test. The production web build passed. Twelve sampled screen states passed the configured overflow and axe checks in light and dark themes. The repository targets Node 20.x; this run did not separately validate that runtime.

| Mobile Lighthouse production preview | Performance | Accessibility |
|---|---:|---:|
| Landing page | 99 | 100 |
| Authenticated ticket revisit | 100 | 100 |

These are local measurements for two pages, not a guarantee of performance on every device. Camera hardware, external delivery providers and a persistent public network were not tested.

## 12. Troubleshooting and deployment

| Symptom | First checks |
|---|---|
| Docker socket or named pipe unavailable | Start Docker Desktop, select Linux containers and run `docker compose ps` |
| Site unavailable | Check launcher output, occupied ports and `/api/health`; confirm the browser origin matches configuration |
| Sign-in fails | Use the local synthetic account, check lockout, cookies and the current authenticator code if enabled |
| Request disabled or refused | Select hospital and open department; check UTC hours, holidays, daily cap and existing active visits |
| No call possible | Check selected assignment, waiting tickets, pause state, active hold and concurrent staff actions |
| QR missing or rejected | Return to the issuing tab or replace the QR; check expiry, status, staff scope and camera permissions |
| Live updates appear stale | Check connectivity, latest timestamp and polling; verify proxy support for WebSocket and SSE |
| First number is not GM-014 | The counter may have been used already. Reset only a disposable demo if exact numbering matters |
| Pending or unavailable verification | Inspect chain health, network, contract address, owner, confirmations and retry state |
| Previously confirmed proof no longer matches | Investigate chain restart or network/address changes before drawing conclusions |

### Beyond the local prototype

The launcher intentionally targets loopback PostgreSQL and Hardhat. For a separate environment, provision PostgreSQL 16, apply reviewed migrations with a migration identity, grant a separate least-privilege runtime login, and configure HTTPS, same-origin routing, WebSocket/SSE forwarding and restricted logs. Do not seed demo accounts there.

For persistent anchoring, confirm current testnet support, deploy the reviewed contract separately and verify network ID, registry address, owner, signer custody and confirmation depth. Preserve the network/registry mapping for existing batches. Changing RPC or contract does not migrate history. No public deployment is claimed.

Before real hospital use, obtain independent legal, privacy, security and smart-contract reviews, including applicable hospital governance and India's DPDP Act 2023 where relevant. Plan multisig ownership, secret recovery, monitoring, backups, incident response, provider consent and reliable notification dispatch. The demo notification adapter does not deliver external messages. This document is not legal advice or a compliance certification.

**Further references:** [README](README.md) · [Architecture](docs/ARCHITECTURE.md) · [Decisions](docs/DECISIONS.md) · [Privacy](docs/PRIVACY.md) · [Demo](docs/DEMO.md) · [Configuration placeholders](.env.example)
