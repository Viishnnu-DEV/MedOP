# MediChain OP

A privacy-conscious outpatient (OP) check-in kiosk and doctor desk with four-language voice/touch intake, live queue tickets, fixed-rule emergency alerts, encrypted visit history, and blockchain-verified record integrity.

> **Demo only.** Do not enter real patient information. This project is a prototype and is not clinically approved, not a medical device, and not a legal compliance certification.

## Contents

1. [Overview](#medichain-op)
2. [Problem and Solution](#2-problem-and-solution)
3. [Features](#3-features)
4. [Planned Features (Not Built Yet)](#4-planned-features-not-built-yet)
5. [Tech Stack](#5-tech-stack)
6. [Architecture and Technical Workflow](#6-architecture-and-technical-workflow)
7. [User Guide](#7-user-guide)
8. [Setup, Environment Variables, and Deployment](#8-setup-environment-variables-and-deployment)
9. [Blockchain Verification](#9-blockchain-verification)
10. [Security, Privacy, Limitations, and Troubleshooting](#10-security-privacy-limitations-and-troubleshooting)

---

## 2. Problem and Solution

**Problem:** Outpatient queues are often hard to use for patients who prefer regional languages or struggle to read forms. Paper slips lose history between visits, and there is no simple way to check whether a verified visit record was altered later.

**Solution:** MediChain OP provides:
- A simple kiosk (`/kiosk`) where patients check in using English, Tamil, Malayalam, or Hindi by voice or touch.
- One permanent hospital ID card (QR holds only a random 24-hex code, never medical data) so returning patients see their last visit date and only report what changed.
- An assigned doctor desk (`/doctor`) with live queue counts, emergency alerts, original-language patient words, notes, prescriptions, and visit history.
- Tamper-evident integrity proofs: verified records are hashed with a random **salt** (extra random text mixed before hashing), grouped into a **Merkle tree** (a tree of hashes that summarizes a batch into one root hash), and anchored on an Ethereum-compatible smart contract.

*Blockchain does not make the queue faster. It only makes verified records and audit events tamper-evident.*

---

## 3. Features

### Patient
- **Home page (`/`)**: Clear product description, large **Patient Check-in** button, **Doctor Login** link (`/doctor/login`), 3-step guide, and demo warning.
- **ID card & returning flow**: New patients get a permanent random 24-hex ID and printable/downloadable QR card. Returning patients scan or upload their card QR, confirm their year of birth (4 digits, 1900 to current year; age is calculated automatically), see their last visit date, and are asked *"Any change in your medicines, allergies or illnesses?"* first.
- **Number pad & editable inputs**: Large on-screen number pad for year of birth that keeps focus, supports backspace and clear, and accepts English, Tamil, Malayalam, and Hindi letters and spaces for names.
- **Tell Everything voice mode (default after consent)**: One large microphone button where patients speak freely with pauses and tap **Finished**. Fixed rules extract problem, body part, duration, severity, other symptoms, medicines, allergies, and illnesses without guessing; unanswered fields stay **Not told**. Question-by-question touch mode stays available as a backup.
- **OP ticket**: Displays token number (e.g., `GM-014`), QR code, people ahead, approximate wait range, **Print**, and **Download** buttons.
- **Inactivity safety**: Shows a warning after inactivity and automatically clears the screen and ends the kiosk session.

### Doctor
- **Authentication (`/doctor/login`)**: Server-side login with **argon2id** password hashes, show/hide password toggle, clear error messages, rate limiting, exponential backoff, `httpOnly` cookie session, and logout. Opening `/doctor` without login redirects to `/doctor/login`.
- **Today's counts & filters**: Live counts for **Waiting**, **Emergency**, and **Completed**, with filters for **All**, **Emergency**, **Waiting**, and **Completed**.
- **Search & wait time**: Search queue items by token number, patient ID, or name; waiting time (`X min`) is shown beside each patient.
- **Queue controls**: **Call next**, **Start consultation**, **Complete**, and **Skip** with a required reason (min 3 characters, uses `NO_SHOW` transition).
- **Summary card & editing**: Shows `Problem`, `Duration`, `Allergies`, and `Medicines` at a glance, **Changed since last visit** highlight, patient's original words alongside English translation (marked **unverified**), and inline editing before **Verify and save**.
- **Notes, prescription & history**: Type doctor notes and prescription, print a clean visit summary, and view all earlier verified visits in a newest-first vertical timeline.
- **Record check**: **Check record** button verifies the encrypted record against the on-chain Merkle root and displays `Unchanged`, `Changed`, `Waiting`, or `Unavailable`.

### Voice and Languages
- Supports **English (`en`)**, **Tamil (`ta`)**, **Malayalam (`ml`)**, and **Hindi (`hi`)** with bundled **Noto Sans** fonts for all four scripts.
- Uses **Bhashini** (Dhruva inference API) on the backend when configured for speech-to-text, text-to-speech, and translation into English.
- Converts spoken number words and native digits into ASCII digits in all four languages.
- After voice input, shows what was heard in an editable box with **Correct** and **Try again** before moving on.
- Includes **Repeat question** and **Slower voice** (`0.78×` playback speed) controls.
- Switching language keeps answers already entered. An automated test (`packages/shared/src/locales.test.ts`) fails if any translation key is missing or leaks Latin letters into non-English UI strings.

*Partly working:* Real-device microphone accuracy and OS speech voices depend on the browser/device; when Bhashini is unavailable or browser voices are missing, the kiosk keeps the text in the chosen language and falls back to touch.

### Emergency Alerts
- Uses editable fixed keyword rules in `packages/shared/src/symptomRules.json` (no AI judgment).
- Covers everyday phrases in all four languages for: chest pain, breathing difficulty, fainting/fits, heavy bleeding, sudden weakness/slurred speech, severe allergic reaction, poisoning/snake bite/overdose, and serious injury.
- Handles negatives (such as *"no chest pain"*) and uncertain phrases (prompts a Yes/No confirmation; if Yes or still unclear, raises the alert).
- Creates/updates an emergency token immediately — even before check-in is complete.
- Kiosk shows *"Please tell hospital staff now."* in the patient's language. Doctor desk shows a red banner with an icon and `EMERGENCY` label, patient ID, trigger words, repeating sound until **Acknowledge**, and **See now** to move the patient to the top of the queue.

### Blockchain
- Solidity smart contract `OPQueueAudit.sol` (`packages/contracts/contracts/OPQueueAudit.sol`) stores only `bytes32` batch IDs, `bytes32` Merkle roots, timestamps, and submitter address.
- Anchoring worker (`apps/api/src/blockchain/anchorWorker.ts`) batches pending hashes into a sorted-pair **keccak256** Merkle tree and submits them via ethers.js v6.
- If the chain is unreachable, the queue keeps working and anchors stay `PENDING` for retry without double-anchoring.

---

## 4. Planned Features (Not Built Yet)

The following items are **Planned** and do **not** exist in the current codebase:

- **One patient ID across hospitals** (currently card IDs are scoped to one hospital).
- **PIN and consent for another hospital** to request records.
- **Verified medical shop (pharmacy) login**.
- **Prescription supply tracking** (dispensed vs. pending medicines).
- **Blockchain check of prescriptions** as standalone pharmacy-verified commitments.
- **Medicine instructions by voice** for patients after consultation.
- **Automated allergy warning** cross-checking prescribed medicines against recorded allergies.

---

## 5. Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | npm workspaces (`apps/*`, `packages/*`) |
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS, TanStack Query, `lucide-react`, bundled `@fontsource/noto-sans*` |
| Backend | Node.js, Express, TypeScript, Zod validation, `argon2` hashing, JWT in `httpOnly` cookies, Socket.IO |
| Database | PostgreSQL 16 (Docker Compose locally), Prisma ORM |
| Voice & Translation | Bhashini Dhruva API (backend-only), browser Web Speech API fallback, touch fallback |
| QR Codes | `qrcode` (generation), `html5-qrcode` (camera / image scan) |
| Smart Contract | Solidity `^0.8.20`, OpenZeppelin `AccessControl`, Hardhat, ethers.js v6 |
| Testing | Vitest, Supertest, Hardhat/Chai, Playwright |

---

## 6. Architecture and Technical Workflow

### System Architecture

```mermaid
flowchart LR
  P["Patient Kiosk (/kiosk)"] -->|HTTPS JSON| API["Express API (/api)"]
  D["Doctor Desk (/doctor)"] -->|HTTPS + Cookie| API
  D <-->|WebSocket| API
  API --> DB[("PostgreSQL 16\n(encrypted envelopes)")]
  API -->|ASR / TTS / Translate| BH["Bhashini API\n(optional, server-only)"]
  API -->|Anchor & Verify\nMerkle roots only| BC["OPQueueAudit.sol\n(Hardhat / EVM chain)"]
  P -.->|Planned| PH["Verified Medical Shop\n(Planned)"]
```

### Patient-to-Doctor Sequence

```mermaid
sequenceDiagram
  actor Patient
  participant Kiosk as Kiosk (/kiosk)
  participant API as Express API
  participant DB as PostgreSQL
  participant Chain as OPQueueAudit.sol
  actor Doctor

  Patient->>Kiosk: Choose language (en/ta/ml/hi)
  Patient->>Kiosk: Create or scan ID card + birth year
  Kiosk->>API: POST /api/one/kiosk/card
  API->>DB: Create/load encrypted hospital_card + kiosk_draft
  API-->>Kiosk: Random session key, 24-hex code, last visit date
  Patient->>Kiosk: Give consent + speak or tap answers
  Kiosk->>API: POST /api/one/kiosk/progress
  API->>DB: Save encrypted draft, detect emergencies, issue OP token
  API-->>Kiosk: Token number, QR, ahead count, wait range
  Doctor->>API: POST /api/auth/login (/doctor/login)
  Doctor->>API: Call next, Start, Edit, Notes & Prescription, Verify and save
  API->>DB: Append visit_entries + verified_records + salted private_commitments
  API->>Chain: Anchor Merkle root batch (async worker)
  Doctor->>API: Click "Check record"
  API->>Chain: getAnchor(batchId)
  API-->>Doctor: Unchanged / Changed / Waiting / Unavailable
```

### Emergency Alert Flow

```mermaid
flowchart TD
  A["Patient speaks or taps symptoms"] --> B["Fixed rules check\n(symptomRules.json)"]
  B --> C{"Match found?"}
  C -->|No| D["Continue normal check-in"]
  C -->|Yes, negated e.g. 'no chest pain'| D
  C -->|Uncertain phrase| E["Ask Yes/No confirmation"]
  E -->|No| D
  E -->|Yes or still unclear| F["Raise emergency alert immediately"]
  C -->|Yes, confirmed phrase| F
  F --> G["API issues/updates token before check-in ends"]
  G --> H["Kiosk: 'Please tell hospital staff now.'"]
  G --> I["Doctor banner: EMERGENCY + icon + ID + trigger words"]
  I --> J["Repeating sound until Acknowledge"]
  I --> K["See now moves patient to top of queue"]
```

### Record Sealing and "Check Record" Flow

```mermaid
flowchart LR
  V["Doctor clicks Verify and save"] --> E["Encrypt chart into visit_entries.envelope"]
  E --> S["Generate random 32-byte salt"]
  S --> H["hash = keccak256(['ONE-1', salt, envelope])"]
  H --> P["Store hash in private_commitments"]
  P --> M["Build sorted-pair Merkle tree"]
  M --> A["anchorBatch(batchId, root) on OPQueueAudit.sol"]
  C["Doctor clicks Check record"] --> R["Recompute hash from salt + envelope"]
  R --> MP["Verify Merkle proof to root"]
  MP --> O["Compare with getAnchor(batchId) on-chain"]
  O --> OUT["Show: Unchanged / Changed / Waiting / Unavailable"]
```

### Main Database Tables and Relationships

```mermaid
erDiagram
  hospitals ||--o{ departments : has
  hospitals ||--o{ users : employs
  departments ||--o{ doctor_assignments : assigns
  users ||--o{ doctor_assignments : has
  users ||--o{ sessions : owns
  departments ||--o{ op_tokens : issues
  users ||--o{ op_tokens : requests
  hospital_cards ||--o{ kiosk_drafts : opens
  hospital_cards ||--o{ verified_records : links
  op_tokens ||--o| kiosk_drafts : attaches
  op_tokens ||--o{ visit_entries : records
  visit_entries ||--o| verified_records : indexes
  visit_entries ||--o| private_commitments : hashes
  private_commitments ||--o| private_proofs : proves
  blockchain_anchors ||--o{ private_proofs : anchors
  op_tokens ||--o{ queue_events : logs
  blockchain_anchors ||--o{ queue_events : anchors
```

*(Note: `hospitals` currently scopes `hospital_cards` to a single hospital. Cross-hospital IDs and pharmacy tables are **Planned**.)*

---

## 7. User Guide

### Patient Flow (`/kiosk`)
1. Open `/` and tap **Patient Check-in**.
2. Choose **English**, **தமிழ்**, **മലയാളം**, or **हिन्दी**.
3. If you have an ID card, tap **Yes**, scan/upload the QR code, and enter your 4-digit birth year. If new, tap **No** and enter your name, birth year (using the number pad or voice), gender, and 10-digit mobile number.
4. Confirm your ID card (new patients can **Print** or **Download** the QR card).
5. Agree to share your details with the doctor.
6. Returning patients answer whether medicines, allergies, or illnesses changed. New patients use **Tell everything by voice** (tap the big microphone, speak freely, tap **Finished**) or switch to touch questions.
7. Answer any missing follow-up questions (for example, how many days you had fever).
8. Review your answers and tap **Confirm** to get your OP ticket, QR code, people ahead, and approximate wait time. You can **Print** or **Download** the ticket.
9. Tap **Finish** when done (or wait for automatic screen clearing after inactivity).

### Doctor Flow (`/doctor/login` → `/doctor`)
1. Open `/` and click **Doctor Login** in the top right (or go directly to `/doctor/login`).
2. Enter your assigned email/username and password (use the eye icon to show/hide password) and click **Sign in**.
3. Enable sound if you want repeating alerts for emergency patients.
4. Check **Today's counts** (`Waiting`, `Emergency`, `Completed`) and filter the queue (`All`, `Emergency`, `Waiting`, `Completed`) or search by token, ID, or name.
5. If a red **EMERGENCY** banner appears, review the trigger words, click **See now** to move the patient to the top, and click **Acknowledge** to stop the alarm.
6. Click **Call next**, then **Start consultation** (or **Skip** with a reason if the patient is absent).
7. Review the summary card, **Changed since last visit** badge, unverified original patient text, and earlier visit timeline. Edit any line if needed.
8. Type **Doctor notes** and **Prescription**, click **Verify and save**, and optionally click **Print summary**.
9. Click **Check record** to confirm the blockchain seal (`Unchanged`, `Changed`, `Waiting`, or `Unavailable`).
10. Click **Complete** when finished, and **Sign out** when leaving the desk.

---

## 8. Setup, Environment Variables, and Deployment

### Local Setup
Requirements: Node.js 20+, Docker Desktop (for PostgreSQL 16).

```bash
npm install
cp .env.example .env
# Fill in local secrets inside .env (never commit .env)
npm run dev
```

`npm run dev` starts PostgreSQL (Docker Compose), generates the Prisma client, applies migrations, seeds synthetic demo data, starts a local Hardhat chain, deploys `OPQueueAudit.sol`, and runs the Express API (`:4000`) and Vite web app (`:5173`).

- Home: `http://localhost:5173/`
- Patient kiosk: `http://localhost:5173/kiosk`
- Doctor login: `http://localhost:5173/doctor/login`

Useful commands:
```bash
npm run typecheck
npm run test -w @medichain/shared
npm run test -w @medichain/api
npm run build -w @medichain/web
npm run demo:reset
```

### Environment Variables (names only)

| Variable | Purpose |
|---|---|
| `POSTGRES_PASSWORD` | Local Docker PostgreSQL password |
| `DATABASE_URL` | Admin/migration PostgreSQL connection string |
| `APP_DATABASE_URL` | Least-privilege runtime PostgreSQL connection string |
| `JWT_SECRET` | Secret for signing short-lived access cookies |
| `JWT_REFRESH_SECRET` | Secret for signing refresh cookies |
| `CONSENT_KEY` | Secret used for HMAC lookups and envelope encryption |
| `COOKIE_DOMAIN` | Cookie domain (e.g., `localhost`) |
| `CORS_ORIGIN` | Allowed frontend origin |
| `QR_BASE_URL` | Base URL used when building token QR links |
| `CHAIN_RPC_URL` | EVM RPC endpoint |
| `CHAIN_ID` | EVM chain ID (`31337` for local Hardhat) |
| `CHAIN_NETWORK_NAME` | Network label shown in verification results |
| `EXPLORER_URL` | Optional block explorer URL |
| `AUDIT_CONTRACT_ADDRESS` | Deployed `OPQueueAudit` contract address |
| `AUDIT_DEPLOYMENT_BLOCK` | Optional contract deployment block |
| `ANCHOR_SIGNER_PRIVATE_KEY` | Backend-only wallet key that calls `anchorBatch` |
| `ANCHOR_INTERVAL_SECONDS` | Anchoring worker interval |
| `ANCHOR_BATCH_SIZE` | Max events/commitments per batch |
| `ANCHOR_CONFIRMATIONS` | Confirmations required before marking anchored |
| `VITE_API_URL` | API base URL for Vite dev proxy / frontend |
| `BHASHINI_USER_ID` | Optional ULCA user ID (pipeline discovery mode) |
| `BHASHINI_API_KEY` | Optional ULCA/Udyat API key |
| `BHASHINI_PIPELINE_ID` | Optional ULCA pipeline ID |
| `BHASHINI_INFERENCE_KEY` | Optional Dhruva direct inference key |
| `DEMO_DOCTOR_EMAIL` | Email used by `seed.ts` for the demo doctor |
| `DEMO_DOCTOR_PASSWORD` | Password hashed by `seed.ts` for the demo doctor |

### Vercel Deployment Notes
- The frontend (`apps/web`) builds cleanly to `apps/web/dist` via `npm run build -w @medichain/web`.
- The backend (`apps/api`) requires a persistent Node.js server, PostgreSQL 16, WebSockets (Socket.IO), and an RPC node (such as an EVM testnet). It cannot run purely on static hosting.
- When deploying the frontend on Vercel, host the API and Postgres on a persistent backend service, set `VITE_API_URL` and `CORS_ORIGIN` to match, and configure `DEMO_DOCTOR_EMAIL` / `DEMO_DOCTOR_PASSWORD` only in the backend environment variables.

---

## 9. Blockchain Verification

### What Is Stored On-Chain
- `batchId` (`bytes32` random identifier)
- `root` (`bytes32` Merkle root of hashed audit events and salted record commitments)
- `timestamp` (block timestamp)
- `submittedBy` (backend anchor wallet address)

### What Is Never Stored On-Chain
- Patient names, mobile numbers, birth years, ages, or gender
- Symptoms, notes, prescriptions, allergies, illnesses, or audio
- Hospital card codes or QR links

### How Checking Works
When the doctor clicks **Check record**, the backend:
1. Opens the sealed random `salt` for that visit entry.
2. Recomputes `keccak256(["ONE-1", salt, envelope])`.
3. Checks the stored Merkle proof against the anchored root.
4. Reads `getAnchor(batchId)` from `OPQueueAudit.sol` and compares roots.
5. Returns **Unchanged** (matches), **Changed** (mismatch), **Waiting** (not yet anchored), or **Unavailable** (chain unreachable).

---

## 10. Security, Privacy, Limitations, and Troubleshooting

- **Security & privacy**: Passwords use **argon2id**; sessions use `httpOnly`, `SameSite=Lax` cookies (`Secure` in production); all mutating API requests require the `X-MediChain-Request: 1` header and matching origin; doctor endpoints enforce role and department assignment server-side; kiosk drafts expire and are encrypted; QR codes carry only random opaque references.
- **Limitations**: Synthetic demo data only. Fixed keyword rules are not clinically approved and cannot replace medical triage. Free-form translation is marked **unverified** for the doctor to review. Local Hardhat chain resets wipe anchored roots on restart.
- **Troubleshooting**:
  - *`EPERM: operation not permitted, rename ... query_engine-windows.dll.node` on Windows*: Stop any lingering Node process, delete `node_modules/.prisma/client/query_engine-windows.dll.node.tmp*`, and run `npm run dev` again.
  - *Voice unavailable on kiosk*: Confirm `BHASHINI_INFERENCE_KEY` (or the 3 ULCA vars) is set on the backend, or use browser speech/touch mode.
  - *`Check record` says `Waiting`*: Wait for the anchor worker interval (`ANCHOR_INTERVAL_SECONDS`) to seal the pending commitment.
  - *Cannot sign in as doctor*: Ensure PostgreSQL is running and seeded, and verify `DEMO_DOCTOR_EMAIL` / `DEMO_DOCTOR_PASSWORD` in your backend `.env`.
