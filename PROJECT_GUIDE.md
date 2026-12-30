# MEDRECALL · MediChain OP — complete project and workflow guide

**A Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System.**

MediChain OP gives patients a digital place in a hospital outpatient queue. Reception staff issue and verify tickets, clinicians call patients, and auditors check the recorded history. PostgreSQL runs the queue. A blockchain commitment lets auditors check whether a recorded event matches an earlier batch. It does not make the queue faster.

This is a **synthetic-data proof of concept**. Use invented details only. Optional encrypted intake stores synthetic medical records. Five demo screening questions can alert assigned staff. Bundled synthetic documents use deterministic mock results. Other scans use local English OCR; extracted values stay unverified until a doctor confirms them. The rules are not clinically approved and do not determine queue order, diagnoses or treatment. Patients do not need a wallet.

## Project overview

**Simple Mode is the default.** Start at `/` or a department poster for guest access, `/kiosk` for a shared device or `/login` for staff. See [Simple Mode from check-in to verification](docs/DEMO.md#simple-mode). The account-based workspaces, optional tools and historical screenshots described below are available through **Advanced**.

**Purpose:** give a patient one place to request a hospital outpatient visit, follow the queue, share optional information with assigned staff and obtain a visit summary. The hospital can operate the queue even when the blockchain is unavailable. Later, an auditor can independently compare recorded event commitments with the configured contract.

**Two ways to use this guide:** for a presentation, start with [the complete visit](#2-complete-a-visit) and follow one ticket through every handoff. For development, start with [installation](#1-install-and-start), then see the architecture, database, API and test sections. All steps work from the written instructions; linked screenshots and source files are supplementary.

| Project layer | What it adds | Example result |
|---|---|---|
| MediChain OP | Outpatient tickets, queue actions, QR verification and audit commitments | A patient can track `GM-014`; an auditor can check its completion event |
| Ticket × Ledger | Dependents, holds, notices, public display, reports, receipts and accessibility | A parent can request a child's ticket; the public screen shows numbers |
| MEDRECALL 1 | Hospital/profile permissions and assigned nurse access | A grant for Myself does not grant access for a dependent |
| MEDRECALL 2 | Resumable intake, body area, pain score and explicit screening answers | An answer can alert assigned staff without moving the ticket |
| MEDRECALL 3 | Vitals, reasoned manual movement, doctor review and notes | A correction retains the original value |
| MEDRECALL 4 | Encrypted scans, local optical character recognition (OCR) and review | Printed text is proposed for confirmation |
| MEDRECALL 5 | Document integrity, typed doctor signatures and optional wallet login | A private proof can be checked during a visit |
| MEDRECALL 6 | AYUSH history, visit summary, simulated ABHA and FHIR R4 export | The owner downloads a JSON record for one visit |

**Scope:** the system manages an outpatient queue, not appointments at guaranteed times. A ticket is a place in a line, not a transferable asset. The system does not diagnose, prescribe, make emergency decisions, collect payments or connect to a national health registry.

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

**Workflow shortcuts:** [Patient access](#patient-access-and-visit-preparation) · [Clinical handoff](#clinical-handoff) · [Scans](#private-scans-and-text-review) · [Wallet and proofs](#wallet-and-private-verification) · [Export](#completed-visit-and-export) · [Exceptions](#alternate-paths-and-exceptions) · [Role boundaries](#who-can-do-what)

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

```mermaid
flowchart TD
  A[Patient signs in] --> B[Choose profile and department]
  R[Reception looks up or registers walk-in] --> C[Issue ticket]
  B --> C
  C --> D[Live queue and QR]
  D --> E{Share optional visit information?}
  E -->|Yes| F[Check permissions and collect answers or scans]
  E -->|No| G[Reception checks ticket and records arrival]
  F --> G
  F -->|Explicit screening answer| H[Assigned staff review alert]
  G --> I[Nurse records permitted measurements]
  H --> I
  G --> J[Doctor calls next and starts visit]
  I --> J
  J --> K[Review permitted data and save notes]
  K --> L[Optional signature and proof check]
  L --> M[Complete visit]
  J --> M
  M --> N[Patient feedback and public audit receipt]
  M --> O[Owner summary and consent-gated FHIR download]
  M --> P[Worker batches completion event]
  P --> Q[Auditor verifies proof against contract]
```

The diagram shows a typical handoff. Reception arrival, nurse measurements, the clinical forms and signing are optional for the queue. Anchoring runs throughout the visit; staff do not have to wait for a confirmation to call a patient.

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

### Patient access and visit preparation

For the **full clinical demonstration**, repeat the core visit above but perform the steps below before the doctor completes it. Keep the **same ticket number** across patient, reception, nurse and doctor sessions.

1. **Enter the application.** On the host computer open [Sign in](http://localhost:5173/login) or [Create patient account](http://localhost:5173/register). A new user receives the patient role, never a staff role. A returning patient uses their credentials or an already linked patient wallet. A phone needs a reachable, configured app origin; the computer's `localhost` URL will not work on the phone.
2. **Choose who is visiting.** Use **My desk** for yourself or create an owned dependent with a fictional nickname. The account holder acts for that profile. A dependent does not receive a separate login. Check the selected profile again before submitting.
3. **Choose permissions.** Open **Manage permissions**, select DemoCare Hospital and the same profile. For the complete demonstration grant the four permissions below. A queue-only visitor can skip them.
4. **Request the ticket.** Choose **General Medicine → Request token**. If arriving from a department poster, confirm the preselected destination. Use **Your tokens** to resume an existing visit instead of requesting a duplicate. A ticket number is unique within its department and service date, not a permanent patient identifier.
5. **Open Visit questionnaire.** Answer the screening questions, select a body area using the map or list, enter pain on the 0–10 scale, then provide fictional complaint, history, medicines and allergies. Reload to resume saved progress. Browser dictation, where available, is optional; read the transcript before saving.
6. **Optional AYUSH history.** While waiting or called, open **AYUSH & FHIR export**. Select `Siddha`, enter `Demo practice`, `Demo product K` and `17 days`, then **Save AYUSH details**. Submit once per visit. A doctor can review individual values later. This records what the patient reports, not a recommendation.
7. **Optional scans.** Follow [the upload steps](#private-scans-and-text-review). Return to the live ticket, enable browser alerts if desired and watch the last-updated time. Keep the QR available for reception.

| Permission | What it enables | What to check when withdrawn |
|---|---|---|
| Visit questionnaire | Saved intake with care-team permission; owner summary and export | New questionnaire access and owner export are blocked |
| Care team access | Assigned clinical review, screening and new AYUSH submission with the questionnaire grant | Staff access closes; the owner can still export with current questionnaire permission |
| Document storage | Save and access permitted scans | Scan access is blocked |
| Read text from documents | Extraction and access to extracted values with storage permission | Extracted text is unavailable; storage alone is not OCR consent |

To test withdrawal, change one decision, refresh the affected screen and inspect **Manage permissions → history**. Grant and withdrawal are separate historical records. After anchoring, **Verify record** can confirm both. A valid old grant is not evidence of current permission. Withdrawal does not erase earlier downloads.

### Clinical handoff

| Step | Who and where | Input or action | Expected result |
|---|---|---|---|
| 1 | Patient → questionnaire | Use the fictional test answer **Yes** to chest pain, **No** to the other screening questions | The patient sees “Please tell hospital staff now. Do not wait for your token.” Assigned staff see an alert. The line stays in the same order. |
| 2 | Nurse or doctor → alerts | Acknowledge the alert once | Both desks can see the response time. An unanswered alert can show a reminder after 90 seconds on a subsequent poll. |
| 3 | Reception → General Medicine | Search by token, scan the QR or paste the reference, follow the separate identity procedure, mark arrived | Arrival is visible to staff. Status remains `WAITING` if nobody has called the ticket. |
| 4 | Nurse → **Vitals & escalation** | Enter pulse `70` and temperature `36.7`; leave unmeasured fields blank | Saved values show `70 bpm` and `36.7 °C`. Supply both blood pressure fields together if recording blood pressure. |
| 5 | Doctor → assigned queue | **Call next**, check the called number, then **Start consultation** | The patient sees `CALLED`, then `IN_CONSULTATION`. Only review the matching visit. |
| 6 | Doctor → **Review visit** | Review alerts, allergies, responses and vitals. Change Products to `Reviewed product K` and choose **Verify** on that row | A doctor-verified value appears alongside the original `Demo product K`. |
| 7 | Doctor → notes | Enter `Synthetic assessment` and `Synthetic follow-up`, then **Save notes** | The saved visit includes those entries. Review scans and optionally sign before completing. |
| 8 | Doctor → **Complete consultation** | Confirm completion after private checks | The status is `COMPLETED`. Active clinical access closes. The patient can return to the completed ticket. |

**Screening logic:** the five structured questions cover chest pain, face drooping, arm weakness, speech difficulty and severe breathlessness. The demonstration rules use explicit answers, not free text, OCR, pain scores or measured values. Staff acknowledgement records a response; it does not change the patient's position or make a diagnosis.

**Provenance:** `Patient Reported` means the patient supplied the information. `Hospital Recorded` identifies staff measurements. `AI Extracted` is a proposed reading from a document. `Doctor Verified` records an explicit review action. Verification of an individual value, a wallet signature on saved notes and a blockchain integrity check are three different operations.

### Private scans and text review

1. On an active ticket, open **Private scans**, choose **Lab report**, select [the printed synthetic image](docs/screens/printed-sample.jpg) and **Save scan**. Alternatively, make a white image containing large printed text of your choice. The limit is six single-page PNG/JPEG scans per visit, each at most 2 MiB and 12 megapixels. A PDF or corrupt image is unsuitable.
2. Open the reprocessed preview. Select **Read text from this scan**. For the linked image compare the result with `Synthetic Lab Report`, `Demo Sample 4728` and `Collection time 09:15`. A different printed image should yield its own text; recognition can be wrong.
3. New images use a local Tesseract.js worker with packaged English data. The first 20 lines are considered. Lines below 60/100 confidence or above 400 characters are left blank for review. A busy reader or timeout may require a retry. The three built-in prescription, lab and discharge samples use fixed mock outputs identified by their file fingerprints.
4. During consultation the assigned doctor opens **Review visit → Scans & documents**, compares the preview with the extracted text, edits if needed and selects **Verify** for the field. One doctor review per field preserves the original extraction. Patients cannot verify their own results. Nurses cannot open scans.

### Wallet and private verification

These optional steps need a compatible injected EVM wallet on the configured origin and local chain `31337`. Use separate disposable test accounts. Do not import the backend signer or use a funded wallet.

1. Patient or doctor opens **Profile & help**, enters the account password and chooses **Link demo wallet**. Confirm the challenge. A linked patient can sign out and try **Patient wallet sign-in**. Doctors keep their staff login. Unlinking invalidates existing sessions.
2. In an open consultation, the doctor saves the notes first, selects **Sign saved notes** and approves the EIP-712 typed challenge. It binds a digest to the action, origin, nonce and expiry. If the notes change, save and sign the new version separately.
3. Admin chooses **Run anchoring now**, or waits for the worker. The doctor selects **Check doctor signature** and **Verify document integrity**. The patient can use **Verify visit** on the active ticket. Open **Proof details** to compare roots before completion.
4. If the status is pending, wait for confirmation and check again. A signature authenticates a particular saved version; it does not validate the clinical accuracy of the text. Clinical contents, wallet login credentials and raw signatures are not published as patient data on the contract.

### Completed visit and export

Open **My desk → Your tokens → completed ticket**. Choose the output appropriate to the audience:

| Output | Who can access it | What it contains |
|---|---|---|
| Visit receipt | Anyone holding the opaque receipt link | Minimized queue timeline, hashes and verification results; no clinical notes or manual movement reason |
| AYUSH & FHIR export | Owner with current questionnaire permission | Private summary, original responses, corrections, measurements and saved notes |
| Feedback | Owner of the completed ticket | 1–5 queue rating and optional short permitted operational comment; administrators see aggregates |
| Batch report | Authorized auditor or administrator | Event hashes, proofs and verdicts for audit review |

**ABHA sandbox:** choose **Link demo ID** if desired. The application derives a fictional `DEMO-…` identifier for the hospital, account and profile. The link decision applies to this visit. No real ABHA number, OTP, government lookup or national identity matching is involved. Choose **Unlink demo ID** and export again to omit the identifier.

**FHIR R4** is a standard format for exchanging health information. Click **Download FHIR R4** and open `demo-visit.fhir.json` in a text editor. The file is a self-contained `Bundle` of type `collection`, with fresh UUID references. Check the following against the values entered above:

| Resource | Expected result |
|---|---|
| `Patient` | Optional sandbox identifier only when linked; no account name or contact details |
| `Encounter` | `finished` after completion; an active export reflects an ongoing visit |
| `QuestionnaireResponse` | Original submitted responses, including `Demo product K` |
| `Observation` | Reviewed `Reviewed product K` and available latest measurements such as pulse `70`, with appropriate units |
| `ClinicalImpression` | Saved assessment and follow-up text |

Resources without source data are omitted. Export is also available for today's active visit with permission. The file excludes scans, OCR results, queue operations, internal IDs, wallet details and blockchain proofs. Free text is included as entered. **The downloaded file is unencrypted.** Use invented data and remove local copies after the demonstration. This is a general R4 example, not an ABDM-certified exchange.

### Alternate paths and exceptions

| Scenario | Steps | Result |
|---|---|---|
| Walk-in without a ticket | Reception selects department → looks up a linked account by exact contact or hospital ID, or registers a synthetic walk-in → issues pass | The same queue and QR rules apply. An unlinked account can first self-request at that hospital. |
| Department poster | Reception prints poster → patient scans → signs in → confirms request | The poster points to a department; scanning alone does not create a ticket. |
| Lost or exposed QR | Patient selects **Replace QR code** → reception tests old then new reference | The previous reference is invalid. A ticket QR does not prove personal identity. |
| Patient running late | Eligible patient requests once → reception approves or rejects | Approval gives a ten-minute hold without changing sequence; a held head may delay the next call. |
| Manual order adjustment | Patient B requests first, A second → assigned nurse or doctor selects A → **Move ahead in queue** → records `Synthetic staff review` → confirms | A moves ahead of ordinary waiting tickets. Numbers stay unchanged. `ORDER_ADJUSTED` is audited; the encrypted reason is private. |
| Wrong call or absence | Staff choose correction or no-show with an operational reason | The corrected call returns to waiting; a no-show can return only if policy allows. |
| Cancelled visit | Patient cancels an owned waiting ticket with a reason | The ticket becomes terminal. A new request is subject to current issuance rules. |
| Doctor unavailable | Doctor pauses calls, posts a delay and later resumes | Patients and the public display can see the announcement. Issuance is configured separately. |
| Public waiting room | Staff open the department display, select full screen and optionally enable speech | The current and next five numbers are shown without names. Speech requires browser support. |
| Connection lost | Reopen the saved pass in the same tab; reconnect and refresh | An offline snapshot can show a QR, but cannot confirm live status or authorize changes. |
| Blockchain unavailable | Continue queue operations; admin checks network and retries after recovery | Events remain available for later anchoring. Do not describe an unavailable proof as verified. |

## 3. Use each workspace

### Who can do what

| Role | Primary workflow | Boundary |
|---|---|---|
| Patient | Request, track, consent, submit, retrieve and rate | Own account and owned dependent visits only |
| Receptionist | Register walk-ins, issue, verify, record arrival and manage exceptions | Hospital operations; no doctor verification |
| Nurse | Filter active numbers, acknowledge alerts, record vitals and justify movement | Assigned departments and permitted active visits; no document review or consultation completion |
| Doctor | Call, consult, review, correct, sign and complete | Assigned departments; private actions require applicable consent and visit state |
| Queue manager | Operate the department queue, configure rules and export reports | Operational status control does not confer clinical review rights |
| Administrator | Configure hospital and staff, review analytics and initiate anchoring | Administrative access does not grant private clinical record access |
| Auditor | Inspect minimized evidence and verify events or batches | No patient management or clinical content |

### Nurse

Choose an assigned department and filter **Waiting** or **Arrived**. Review alerts, acknowledge once, and open **Vitals & escalation** for the matching visit. Save only measured synthetic values. A filter does not change call order. If a simultaneous edit causes a conflict, reload the record before submitting another action.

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

1. **Administrator setup:** open **Configuration**, select the hospital, configure active departments, service hours, daily limits and issuance. Create staff with the correct role, assign nurses/doctors to departments, then check their selectors in separate sessions. Deactivate an unused account rather than repurposing its history.
2. **Manager operations:** select a department, set closed days or a holiday, choose the announcement and assistance settings, and check patient availability. Select a reporting date and export the daily CSV. Restore the department settings after a demonstration.
3. **Admin monitoring:** inspect daily activity and feedback. Check **Private record anchors** for aggregate pending, confirmed and failed commitment counts. These database counts do not perform a new contract read.
4. **Auditor review:** select an event, verify its hash, follow each sibling in the Merkle path and compare the calculated and contract roots. Verify the entire batch and print the report. Investigate discrepancies using the configured network, address and transaction history.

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
| `/documents/:id` | Patient scan upload, preview, text reading and document review status |
| `/verify-visit/:id` | Patient verification of permitted active-visit evidence |
| `/exchange/:id` | Owner summary, AYUSH details, sandbox link and FHIR download |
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
| `HospitalPatient` | Hospital-scoped patient link for reception lookup |
| `IntakeAnswer`, `IntakeAcknowledgement` | Saved questionnaire steps and staff responses to screening alerts |
| `ConsentProof` | Proof path for a recorded permission decision |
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

The application separates the original queue event format (v1), consent decisions (v2) and private document/signed-note commitments (v4). The steps below describe queue verification. Consent and private proofs use their own inputs and authorization, with the same root registry. No patient wallet is needed for server anchoring.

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

- The server checks role, hospital, assignment, profile ownership, current consent and visit status where applicable. A hidden button is not an access control. Clinical entries use authenticated AES-256-GCM encryption; corrections append a record rather than overwriting the source. Keep the encryption key separate from database backups.
- Patient QR codes, public screens, operational notes, logs, realtime messages and public chain submissions must not contain clinical text. An encrypted database record does not make an exported file or a shared screenshot private.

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

### Phase 6 verification — 29 December 2026

The recorded Phase 6 run at implementation commit `5bc984f` passed lint, strict type checking and **54 tests**: 42 API, five Playwright workflows, six contract tests and one shared test. The production web build passed with a large Three.js chunk warning. The browser workflow inspected the actual downloaded JSON for original and corrected values. Two generated bundles passed an R4 JSON schema check; terminology and national profiles were not validated.

The local demo used PostgreSQL and Hardhat. Browser signing tests used a simulated injected provider with real typed signatures. A physical wallet extension, browser dictation, external ABHA services and a public testnet were not verified. See the [screenshot gallery](docs/screens/README.md) and [project handover](PROJECT_STATUS.md).

### Earlier performance snapshot — 24 December 2026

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
| Clinical controls unavailable | Check the hospital, dependent, current permissions, service date, staff assignments and visit status. Complete private review before closing the consultation. |
| Scan text missing | Check both document permissions, image format, size and legibility. Retry a busy reader; inspect uncertain text manually. |
| Export unavailable or incomplete | Use the owner's account and current questionnaire permission. Check that the visit is eligible and that measurements, answers and notes were actually saved. |
| Live updates appear stale | Check connectivity, latest timestamp and polling; verify proxy support for WebSocket and SSE |
| First number is not GM-014 | The counter may have been used already. Reset only a disposable demo if exact numbering matters |
| Pending or unavailable verification | Inspect chain health, network, contract address, owner, confirmations and retry state |
| Previously confirmed proof no longer matches | Investigate chain restart or network/address changes before drawing conclusions |

### Beyond the local prototype

The launcher intentionally targets loopback PostgreSQL and Hardhat. For a separate environment, provision PostgreSQL 16, apply reviewed migrations with a migration identity, grant a separate least-privilege runtime login, and configure HTTPS, same-origin routing, WebSocket/SSE forwarding and restricted logs. Do not seed demo accounts there.

For persistent anchoring, confirm current testnet support, deploy the reviewed contract separately and verify network ID, registry address, owner, signer custody and confirmation depth. Preserve the network/registry mapping for existing batches. Changing RPC or contract does not migrate history. No public deployment is claimed.

Before real hospital use, obtain independent legal, privacy, security and smart-contract reviews, including applicable hospital governance and India's DPDP Act 2023 where relevant. Plan multisig ownership, secret recovery, monitoring, backups, incident response, provider consent and reliable notification dispatch. The demo notification adapter does not deliver external messages. This document is not legal advice or a compliance certification.

**Further references:** [README](README.md) · [Architecture](docs/ARCHITECTURE.md) · [Decisions](docs/DECISIONS.md) · [Privacy](docs/PRIVACY.md) · [Demo](docs/DEMO.md) · [Configuration placeholders](.env.example)
