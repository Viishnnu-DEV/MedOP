# Architecture

## Simple Mode

The existing poster resolves hospital and department. `POST /api/simple/start` creates a guest principal, restricted session, numbered token and issuance event in the same transaction. With sharing enabled it appends two scoped consent grants and an encrypted first visit entry for the profile. Guest identity is not a permanent login. `GET /api/simple/ticket` reuses queue position and wait calculations. `POST /api/simple/end` revokes the guest session.

`POST /api/simple/answer` locks the ticket, checks active ownership and consent, and accepts one ordered answer or final submission. The first five use the original rules. Only later questions allow a skipped value. A repeated identical step is safe to retry. Socket.IO publishes only existing refresh hints after commit. Staff re-fetch through assignment-checked endpoints. The alert and summary polling fallback is four seconds; guest ticket polling is five seconds.

Submission creates one private commitment on the encrypted guest profile entry. The preimage is UTF-8 JSON of `["OP-FORM-1", salt, encryptedProfile, [[step, encryptedAnswer], ...]]` in numeric question order. The independent random 32-byte salt is encrypted with a distinct authenticated context. The existing private batch worker anchors the Keccak-256 commitment via a Merkle root. `GET /api/simple/verify/:id` rechecks doctor assignment, visit state and consent, recomputes the hash and uses the existing proof and chain verifier. Measurements, acknowledgement, order changes, doctor corrections and notes do not rewrite patient input. No new contract or schema migration is needed.

## Phase 6 · Visit exchange

`GET /api/exchange/:id` and `GET /api/exchange/:id/fhir` require ownership and current questionnaire permission for the hospital and exact profile. Today's active tickets and completed visits are eligible. This patient path does not extend the staff access window. `POST` writes an encrypted `ayush` response or `sandbox` link decision after a revision check and token lock. The staff operation schema excludes both. AYUSH input also requires care-team permission and a waiting or called ticket. The assigned doctor can verify or correct individual items in consultation. No new queue transitions or blockchain payloads.

The exporter creates a collection Bundle with fresh UUIDs and internal `urn:uuid:` references. Patient and ambulatory Encounter are always present. QuestionnaireResponse preserves submitted answers. Observations carry reviewed values and the latest measurements with LOINC and UCUM codes. ClinicalImpression carries a saved assessment and follow-up. Source tags distinguish patient, hospital and doctor input. Absent fields are omitted. This is a general R4 demonstration, not an ABDM profile or national exchange integration.

`GET /api/admin/proof-summary` counts private commitments by recorded anchor state inside one hospital-scoped snapshot. This reports database status, not a fresh on-chain verification.

## Phase 5 private verification

`private_commitments` holds v4 commitments for two kinds of immutable records. A scan commits to the encrypted metadata and original encrypted bytes. A signed note commits to the encrypted note digest and encrypted signature envelope. The worker also imports pre-Phase-5 scans in small batches. Private batches are scoped to a hospital, reserved under a transaction-scoped advisory lock and processed through the existing sorted-pair Merkle and confirmation/retry pipeline. The immutable sibling paths live in `private_proofs`. Queue v1, consent v2 and order-adjustment v3 serializers remain independent. No contract change.

`GET /api/documents/:tokenId/:id/proof` recomputes the stored scan commitment after checking document access. `GET /api/wallet/notes/:tokenId` checks the latest saved note during consultation, validates the linked signer's EIP-712 signature and separately checks the Merkle path and contract. Verification is server-mediated. It does not authenticate an arbitrary external file or certify medical accuracy.

Wallet actions use a one-use, two-minute challenge bound to action, origin, chain and server-side account context for authenticated actions. `POST /api/wallet/{link,login,notes/:tokenId}/challenge` prepares typed data; POST to the corresponding action consumes it. A link needs the account password. Only active patients without TOTP may log in by wallet. Doctor signatures require current assignment, permission, authorship, an active consultation and the same saved note at submission. Signing is optional.

## Phase 4 documents and extraction

