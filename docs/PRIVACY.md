# Data boundaries and retention

## Simple Mode

Use synthetic names, ages and answers only. Guest check-in uses an opaque internal account with an inaccessible random password and a generated `.invalid` address. It creates no reusable hospital identity. Declining sharing creates a queue ticket without persisting the entered name or age. If granted, the encrypted profile and intake are available only through permitted visit operations. The nurse alert identifies the ticket and the positive answer, not the guest's name.

The server requires an HttpOnly cookie scoped to `/api/simple` plus a random tab key. The guest session expires after eight hours and access is bounded by the UTC service date. Mobile tab storage can hold the key, QR, screen index and warning flag to resume; do not use personal mode on shared devices. Kiosk mode holds the key and ticket only in memory. Use a dedicated kiosk browser profile, without other logged-in accounts. Clearing the kiosk removes local access independently of connectivity and attempts server revocation. It does not erase records staff may already be responding to.

The form salt, ciphertext, patient identifiers and clinical fields stay off-chain. A positive integrity check applies only to the submitted snapshot, not the truth of the answers. Dictation is optional and browser-dependent; browser vendors may process audio remotely. No voice or free-text input drives alert decisions.

## Phase 6 · Patient export and sandbox

AYUSH answers and per-visit sandbox link decisions use authenticated, encrypted visit entries. The optional `DEMO-` identifier is a keyed pseudonym scoped to hospital, account and dependent, never a real ABHA number. No government lookup, OTP, identity matching or cross-hospital linkage occurs. Unlinking excludes the identifier from future exports. The patient can export a completed visit only with current questionnaire consent. Care-team withdrawal blocks staff and new AYUSH submissions; the owner can still read their own saved record while questionnaire permission remains active.

Export JSON contains synthetic clinical text and is **not encrypted** once downloaded. It excludes internal IDs, wallet information, names and contacts from account records, raw scans, OCR results, movement reasons, QR references and proofs. User-entered free text is included verbatim; never enter real data. The API sets `private, no-store`; revocation cannot remove a downloaded copy. Local OCR reads synthetic image data in a short-lived worker; no cloud OCR endpoint is used.

## Phase 5 wallets and commitments

The API stores a keyed wallet lookup tag and encrypts doctor signature material. A signature can reveal a wallet address after decryption. The wallet sees the app origin and signing action; it receives an opaque digest for notes, never the notes or a patient identifier. Wallet providers may record metadata. Use separate synthetic accounts. Link and unlink require a password; no seed phrases or wallet private keys are collected. The prototype uses a domain-separated HMAC with the local JWT secret; changing that secret requires a migration for links and historical signer checks.

Document and signature commitments cover randomized encrypted records. The contract sees only random batch IDs and roots, plus ordinary transaction metadata such as the backend sender and timestamp. A pre-existing scan first committed during upgrade has evidence only from that point forward. Withdrawal restricts access, not past commitments. Public receipts omit private proofs.

## Phase 4 stored scans

Use fictional scans only. The server validates image format, not whether content is synthetic. Original bytes (including embedded metadata), type, extracted values, corrections and reviewer identity are encrypted. Approximate size, record links and timestamps remain observable. Only a re-encoded preview is returned. Access requires an active visit and document permission; assigned doctors also need care-team permission. Nurses cannot open scans. No document data enters queue payloads, realtime messages, public receipts or the blockchain.

Withdrawal blocks subsequent API access; open screens update on refresh or polling. Withdrawing text reading hides extracted values but preserves scan access. Withdrawal does not erase stored data or previously viewed copies. Append-only triggers prevent routine deletion; a controlled retention and purge process is still required before any real deployment.

## Phase 3 staff entries

The visit history uses authenticated encryption with a distinct `visit` context binding the row, token, revision and timestamp. Measurements, doctor edits, notes, staff identity and movement reasons are inside the envelope. Order adjustment timestamps, entry counts and links remain database metadata; a changed order is observable. Auditors see an order adjustment, not its reason. Clinical details are not included in public receipts or queue refresh messages. The staff dialog uses private no-store responses and clears its query cache on unmount. Closing the dialog does not delete the private history.

## Phase 2 synthetic clinical records

Use only invented examples. Answers, matched rule, source and rule version are encrypted with AES-256-GCM and a new nonce per answer. Acknowledging staff identity is encrypted separately. HKDF derives a domain-specific key from `CONSENT_KEY`; access to that secret exposes both datasets. The database still reveals visit linkage, step, timestamps and acknowledgement linkage, which can reveal which question triggered an alert. Protect backups and database access accordingly. No clinical payload is sent to the chain, QR, public receipt, socket, or application log.

