# MEDRECALL Phase 1 · permissions and nurse access

Historical snapshot. The [current demo](DEMO.md) adds private decision verification and realtime nurse refreshes.

## Run and review

Start Docker, then `npm ci` and `npm run dev` from the repository root. Visit `http://localhost:5173`. The launcher applies migration `202612240001_consent` and adds the synthetic nurse on first seed. Use the local password in [DEMO.md](DEMO.md). No database reset is required.

| Screen | Light | Dark |
|---|---|---|
| Patient → Manage permissions | [Light](screens/permissions-light.png) | [Dark](screens/permissions-dark.png) |
| Nurse → Today's queue | [Light](screens/nurse-light.png) | [Dark](screens/nurse-dark.png) |

1. Sign in as `patient.a@demo.test`. Open **Manage permissions** from the desk or profile. Choose DemoCare Hospital and **Myself**. Allow **Visit questionnaire**, reload, and withdraw. Check the newest-first history. A dependent has independent choices. No choices are required to obtain a queue token.
2. Request a General Medicine token. Sign in as `nurse.gm@demo.test` in another browser profile. Only active General Medicine numbers, statuses and arrival flags appear. The page polls every ten seconds.
3. Sign in as `admin@demo.test`. Under **Configuration**, select **staff** and the nurse. Select departments with the checkboxes, save and refresh the nurse desk. Unchecking all removes all assignments. Restore General Medicine for the next demo.

## Implemented

- `ConsentRecord` is an append-only private event. Each hospital and patient/profile starts with all optional uses denied. Choices persist across visits until withdrawn or superseded by a new policy. An inactive hospital with past choices remains visible for withdrawals.
- `GET /api/consents` returns the signed-in patient's scopes and decisions. `POST /api/consents` accepts `hospitalId`, optional `dependentId`, `purpose`, `granted`, `policy` (currently 1), and `revision` (0 for a new scope). The authenticated account supplies ownership. Conflicting revisions return 409. The **policy version** is distinct from the **v2 event format**.
- `POST /api/consents/check` takes `tokenId` and `purpose`. Success returns 204, not a reusable credential. The token must be active today and owned or assigned. Staff require `CARE_TEAM` in addition to the requested purpose. `EXTRACTION` requires `DOCUMENTS`. `INTAKE` is independent of storage. Future protected operations must use `requireConsent` inside the same database transaction as the operation.
- The consent key (`CONSENT_KEY`) must be independent and secret; retain it with the database backup in separate secure storage. See [privacy](PRIVACY.md). The authenticated encrypted decision includes the purpose, state and policy. Scope and timestamp are relational metadata. Only the owner can view history. These records do not enter the public receipt or existing v1 queue history.
- `NurseAssignment` scopes `GET /api/me/departments` and `GET /api/nurse/queue/:id`. The generic staff queue, token details, status updates, reports, QR checks, administration and audits are denied to nurses. Only admins change assignments. Switching staff roles clears prior assignments on the server.

## Demo boundaries

The accounts and visit fixtures are synthetic. The permission writes, encryption, access checks, database constraints and queue reads are real. No simulated clinical results are returned. The four choices demonstrate future uses; they do not activate intake, document processing or any external service. Clinical records, screening, escalation, OCR and new wallet functions are outside this phase. V2 decisions have local hashes only. Existing v1 proofs use the original worker and registry; local Hardhat restarts still lose chain history.

## Checks · 24 December 2026

- `npm run ci`: lint and type checks passed; 20 API tests, four Playwright flows, five contract tests and one shared test passed. The suite uses disposable schemas and a local test chain.
- `npm run build -w @medichain/web`: passed.
- Eleven screens in light and dark themes: no horizontal overflow at 320, 390, 768, 1280 or 1440 px. The configured axe checks ran at 1440 px per theme. The permission flow covered a grant, reload, offline state and withdrawal. The nurse flow checked the assigned queue. A v1 consultation still reached a verified batch.
- Baseline environment: Windows, Node 22.20.0 (repository target 20.x). Initial `npm ci` reported 59 dependency findings, including two critical. No dependency versions were changed in this phase.

Stop the dev server before running CI on Windows to release the Prisma driver. No public testnet deployment or external clinical validation was performed.