`POST /api/documents/:tokenId?kind=…` accepts a raw `image/png` or `image/jpeg` body of at most 2 MB. `GET`, `GET /:id`, `POST /:id/extract` and `POST /:id/review` follow. Every route takes a `tokenId` (never a document id alone), locks the token with `FOR SHARE` in the same order as the state machine, then calls `requireConsent` in that transaction: `DOCUMENTS` for the patient or assigned doctor, plus `CARE_TEAM` for staff, plus `EXTRACTION` for text reading. Only `PATIENT` may upload or extract and only `DOCTOR` may review.

Uploads are validated by decoding with `sharp` (12-megapixel cap, `failOn: 'warning'`). Original bytes and kind are stored in separate AES-256-GCM envelopes (`file`, `file-meta`) with domain-separated AAD. Uploads lock the token for update before counting the six-file limit. Previews are rotated, capped at 1600px and re-encoded to JPEG on read. `visit_documents` and `document_entries` are append-only via the existing immutable trigger; a unique constraint permits one doctor confirmation per extracted field.

Extraction runs through an `ExtractionAdapter`. The bundled synthetic samples use fixed SHA-256 matches and simulated results. Other scans use a fresh Tesseract.js worker with packaged English model data, no network fetch or disk cache, a single concurrent job and a 20-second recognition timeout. Only the first 20 lines are considered. Lines below 60/100 engine confidence or over 400 characters are left blank. Scores are engine heuristics, not medical certainty. Consent is rechecked before storing encrypted results in `document_entries` field `-1`. Doctors append verified values as fields `0…n`.

The preview returned to the browser is the re-encoded JPEG. Field outlines are drawn client-side from normalised `[x, y, w, h]` regions. Document contents never enter queue events or receipts. Phase 5 batches encrypted-record commitments separately.

## Phase 3 staff workspaces

`GET /api/visits/:departmentId/:number?date=YYYY-MM-DD` resolves an active token for today in the staff member's hospital. `POST` at the same URL accepts one revision-checked action (`vitals`, `move`, `verify`, `notes`). Both routes require today's UTC service date, department assignment and current questionnaire and care-team grants. Writes lock the token before the consent check. A nurse receives measurements and movement history, not the doctor's notes or full intake. Doctors can verify individual items and write notes only in consultation. The view folds encrypted, immutable visit entries over the original intake. Completion reuses the queue state machine; consent remains optional for the ordinary queue.

Queue ordering uses `escalated_at ASC NULLS LAST, sequence ASC`. A manual adjustment, private reason and `ORDER_ADJUSTED` event commit together. The v3 event uses the existing non-identifying projection and Merkle worker. No change to v1 queue or v2 consent serialization. Staff and display queues, call-next, direct call guards, notifications, hold eligibility and position use the same waiting order. No automatic priority.

## Phase 2 intake

`GET /api/intake/visits/:id` returns a step count, token number and warning flag. `POST` accepts `{step,value}`. Both require today's active owned token and current INTAKE and CARE_TEAM grants in the same transaction. The patient lock serializes submissions and withdrawal. `(token_id,step)` is unique. Answer rows are insert-only. No draft answers are returned to the browser on resume.

`GET /api/intake/alerts` filters by hospital, current assignment, active visit and both consents. The nurse and doctor desks poll every four seconds. A matching answer is itself the durable alert; `POST /api/intake/alerts/:id/acknowledge` checks current access and appends a single acknowledgement. The server derives elapsed time and reminder number from timestamps. Open consoles re-announce each new 90-second interval. A disconnected or throttled browser can miss reminders. No delivery guarantee, push service or automatic escalation. These private records are not queue transitions, public receipts or blockchain events.

## Phase 1 permissions

`modules/consent` uses a patient row lock to serialize competing changes across a patient's profiles. The latest event per purpose in a hospital/profile scope determines access. The client submits the last observed revision; stale changes receive 409. SQL protects history from updates and deletions. The restricted runtime role has only SELECT and INSERT on `consent_records`.