Withdrawal blocks subsequent reads and writes, not information already displayed. Staff screens refresh on polling. The offline ticket does not contain answers. Demo data persists until the local database is reset; immutable history cannot be deleted by the runtime role. A real retention and erasure policy, independent keys and recovery plan are not implemented.

Voice is optional. The browser or OS may transmit audio or question text to a speech provider. The app saves only submitted text, never recordings. Use typing or the local sample adapter to avoid external speech processing. Do not use real data.

## Consent and local identifiers

Purpose, grant/withdrawal and policy version are encrypted using AES-256-GCM with a fresh 96-bit nonce and a separate backend key. The account, hospital, optional dependent, revision and timestamp remain relational metadata and are authenticated as associated data. A v2 hash commits to the randomized envelope and time. Only the batch root and random batch ID are submitted. For a one-event batch the root equals the envelope digest. Transaction timing, signer and batch membership can allow correlation. Following an explorer link discloses the transaction lookup to that provider.

Hospital lookup numbers are private off-chain identifiers for self visits. The same-tab visit draft stores account, hospital, department and optional dependent IDs in session storage. It is ignored on a different UTC day or account and cleared on successful issuance, reset or sign-out.

Permission history is visible only to its owner. Withdrawal denies subsequent authorization after commit; it does not erase earlier decisions. A browser must be online to change consent. Do not treat a cached display or prior permission check as authorization. Include encrypted histories and key recovery in any retention design. A key change requires a planned migration; the prototype does not rotate keys automatically.

## Additional v2 surfaces

- A dependent is an owner-scoped nickname. Use invented nicknames only. Notifications use fixed phrases and may appear on lock screens. No phone, push or email provider is connected. Public displays receive refresh hints over SSE and refetch only numbers, pause state and a controlled announcement. Optional speech reads the called number aloud.
- Department posters cannot issue tokens by themselves. A completed-visit receipt is a bearer link: anyone with it can correlate the random token reference, event types, timestamps, event hashes, proof validity and verdict. Treat it as sensitive. Do not retain URLs or request bodies in proxy logs.
- The service worker caches generic offline HTML only. A same-tab session storage snapshot includes the opaque QR image, token ID, number, date, last known status and timestamp. It is not a live authorization. Old screenshots and disconnected devices cannot be remotely erased. Reconnect and sign out before leaving a device. Avoid shared terminals for personal passes.
- Feedback is a rating and optional controlled phrase. Staff notes, assistance flags and holds remain operational; audit events commit event types and transitions, never nicknames, text or contacts. Small aggregate groups can still be revealing. Include notification rows, aliases, ratings, reports and backups in retention and deletion procedures.
- Authenticator keys are displayed at setup and encrypted in PostgreSQL. Protect the refresh secret, plan rotation and recovery, and revoke sessions after suspected compromise.

| Destination | Data |
|---|---|
| Operational PostgreSQL | Patient contact, password hashes, roles, assignments, token state and restricted reason text |
| QR symbol | Site URL with a random 32-byte opaque reference; PostgreSQL stores its SHA-256 digest and expiry |
| Authenticated realtime rooms | Token ID alone, or department ID and service date; clients refetch authorized details |
| Audit API | Non-identifying event type, transition, timestamps, hashes, proofs and batch metadata |
| Contract | Random batch ID, Merkle root, block timestamp and submitting address |
| Application QR log | Fixed event name and success/failure flag |

A QR code identifies a token, not a person. Verify identity per hospital procedure. Replacing a QR invalidates the previous reference. Keep clinical information out of operational queue fields. Public/shared queue views use token numbers, never names.

Off-chain identifying data is deletable or anonymizable under an operator-defined retention policy. A real deployment must specify retention intervals, authenticated deletion procedures, backup expiry and handling of restricted reason text. Preserve append-only event integrity; delete or anonymize contact details separately from the random references used for verification. The prototype does not automate a statutory retention policy.

On-chain commitments are permanent on a persistent network. They contain no patient data. Do not publish identifying links, sensitive metadata, the raw QR references, signed cookies, request bodies, or signing keys in logs. Configure any production reverse proxy, monitoring and database diagnostics accordingly; the local Hardhat wrapper suppresses its development-key banner.
