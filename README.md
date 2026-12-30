# MediChain OP

## MediChain One · current demo

Use synthetic data only. With Node 20+, Docker Desktop and the repository dependencies (`npm ci`), run `npm run dev`. Open [the kiosk](http://localhost:5173/kiosk) and [the doctor desk](http://localhost:5173/doctor). Sign in as `doctor.gm@demo.test` / `Demo@12345`. The kiosk needs no login.

For a returning patient, print the generated `demo-card.html` at the repository root. Scan it or enter its ID, then enter **1994**. The seed includes a verified synthetic earlier visit. For a new patient, use a fictional ten-digit number and consistent age/year. The card QR and OP ticket QR are separate.

`npm run demo:cards` regenerates `demo-patients.html` — a printable sheet of five synthetic patient ID cards (English, Tamil, Malayalam and Hindi names, plus the seeded returning patient) with each card's QR, ID and birth year. Each card already has one verified earlier visit, so scanning it opens the returning-patient change check.

See [the current walkthrough](docs/ONE.md). The older workflows below remain in source but are hidden from the current app.

## Historical project guide

**A Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System.**

**[Read the complete project guide](PROJECT_GUIDE.md)** — setup, role walkthroughs, screens, architecture, database, API, audit verification, tests and troubleshooting.

Patients request a digital outpatient token and follow their queue. Staff manage consultations. Auditors can independently check a queue event against a Merkle root recorded by a small Solidity contract. PostgreSQL is the operational source of truth; blockchain adds auditability, not speed.

## Simple Mode · start here

With Docker running, use `npm ci` on first install, then `npm run dev`. Open [patient check-in](http://localhost:5173/), [shared kiosk](http://localhost:5173/kiosk) or [staff sign-in](http://localhost:5173/login) in separate browser profiles. Use **synthetic data only**. Select **Advanced** to open the previous application in this tab.

Choose **General Medicine** or scan the department poster. Enter a fictional name and age and agree to share, or choose a ticket without sharing. A saved **Yes** to any of five fixed questions alerts assigned staff immediately, even if the form stops there. Use a connected nurse desk and select **Enable sound**. **Please tell hospital staff now. Do not wait.** Only authorized staff can move a ticket, with a reason. The rules are for demonstration, not clinical decisions.

The doctor can read the live summary and **Verify** the submitted form. Only a random batch ID and a Merkle root are sent to the contract. See [the Simple Mode demo](docs/DEMO.md#simple-mode) for steps and expected results.

## Advanced · MEDRECALL integration, queue and consent

**Demo data only.** Patients can manage separate questionnaire, care-team, document storage and text extraction permissions before requesting a token. Decisions are scoped to the hospital and selected profile. The API enforces withdrawal immediately, independently of blockchain availability. The nurse desk shows today's active numbers and arrival status in assigned departments only.

Patients can verify each encrypted decision against its own batch of permission events. The blockchain stores only the random batch ID and root alongside submission metadata. Visit receipts show queue events only. See the [walkthrough](docs/DEMO.md) and [screenshots](docs/screens/).

**Phase 2 · Synthetic medical records and red-flag screening.** With questionnaire and care-team permission, open **Visit questionnaire** on an active ticket. Answer the five structured questions, choose a body area and pain score, then enter fictional history, medications and allergies. Saved steps resume from the server. Only explicit yes/no answers drive screening. Free text, speech transcripts and the body map are not screened. Assigned nurses and doctors can acknowledge alerts. **Demo rules, not clinically approved.** An open, connected staff console is required for reminders. No clinical advice or automatic queue change.

Browser speech support varies and may use an external service. Use **Sample text** for the local mock or type synthetic answers. See [Phase 2 demo](docs/DEMO.md#phase-2--synthetic-intake).

**Phase 3 · Staff workspaces.** With both permissions in place, assigned nurses can record synthetic vitals and assigned doctors can review intake, edit or verify items and enter an assessment and follow-up during consultation. A nurse or doctor may explicitly move a waiting token ahead with an encrypted reason. Screening alone never changes queue order. See the [staff walkthrough](docs/DEMO.md#phase-3--staff-workspaces).

**Phase 4 · Documents and offline extraction.** Patients can store up to six single-page PNG or JPEG scans for a visit after allowing document storage. The bundled samples have deterministic mock results. Other synthetic scans use local Tesseract English OCR for up to 20 printed lines. Extracted values stay unverified until an assigned doctor confirms them. See the [document walkthrough](docs/DEMO.md#phase-4--documents-and-extraction).

**Phase 5 · Private verification.** Check the integrity of a stored scan and verify a doctor's signature on saved assessment and follow-up notes during consultation. Patients can optionally link a demo wallet for login. Staff still sign in with their usual credentials. Only batch roots and random batch references go to the audit contract. See the [wallet and proof demo](docs/DEMO.md#phase-5--private-verification).

**Phase 6 · Visit summary and export.** Open **AYUSH & FHIR export** on a ticket. Record optional fictional practices before consultation, link a local sandbox ID if desired, and download a FHIR R4 JSON bundle with the original responses, current measurements and doctor-reviewed information. The ID is simulated: no real ABHA number or external connection is needed. Admins see aggregate private anchor counts only. [Run the full demo](docs/DEMO.md#full-demo--from-input-to-export).

## Local demo

Install Node **20.19+ (20.x)** and Docker with Compose. Start Docker, then run from the repository root:

```sh
npm ci
npm run dev
```

Open **http://localhost:5173**. The launcher generates a git-ignored `.env` with random local credentials when none exists. It starts PostgreSQL 16, applies the Prisma migrations, seeds the synthetic accounts, configures the restricted application login, starts or connects to loopback Hardhat, deploys the contract if needed and starts the API and Vite. Leave ports 5432, 8545, 4000 and 5173 available. Stop the foreground launcher with Ctrl+C. Compose retains the database volume.

Use [the demo walkthrough](docs/DEMO.md) for the accounts and `GM-014` scenario. **`npm run demo:reset` resets the local demo database**; stop the application first. A newly started in-memory Hardhat node has no previous chain history. Reset the synthetic database and redeploy for a fresh demonstration.

## Development commands

The [v2 walkthrough](docs/DEMO.md) covers profiles, notifications, holds, reception flags, public displays, receipts, analytics and Merkle proofs. The browser supports an installable app, same-tab offline ticket and remembered theme and language. Use `/design` in development. Staff can open the section picker with Ctrl/Cmd+K. See [synthetic screenshots](docs/screens/).

### Persistent testnet configuration

The local launcher intentionally accepts only loopback Postgres and Hardhat. For a separate environment, provision PostgreSQL 16, migrate with `DATABASE_URL`, and give the API a restricted `APP_DATABASE_URL`.

1. Check [Polygon network support](https://docs.polygon.technology/pos/reference/rpc-endpoints/) before deploying. For Amoy, inject `AMOY_RPC_URL` and `AMOY_DEPLOYER_KEY` into the deployment process only. `npm run chain:deploy:amoy` submits a real testnet transaction and prints `AUDIT_CONTRACT_ADDRESS` and `AUDIT_DEPLOYMENT_BLOCK`. Testnet tokens have no monetary value.
2. Configure those outputs and `CHAIN_RPC_URL`, `CHAIN_ID=80002`, `CHAIN_NETWORK_NAME=polygon-amoy`, `ANCHOR_CONFIRMATIONS=2` and `EXPLORER_URL=https://amoy.polygonscan.com` for the API. Keep the registry and network stable per database. Existing proofs do not migrate when switching contracts.
3. The deployer initially has `DEFAULT_ADMIN_ROLE` and `ANCHORER_ROLE`. Use `grantRole` to authorize a separate backend signer. Verify `hasRole` before enabling the worker and protect `ANCHOR_SIGNER_PRIVATE_KEY` in backend secret storage. Rotating the signer requires granting the replacement and revoking the old role. An older owner-only deployment still requires its original owner.

No public deployment is claimed. Testnet history and RPC availability depend on the provider. Before real use, review signer custody, multisig ownership, recovery, contract security, notification consent, access controls, database permissions and retention.

### Checks

Run `npm run ci` with Docker running. Stop the dev server first to release the Prisma driver on Windows. For local mobile Lighthouse results build the web workspace, then run `npm test -w @medichain/web` with `OP_MEASURE=1` in a separate shell. This replaces the smoke suite for that invocation with production preview measurements against a disposable schema. The test browser uses a fresh temporary profile. Do not run these suites concurrently.

| Command | Purpose |
|---|---|
| `npm run db:up` | Start the Compose PostgreSQL service |
| `npm run db:migrate` / `npm run db:seed` | Develop migrations / rerun the idempotent synthetic seed |
| `npm run chain:node` / `npm run chain:deploy` | Run local RPC / deploy the Merkle root registry |
| `npm run lint` / `npm run typecheck` | ESLint and strict TypeScript |
| `npm test` | Workspace tests; API tests migrate a disposable local schema |
| `npm run build -w @medichain/web` | Build the browser application |

Configuration placeholders are in `.env.example`. `DATABASE_URL` is for migration and setup; `APP_DATABASE_URL` is for the runtime login. Keep signer configuration in backend secret storage. The frontend only needs `VITE_API_URL`. The local API health endpoint is `http://localhost:4000/api/health`.

`CONSENT_KEY` is a separate 32-byte key encoded as 64 hex characters. `npm run dev` creates one for a new local installation or adds a missing entry to an existing local `.env`. If copying `.env.example` manually, replace the placeholder. Keep the original key private and available for as long as the consent history is needed.

The Playwright smoke test runs against separate local ports (4400, 5174 and 18545), a disposable schema and a real Hardhat node. Install Chromium once with `npx playwright install chromium` (on Windows the suite also supports an installed Chrome). `npm test` includes the browser flow. Leave Docker running.

See [architecture](docs/ARCHITECTURE.md), [privacy](docs/PRIVACY.md) and [implementation decisions](docs/DECISIONS.md).

This is a synthetic-data proof of concept, not legal advice or a compliance certification. Deployment in a hospital, including under India’s DPDP Act 2023 and hospital data-governance rules, requires independent legal, privacy and security review and a smart-contract audit.
