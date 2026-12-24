# MediChain OP

**A Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System.**

**[Read the complete project guide](PROJECT_GUIDE.md)** — setup, role walkthroughs, screens, architecture, database, API, audit verification, tests and troubleshooting.

Patients request a digital outpatient token and follow their queue. Staff manage consultations. Auditors can independently check a queue event against a Merkle root recorded by a small Solidity contract. PostgreSQL is the operational source of truth; blockchain adds auditability, not speed.

## MEDRECALL integration · Phase 1

**Demo data only.** Patients can manage separate questionnaire, care-team, document storage and text extraction permissions before requesting a token. Decisions are scoped to the hospital and selected profile. The API enforces withdrawal immediately, independently of blockchain availability. The nurse desk shows today's active numbers and arrival status in assigned departments only.

The current release records encrypted consent choices, **not medical histories**. It does not run red-flag screening, escalate patients, accept documents or perform OCR. Private v2 decision hashes are stored off-chain; the existing on-chain verification remains for v1 queue events. See [Phase 1 handover](docs/PHASE1.md) for setup, permissions, screenshots and limits.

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

The local launcher intentionally accepts only loopback Postgres and Hardhat. For a separately managed deployment, provision PostgreSQL 16, run Prisma migrations with `DATABASE_URL`, and give the API a least-privilege `APP_DATABASE_URL`. Check current testnet support before deploying `OPQueueAudit` separately. Supply `CHAIN_RPC_URL`, `CHAIN_ID`, `CHAIN_NETWORK_NAME`, `AUDIT_CONTRACT_ADDRESS`, `ANCHOR_CONFIRMATIONS` and `ANCHOR_SIGNER_PRIVATE_KEY` to the backend. The signer must be the contract owner. Set `EXPLORER_URL` to an HTTPS explorer origin supporting `/tx/<hash>`. Verify network, owner, address and confirmation depth before enabling the worker. Keep a stable network and registry per database; switching them does not migrate existing proofs.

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
