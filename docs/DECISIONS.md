# Decisions

- Phase 2 requires both questionnaire and care-team permission before screening so a patient cannot submit a warning that staff are forbidden to see at submission. Neither is required to queue. Revoking either hides the corresponding alerts. Each saved answer is final for this demo visit.
- Screening v1 evaluates five explicit booleans only: chest pain, FAST face/arm/speech signs, and severe breathlessness. A positive answer is a separate alert. Input from speech, free text, body area and pain score never decides urgency. Preserve the exact rule and source in the encrypted record. Do not reinterpret old answers or change FIFO order.
- Use server timestamps and repeat reminders on open staff consoles instead of sending clinical information over sockets. This is a demo, not a monitored emergency system. Staff queue escalation is a separate phase.

- Consent stays separate from `queue_events`: decisions can precede token issuance. An encrypted `ConsentRecord` is the append-only v2 event. Use hospital-specific, consent-only batches and immutable `consent_proofs` so public receipts and v1 serialization stay independent.
- Calculate wait from issuance to first call, including any holds. Compare predicted and observed means only on paired samples. Weight totals by sample count rather than averaging hourly averages.
- Assign a random hospital-specific lookup number on first self issuance, separate from FIFO numbering. Never copy this identifier into a receipt, QR or event.
- Permissions start denied per hospital and owned profile. Serialize changes and authorization against the patient row, require the current revision, and allow withdrawal at inactive hospitals. Queue access stays independent of optional consent.
- Nurses use explicit assignments and a minimal read-only projection. Generic staff access checks use allow-lists to avoid granting hospital-wide access to new roles. No automatic escalation or queue changes.

- Show today's active tickets above the request form, using the existing owner-scoped history and UTC service date. Keep the complete history below. Use a local SVG campus and interactive sample token on the landing page; load the 3D chain in the privacy section where its purpose is explained. Keep optional authenticator input behind a native keyboard-accessible disclosure.

- Use a per-tab session snapshot rather than persistent browser storage for offline QR data. This prioritizes privacy on shared devices over recovery after closing a tab. The offline page is read-only; receipt and API responses never enter the offline cache.
- Use native SVG, CSS, meters and system font stacks to limit downloads. Keep the heavier 3D scene, scanner and chart modules split. Screenshots use isolated fixture data with QR images blurred; Playwright checks layout widths and axe checks rendered styles. These are regression checks, not a conformance certification.

- Use one shared TypeScript package for the role, token status and event type vocabularies. The server and browser workspaces both depend on it.
- Bind the local development PostgreSQL port to loopback. Compose reads the database password from the environment.
- Service dates and configured service hours use UTC throughout the prototype. The seed initializes today's GM counter only if absent so reseeding never reuses a number.
- Administrative delete deactivates a hospital, department or staff account to preserve history. Each staff account can manage existing records only within its hospital. Department service hours map UTC weekday numbers (Sunday = 0) to a start/end `HH:mm` pair; an empty map means unrestricted hours.
- Use the npm-pinned Solidity compiler for reproducible local builds. Local RPC binds to loopback; the node wrapper suppresses Hardhat's account/key banner. Local deployment uses unlocked development account zero.
- Promote an odd unpaired Merkle node unchanged. Keep each batch within one hospital so authorizing a batch verification never exposes another hospital's events. Reserve leaves in a database transaction before performing any RPC operation.
- V2 profiles store only an owner and alias. PostgreSQL NULLS NOT DISTINCT preserves one active self token and allows one per dependent. One hold can be requested by either of the first two waiting tokens or a called token. Approval protects that token for ten minutes without skipping it in FIFO. Staff may still start an attended consultation.
- Use controlled phrases for operational notes, announcements and optional feedback to exclude clinical free text. Receipt IDs are random and separate from QR references. The public display uses refresh-only SSE, never private Socket.IO rooms. TOTP uses manual key entry and encrypted storage; rotating the refresh secret requires a factor migration. Analytics compare the initial default-duration estimate with first call time, in UTC.