`requireConsent` resolves an active token for today, verifies ownership or hospital and assignment, and checks the purpose against current decisions. Staff additionally require care-team access. Text extraction also requires storage. Protected operations must call the guard in their own transaction; the check endpoint is informational only. Queue events and token issuance do not depend on optional grants.

`nurse_assignments` is distinct from doctor assignments. Nurses receive authorized refresh hints and poll an assigned department's number-only queue every ten seconds. They have no standard staff token detail, report, modification, admin or audit privileges.

The worker reserves pending encrypted decisions under a PostgreSQL transaction advisory lock. It selects one hospital at a time, writes immutable proofs separately and submits the batch through the existing retry path. `POST /api/consents/verify` accepts hospital, profile and revision; the patient ID comes from authentication. Verification checks the stored envelope, recomputes the proof and reads the configured contract. Queue audit views and counters cover queue batches only.

## V2 extensions

`modules/queue/extensions.ts` adds role-scoped operations around the token row. The owner/dependent composite foreign key and PostgreSQL 16 partial unique index enforce active visit identity. Arrival, hold and note/assistance actions lock the token, preserve sequence and state, and append a canonical event. They use the same sorted-pair tree and verification path as status transitions. Public receipts project selected proof facts from that verifier.

The notification feed is written alongside queue updates. `NotificationProvider` has a no-op demo adapter. A real provider needs durable post-commit dispatch, deduplication, consent and delivery monitoring. Authenticated sockets invalidate queries. Public displays use refresh-only server-sent events plus 10-second reads.

Analytics group the last 30 UTC service dates by issuance hour. Wait is issuance to first call; error is the absolute difference from the initial estimate. No-show rates use current status. Feedback averages are weighted by response counts. Charts and the 3D scene are separate chunks. Theme follows the OS until explicitly selected. Localization keys fall back to English.

The browser uses a same-origin `/api` proxy and secure cookie sessions. Public registration only produces patients. API handlers validate Zod input and enforce role, hospital scope, patient ownership or doctor assignment before returning data. Refresh credentials are rotated, represented in PostgreSQL by a digest and revoked on logout. Changing staff permissions affects existing sessions because each request reloads the current user.

## Operational path

Issuance locks and increments the department/date counter, inserts the token and inserts its first hashed event in one transaction. Constraints reject duplicate numbers, sequences and overlapping active visits. Call-next selects the lowest waiting sequence with `FOR UPDATE SKIP LOCKED`. Explicit transitions lock the token row, check the state machine, persist the change and append its event together. A database trigger protects event history. Socket.IO sends refetch notifications only after commit. Ten-second polling covers disconnects and changes farther up a queue.

Wait estimates multiply the number ahead by recent consultation durations (or the department default). The interface presents a rounded range and sample-based confidence, not an appointment time.

## Audit path

The hash input has an explicit version, ordered fields, random token and department references, and UTC timestamps with milliseconds. Its UTF-8 encoding is hashed with keccak256. Neither free text nor patient, actor or sequential token identifiers enter this input.

The worker reserves pending events in a transaction, stores sorted-pair Merkle proofs and a random batch ID, then releases the database locks before calling RPC. An odd unpaired node is promoted. A claim deadline permits another worker to recover after a crash. Retries first read the existing commitment, wait for pending transactions and back off on RPC failures. The contract rejects duplicate IDs. Events become anchored only after confirmation; a failed RPC does not roll back a visit.

Verification recomputes the event hash and proof root before checking `getAnchor`. `MISMATCH` means **Flagged for investigation**; absence of confirmation and inability to reach the chain are separate outcomes. Local chain results display the transaction hash and network directly.

## Deployment boundary

Only the backend communicates with the contract. The local launcher uses unlocked Hardhat development account zero on loopback. For a supported testnet, configure RPC, chain ID, address, confirmations and a backend signer separately; verify network status before use. Testnet tokens have no monetary value. Production ownership should be a multisig and requires independent contract review.
