# MediChain OP — project status and handover

## 30 December 2026 · MediChain One supersedes Simple Mode

[Two-user walkthrough](docs/ONE.md) · [Screenshots](docs/screens/README.md). `npm run ci` passed: lint, strict typing, 47 API, 13 browser, six contract and three shared tests. Web build and local dev startup passed; PostgreSQL and Hardhat responded. The browser tests exercised four-language touch intake, QR image decoding, unfinished chest-pain alert, acknowledgement, movement, two doctor versions, a real local seal and altered-copy mismatch. Browser speech sequencing and two-failure fallback used simulated browser speech. Bhashini was not configured. Physical camera, printer, microphone and audible playback were not tested.

## 30 December 2026 · Simple Mode

[Walkthrough](docs/DEMO.md#simple-mode) · [Screenshots](docs/screens/README.md#simple-mode). Guest check-in is the default. Shared devices use `/kiosk`. Sign in at `/login` for assigned doctor and nurse screens. Enable Advanced for the previous workflows.

`npm run ci` passed lint, strict typing and 58 tests (44 API, seven Playwright, six contract, one shared). The browser flow checked a WebSocket refresh following a positive chest-pain answer, interrupted mobile intake, nurse acknowledgement and vitals, doctor review, actual local anchoring and verification, completion and automatic kiosk clearing. Patient ticket and staff screens passed horizontal overflow checks at 320, 390, 768, 1280 and 1440 px. After adjusting the short-wait label and ticket refresh, all seven browser workflows, lint, type checking and build passed again. The large Three.js chunk warning remains. Human completion time, microphone, audible playback and a physical QR scan were not measured.

## 29 December 2026 · MEDRECALL Phase 6 complete

[Full demo](docs/DEMO.md#full-demo--from-input-to-export) · [Screens](docs/screens/README.md). All six planned phases are implemented for synthetic demonstrations. Phase 6 adds encrypted AYUSH intake, review with preserved originals, a local mock ABHA identifier, completed-visit summaries, FHIR R4 JSON downloads and admin proof counts. New scans use local English OCR; three built-in samples use fixed results.

`npm run ci` passed lint, type checking and 54 tests (42 API, five browser workflows, six contract and one shared). Playwright inspected the downloaded file after consultation. Two generated bundles passed the R4 JSON schema check; terminology and national profiles were not validated. The web build passed with a large Three.js chunk warning. Login returned HTTP 200, database and local chain reported up and eight seeded accounts matched the demo password.

Use synthetic inputs only. Downloads are unencrypted. No live ABHA, public testnet, physical wallet extension or browser speech verification. A real deployment would need privacy, clinical, security and contract reviews, persistent chain infrastructure and signer custody arrangements.

## 29 December 2026 · MEDRECALL Phase 5 review

[Wallet and proof demo](docs/DEMO.md#phase-5--private-verification) · [Screens](docs/screens/README.md). Optional patient wallet login, password-confirmed linking and unlinking, EIP-712 doctor note signatures, document integrity and private verification use the existing local root contract. Historical queue and consent verification remain separate.

`npm run ci` passed 40 API tests, five Playwright workflows, six contract tests and one shared test. Playwright used a simulated injected provider with an ephemeral signing key, actual typed signatures and local Hardhat confirmation for both private proofs. No real extension or public testnet deployment was tested. The production web build passed with a large chunk warning. After tightening session issuance against concurrent unlink, lint, type checking and the API test command exited successfully. Local login returned 200; database and chain reported up. Phase 6 remains open.

## 29 December 2026 · MEDRECALL Phase 4 review

[Document walkthrough](docs/DEMO.md) · [Screens](docs/screens/README.md). Private uploads, encrypted originals, permission checks, re-encoded previews and doctor corrections are implemented. The offline reader matches three synthetic fixtures; confidence is simulated. Unknown files require manual review. No general OCR provider or document anchoring yet.

`npm run ci` passed lint, type checking and 50 tests (38 API, five browser workflows, six contracts, one shared). The staff workflow includes patient upload, mock extraction and doctor correction. Both document views passed width and axe checks in both themes. Web production build passed with a large chunk warning. Local health reported database and chain up. Phase 5 Web3 extensions and Phase 6 interoperability and polish remain open.

## 27 December 2026 · MEDRECALL Phase 3 review

[Staff walkthrough](docs/DEMO.md) · [Screens](docs/screens/README.md). Nurse measurements, manual escalation, doctor item review, assessment, follow-up and visit completion are implemented for synthetic data. The private visit timeline is encrypted. Queue adjustments use v3 commitments. No automatic reordering. Document processing, document proofs, wallet signatures and login, standards exports and Phase 6 remain open.

Final `npm run ci` on Windows Node 22.20.0 passed lint, type checking and 48 tests (36 API, five browser workflows, six contracts, one shared). Production web build passed with a large chunk warning. Playwright checked the nurse and doctor dialogs at five widths and axe at 1440px in both themes. The escalation proof API test uses an in-memory chain adapter; the existing ordinary queue and permission browser flow uses local Hardhat. No public deployment or new Lighthouse run.

## 27 December 2026 · MEDRECALL Phase 2 review

Optional synthetic intake and demo screening are implemented. [Walkthrough](docs/DEMO.md) · [Screens](docs/screens/README.md). Open staff desks poll for alerts. The sample dictation adapter is simulated; browser speech depends on device/provider and was not manually validated. No clinical approval. No queue escalation, vitals, clinical review, OCR, document proofs, wallet features or standards exports yet.

Node 22.20.0 on Windows: final `npm run ci` passed lint, type checking, 28 API tests, five Playwright workflows, six contract tests and one shared test. Web build passed with existing bundler warnings. Two additional screens checked in both themes for overflow at five widths and axe at 1440px. No new Lighthouse run. During repeat runs we corrected first-submission scheduling across worker/database clocks and same-tab visit selection persistence on immediate reload.

## Earlier release

**24 December 2026 · Local proof of concept · Synthetic data only**

Patient permissions, assigned nurse access, same-tab drafts, five language choices with English fallback, hospital-specific reception lookup, separate v2 consent commitments, receipt timeline and paired wait analytics are implemented. See the [demo](docs/DEMO.md), [screens](docs/screens/README.md) and [deployment notes](README.md#persistent-testnet-configuration).

`npm run ci` passed on Windows with Node 22.20.0: lint, strict type checking, 21 API tests, four Playwright flows, six contract tests and one shared test. The production web build passed. Twelve screen states were captured in both themes; the configured checks covered widths 320, 390, 768, 1280 and 1440 and axe at 1440. No new Lighthouse measurement. Node 20.x remains the repository target.

Hardhat exercised real registry writes and reads. Chain outage tests use a test adapter. External notification delivery remains mocked. No public deployment, clinical intake, screening, document handling, OCR, patient wallet signatures or health identity integrations. Initial install reported 59 dependency findings including two critical; remediation and independent security, legal and contract reviews remain outstanding.

## Historical handover · 13 December 2026

### Earlier delivery

The original redesign and atomic registration fixes were preserved in `a748066`. Scope `78ba1f5`, API `996f9dd`, browser integration `1ee5623`, UI primitives `6759909`, FIFO hardening `ad286b3` and the redesigned screens `61fef8b` precede the final polish. The older sections below describe the December 9 MVP snapshot.

Start with `npm run dev` (Node 20, Docker). See [v2 walkthrough](docs/DEMO.md), [data boundaries](docs/PRIVACY.md), [architecture](docs/ARCHITECTURE.md) and [screenshots](docs/screens/README.md). The isolated demo used real PostgreSQL, API, Vite and local Hardhat. No public deployment or reset of the user's working schema was needed.

### Verified locally

- Node 20 `npm run ci`: lint and strict typecheck passed. **26 tests**: 16 API/database, 4 Playwright workflows, 5 Hardhat and 1 shared. The browser workflows cover the landing demo and gallery, registration and sign-in, offline QR reload, pause/delay/resume, keyboard call, consultation, rating, receipt, analytics, single verification and 28-event batch verification, dependent issue, hold approval, arrival, feed and display. The seed contributes 24 historical events from six completed synthetic visits.
- Chrome axe-core: zero reported WCAG 2 A/AA and 2.1 A/AA violations in **18 scans** (nine rendered screens, two themes at 1440px). Document width checks passed **90/90** across 320, 390, 768, 1280 and 1440px. These checks do not establish full accessibility or test every state.
- Lighthouse 12 mobile, production Vite preview, local API, disposable Chrome profile, storage retained for authenticated QR: landing **97 performance / 100 accessibility**, authenticated ticket revisit **100 / 100**. Single lab runs, not field measurements. Initial 62/100 and 80/100 improved after mobile 3D opt-in, reserving loading space and splitting staff and socket bundles.

### Limits and next review

- Tamil and Hindi cover key patient controls and notices, with English fallback for untranslated text, staff workflows and server errors. The offline snapshot is same-tab and same-day. Feedback and operational notes use controlled phrases. Browser alerts require an open app and permission. The external notification adapter is a mock.
- Manual device validation remains for installation, physical printing, speech, alert permissions and audio. Screenshots are captures, not pixel-diff baselines. The queue uses keyed updates and entry motion rather than interpolated movement between reordered rows.
- Hardhat resets are destructive to chain history. No persistent chain or external messaging provider was deployed. Before real use: independent privacy, legal, security and contract review, retention and deletion policies, managed signer custody and rotation, TOTP recovery, audited RPC and delivery providers, persistent monitoring and backup/restore drills.

## Archived MVP snapshot — 9 December 2026

MediChain OP is a **Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System**. A patient can create an account, request a digital token, show its QR code and follow the queue. Hospital staff use the same system to issue tokens and manage consultations. An auditor can later check whether the recorded history matches a commitment on a blockchain.

**Completion status:** All 12 original build phases have commits. The latest recorded local `npm run ci` passed lint, strict TypeScript checks and **21 automated tests**. The newer visual redesign and account-creation improvements are present in the working directory but are **not included in the last phase commit, `70a9292`**. A clone of that commit alone will not contain those updates.

## 1. Open and run the project

Project folder on this machine: `D:\web3 op`. With Docker Desktop running and Node **20.19+ within the 20.x line** installed:

```powershell
cd "D:\web3 op"
npm.cmd ci         # First setup, or after dependencies change
npm.cmd run dev
```

On this machine, where the default Node version may differ, the launcher was also run with `npm.cmd exec --package=node@20 --call="npm run dev"`.

| Local address | What it is for |
|---|---|
| `http://localhost:5173` | Website and all role-based desks |
| `http://localhost:5173/register` | Patient account creation |
| `http://localhost:5173/login` | Patient and staff sign-in |
| `http://localhost:4000/api/health` | API liveness, database and chain status |
| `http://127.0.0.1:8545` | Local Hardhat JSON-RPC endpoint |
| `127.0.0.1:5432` | Local PostgreSQL service |

`npm run dev` prepares local environment settings, starts PostgreSQL, applies migrations, seeds demo records, configures the application database login, starts or connects to Hardhat, deploys the contract when needed, and launches the API and website. Keep the launcher running while using the site.

## 2. What each user can do

| Role | Main workflow |
|---|---|
| **Patient** | Register, sign in, choose an active hospital and department, request a token, display or replace its QR, track status and approximate wait, filter personal visit history, cancel an own waiting token with a reason. |
| **Receptionist** | Look up an existing patient by exact contact details or register a synthetic walk-in, issue a token, scan or paste a QR reference, view the queue and daily report, record permitted corrections and exceptions. |
| **Doctor** | Select an assigned department, call the next waiting token, start and complete a consultation, and record permitted no-shows or corrections. |
| **Queue manager** | Oversee hospital queues, perform permitted transitions, and configure departments and queue rules. |
| **Admin** | Manage hospital, department and staff records; configure assignments; view analytics and audit history; inspect batches and trigger anchoring for a demo. |
| **Auditor** | Inspect a hospital-scoped, PII-minimized event list; verify an individual event or an entire batch; inspect the proof, root, network and transaction hash. |

The **API** enforces access. Patients are restricted to their own tokens, doctors to assigned departments, and staff to the appropriate hospital. A patient looking up another patient's token receives `404`. Public registration creates patients only; staff accounts are admin-managed.

## 3. One visit, from request to verification

1. **Request:** The patient selects DemoCare Hospital → General Medicine. The server checks issuance settings, service date, service hours, daily cap and active-token constraints.
2. **Issue:** Inside one PostgreSQL transaction, the server increments the department/date counter, creates the token and appends its hashed `TOKEN_ISSUED` event. A fresh demo starts at **`GM-014`**.
3. **Identify the token:** The patient receives an opaque QR reference. Staff can verify it while it is current and valid. A QR code identifies a **token**, not a person.
4. **Call and consult:** A doctor calls next, starts the consultation and completes it. Each successful transition creates a new event. Authorized clients receive a notification and refetch the queue or token.
5. **Anchor:** A separate worker batches pending event hashes, computes a Merkle root and submits a blockchain transaction. The patient does not need to wait for it.
6. **Verify:** An auditor recomputes the event hash, checks its proof, and compares the resulting root with the contract. A successful comparison is displayed as **VERIFIED**.

### Queue rules

| From | Allowed next status |
|---|---|
| `WAITING` | `CALLED`, `CANCELLED` |
| `CALLED` | `IN_CONSULTATION`, `NO_SHOW`, `WAITING` (correction) |
| `IN_CONSULTATION` | `COMPLETED` |
| `NO_SHOW` | `WAITING` only when department policy permits |
| `COMPLETED`, `CANCELLED` | None |

The server locks the token before an explicit transition. Invalid transitions return `409`; unauthorized actions are denied. Cancellations, no-shows and reversions require a **3–500 character reason**. Correcting a queue entry adds history rather than editing a past event.

- **Numbering:** A row-locked counter and database uniqueness constraints protect the department/date sequence. A partial unique index prevents overlapping active tokens for the same patient, department and date. The concurrency test obtained **`GM-014` through `GM-063` from 50 parallel HTTP requests**.
- **Call next:** FIFO over waiting tokens, using `FOR UPDATE SKIP LOCKED`. A test confirmed that two simultaneous doctors received different tokens.
- **Wait estimate:** For a waiting patient, the server counts active lower-sequence tokens, uses up to 20 recent completed consultations for that department/date, and falls back to the department default. It returns a rounded range and confidence indicator; no estimate is shown when nobody is ahead. It is not an appointment-time guarantee.
- **Realtime:** Authenticated Socket.IO rooms carry identifiers and service dates, not patient details. REST supplies authorized data; ten-second polling also refreshes the UI.
- **Dates:** Service dates and configured hours use UTC in this prototype.

## 4. Where Web3 is actually used

**PostgreSQL manages the queue. Web3 makes the recorded history tamper-evident.** A hospital token is a queue number, not a cryptocurrency or NFT. The rotating chain on the homepage is a Three.js illustration; it does not submit transactions.

| Stage | Implementation |
|---|---|
| Canonical event | Fixed field order: version, event ID, event type, random token reference, random department reference, old/new status and UTC timestamp. UTF-8 bytes are hashed with `keccak256`. |
| Merkle tree | Hashes are batched deterministically. Each sibling pair is sorted before hashing; an unpaired odd node is promoted unchanged. Each event retains a leaf index and proof. |
| Contract write | The backend uses ethers v6 to call `OPQueueAudit.anchorBatch(batchId, root)`. Only the owner can submit; zero IDs, zero roots and duplicate batch IDs are rejected. |
| On-chain record | Random batch ID, Merkle root, block timestamp and submitting address. Individual queue events, token numbers, patient identities and reasons are not published. |
| Confirmation and recovery | The worker reserves leaves before RPC calls and marks events anchored only after confirmation. It retries failures with backoff and checks the existing commitment before resubmission. A lost-response test recovered a mined batch without a second broadcast. |
| Verification | The API compares the recomputed event hash, proof-derived root and contract root. Verification applies to a record's integrity, not whether the underlying medical visit actually occurred. |

| Verdict | Meaning |
|---|---|
| `VERIFIED` | Hash and proof checks passed and the confirmed on-chain root matches. |
| `PENDING_ANCHOR` | A confirmed commitment is not yet available. |
| `MISMATCH` | Displayed as **Flagged for investigation**; not proof of fraud. |
| `CHAIN_UNAVAILABLE` | The chain could not be checked for a previously confirmed record. |

The demonstrated network is **local Hardhat, chain ID 31337**. No public-mainnet or testnet deployment is claimed. The local node is in-memory: restarting it can discard chain history even though PostgreSQL still retains the events.

## 5. Architecture and code map

```text
React browser ── REST / session cookies ──► Express API ── Prisma / SQL ──► PostgreSQL
     ▲                                          │                              │
     └──── Socket.IO refetch notification ───────┘                 pending hashed events
                                                                               ▼
Auditor UI ── verification API ──► recompute hash + proof            Anchoring worker
                                            │                                  │
                                            └──── read root ───► OPQueueAudit ◄─┘
                                                                  ethers write
```

| Area | Technologies and location |
|---|---|
| Workspace | npm workspaces, strict TypeScript, ESLint, Prettier; shared role, event and status vocabulary in `packages/shared` |
| Browser | React 18, Vite, Tailwind/CSS, React Router, TanStack Query, Socket.IO client; `apps/web/src` |
| API | Node 20, Express, Zod, Prisma, PostgreSQL 16; entry points `apps/api/src/app.ts` and `index.ts` |
| Identity | argon2id, JWT access/refresh cookies, server-side session records and backoff; `apps/api/src/modules/auth` |
| Queue | Atomic issuance, transitions, FIFO policy, QR and wait estimates; `apps/api/src/modules/tokens`, `modules/queue` and `lib` |
| Verification | `apps/api/src/lib/canonical.ts`, `lib/merkle.ts`, `blockchain/anchorWorker.ts`, `blockchain/chainClient.ts`, `modules/verify/service.ts` |
| Contract | Solidity 0.8.20, Hardhat, ethers; `packages/contracts/contracts/OPQueueAudit.sol`, with deploy scripts and Chai tests |
| Storage and setup | `apps/api/prisma/schema.prisma`, SQL migrations, synthetic seed, `docker-compose.yml`, `scripts/dev.mjs` |
| QR and visuals | `qrcode` generates QR images, `html5-qrcode` scans them, Three.js renders the landing-page chain |
| Checks | Vitest and Supertest for the API, Hardhat/Chai for the contract, Playwright for real browser workflows, GitHub Actions configuration in `.github/workflows/ci.yml` |

### Database records

`hospitals`, `departments`, `users` and `doctor_assignments` define the directory and scope. `sessions` and `login_backoff` support authentication. `department_counters` and `op_tokens` hold operational queue state. `queue_events` holds append-only history; `blockchain_anchors` tracks batches, transactions, confirmations and retries. `admin_audit_log` records privileged actions. A database trigger rejects updates to immutable event fields and event deletion; only anchoring bookkeeping is mutable. Administrative deletion deactivates directory/staff records to preserve history.

### Main API routes

All paths below are relative to `/api`.

| Area | Routes |
|---|---|
| Authentication | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; `GET /auth/me` |
| Directory | `GET /hospitals`, `/hospitals/:id/departments`, `/me/departments`; receptionist `POST /patients/lookup` |
| Tokens | `POST /tokens`; `GET /tokens/:id`, `/me/tokens`; `PATCH /tokens/:id/status` |
| QR | `POST /tokens/verify`, `/tokens/:id/qr/regenerate` |
| Department operations | `GET /departments/:id/queue`, `/departments/:id/report`; `POST /departments/:id/call-next` |
| Administration | Management routes under `/admin/hospitals`, `/admin/departments`, `/admin/staff`; `GET /admin/analytics` |
| Audit and chain | `GET /audit/events`, `/audit/:id`, `/audit/:id/verify`, `/anchors`; `POST /audit/verify-batch/:id`, `/anchors/run` |
| Health | `GET /health` |

## 6. Interface and account updates after the original build

- **Landing page:** A ticket-inspired introduction, clear registration/sign-in actions, a direct desk link for signed-in users, an interactive visit guide and expandable FAQs.
- **Interactive 3D chain:** Three interlocked reflective links with studio lighting, drag-to-orbit, keyboard rotation, play/pause, reduced-motion support and a static fallback. Landing interactions were checked at **320, 390 and 1440 pixels** without horizontal overflow.
- **Distinct account screens:** Sign-in uses a blue glass padlock; registration uses a mint patient card. Both have compact mobile artwork.
- **Patient workspace:** Workspace navigation, active/past visit filters, large digital token, QR card and visit-progress indicator.
- **Staff and audit workspaces:** Queue filters, daily counts, section navigation, event history, batch cards and verification details. Analytics include token counts, no-show percentage and average completed consultation duration.
- **Password usability:** Eye buttons reveal or hide the entered password without submitting the form. Registration enforces the same 10-character minimum as the API; password-manager autocomplete is configured separately for new and current passwords.
- **Account reliability:** Registration normalizes the email address. The account and its initial session are created in one transaction. A fresh synthetic account was tested through registration, logout, sign-in and page reload. This verifies the new-account flow; the earlier problem with the particular reported account was not independently reproduced.

## 7. Privacy, security and configuration

| Destination | What belongs there |
|---|---|
| Restricted operational database | Account contact details, password hashes, assignments, token ownership, restricted reasons and queue state |
| QR code | Site URL plus an opaque random reference; the database stores the SHA-256 digest and expiry. Rotation invalidates an old reference. |
| Realtime notification | A token identifier, or a department identifier and service date; authorized clients refetch details |
| Audit view | Event types, status transitions, timestamps, hashes, proofs and anchor metadata |
| Application QR log | Fixed event name and success/failure, without the scanned reference or patient details |
| Blockchain | Batch commitment and contract metadata only |

Controls include Zod validation, parameterized SQL where row locking is needed, helmet, an allowed origin, a custom CSRF header for changing requests, rate limits, login backoff and a restricted application database login. Access cookies last 10 minutes; refresh credentials last seven days, rotate on use and are stored server-side as digests. Cookies are HTTP-only, `SameSite=Lax` and secure in production.

Use `.env.example` for the configuration inventory. Database bootstrap and runtime URLs are separate. JWT secrets and signer credentials belong in ignored local environment files or backend secret storage. Chain settings include RPC URL, chain ID, network name, contract address, batch size, interval and confirmations. Local Hardhat uses its loopback development signer; browsers never need a private key.

## 8. What was tested

The latest **recorded local** check after the account changes was `npm run ci` under Node 20:

| Suite | Passed | What the result demonstrates |
|---|---:|---|
| API / database (Vitest, Supertest) | 13 | Real PostgreSQL constraints and immutable event history; session rotation/revocation, CSRF and login rate limiting; role restrictions; 50 concurrent issuances; ownership and QR expiry/revocation; canonical hash fixture; queue transitions and simultaneous call-next; Merkle proofs, retry recovery and mismatch detection |
| Browser (Playwright) | 2 | New patient registration → sign-out → sign-in → reload, including password masking and minimum length; patient token → doctor completion → admin anchoring → auditor event and batch verification on local Hardhat |
| Smart contract (Hardhat/Chai) | 5 | Owner writes a commitment and emits the expected event; duplicate IDs, unauthorized callers and zero inputs revert; an unknown batch returns zeros |
| Shared package (Vitest) | 1 | Consumers can load the published workspace vocabulary |
| **Total** | **21** | Lint and typecheck also passed in the same run |

Separately, the web production bundle was built, and an isolated clean checkout was used to check dependency installation, demo reset, startup, frontend reachability, database/chain health and the initial GM counter. API/browser tests use disposable schemas. The chain-failure recovery test uses a controlled chain client; the browser verification flow exercises a real local contract. These results are not an independent security audit, a remote CI status report or a measured code-coverage percentage.

## 9. Reproduce the demonstration

All accounts below are **synthetic local demo fixtures** with the development password `Demo@12345`.

| Role | Account |
|---|---|
| Patients | `patient.a@demo.test`, `patient.b@demo.test` |
| Reception | `reception@demo.test` |
| General Medicine doctor | `doctor.gm@demo.test` |
| Queue manager | `manager@demo.test` |
| Admin | `admin@demo.test` |
| Auditor | `auditor@demo.test` |

1. Start the app and sign in as Patient A. Select **DemoCare Hospital → General Medicine → Request token**. Show the QR and tracker. Other seeded departments are Cardiology (`CARD`), Pediatrics (`PED`) and Orthopedics (`ORTH`).
2. In another session, open reception's General Medicine queue and verify the QR.
3. As the assigned doctor, **Call next → Start consultation → Complete consultation**. Observe the patient status change.
4. As admin, inspect the events and select **Run anchoring now**. Check the confirmed batch and transaction hash.
5. As auditor, **Verify event** on the consultation completion, then **Verify batch**. Inspect the hash, Merkle siblings, root and verdict.

**Reset vs. reseed:** `npm run db:seed` is idempotent and does not rewind an existing counter. For a fresh `GM-014` demonstration, stop the app, run `npm run demo:reset`, then `npm run dev`. **Reset clears the local demo database, including manually created accounts.** Do not reset to troubleshoot a sign-in you want to preserve.

### Useful commands

| Command | Purpose |
|---|---|
| `npm run dev` | Launch the local demo |
| `npm run db:up` | Start Compose PostgreSQL |
| `npm run db:migrate` / `npm run db:seed` | Develop migrations / seed synthetic records |
| `npm run chain:node` / `npm run chain:deploy` | Start standalone local RPC / deploy the contract |
| `npm run build -w @medichain/web` | Build the frontend bundle |
| `npm run ci` | Run lint, typecheck and all workspace tests |
| `npm test` | Run workspace tests, including the browser workflows |
| `npx playwright install chromium` | Install Chromium if a supported browser is not available |

**Common issues:** If the site is unreachable, start Docker Desktop and the launcher, then check `/api/health`. If the chain is down, the queue can continue, but verification and confirmation may be unavailable. If sign-in fails, use the registered email or phone, not the display name; check the password with the eye button and allow time after repeated failed attempts. On a fresh clone, missing recent artwork or password controls can also mean the working-tree updates have not yet been committed and transferred.

## 10. Delivery milestones

| Phase | Delivered | Commit |
|---:|---|---|
| 1 | Workspaces, shared vocabulary, tooling, Compose and CI | `462a558` |
| 2 | Prisma schema, migrations, constraints, immutable events and seed | `553c055` |
| 3 | Registration, login, sessions and backend role guards | `44c01c0` |
| 4 | Hospital directory and scoped audited administration | `b5083ac` |
| 5 | Atomic issuance, opaque revocable QR and concurrency tests | `b24d670` |
| 6 | State machine, queue APIs, atomic call-next and realtime | `c0132a7` |
| 7 | Patient and staff interfaces connected to the API | `cc75314` |
| 8 | Solidity registry, contract tests and local deployment | `0061f91` |
| 9 | Merkle batching, resilient anchoring and verification | `1ef74a2` |
| 10 | Auditor UI, anchor status and admin analytics | `b12a32e` |
| 11 | Runtime hardening, documentation and local startup | `3105b21` |
| 12 | End-to-end verification, isolated reset and clean startup | `70a9292` |

## 11. Boundaries and handover notes

- This is a **local synthetic-data prototype**, not a live hospital deployment, EHR, triage tool, or medical advice system.
- Tokens cannot be bought, sold or transferred. There are no payments, NFTs, diagnosis suggestions, medical prioritization or patient wallets.
- Queue estimates are approximate. Blockchain adds auditability, not speed, identity proof, or a guarantee that the recorded real-world action took place.
- A real deployment needs decisions on retention/deletion, backups, staff provisioning, monitoring, persistent chain infrastructure and signer custody. Independent security, privacy, legal and smart-contract reviews remain necessary. No legal-compliance certification is claimed.
- For handover, review and commit the working-tree UI, authentication and test updates before distributing a clean clone. Do not include generated environment files, real account details or signing keys.

**Supporting documents:** [Authoritative specification](CLAUDE.md) · [Setup](README.md) · [Architecture](docs/ARCHITECTURE.md) · [Privacy](docs/PRIVACY.md) · [Demo walkthrough](docs/DEMO.md) · [Design decisions](docs/DECISIONS.md).
