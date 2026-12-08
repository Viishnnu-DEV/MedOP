# MediChain OP

**A Privacy-Conscious, Blockchain-Verified Outpatient Token and Queue Management System.**

Patients request a digital outpatient token and follow their queue. Staff manage consultations. Auditors can independently check a queue event against a Merkle root recorded by a small Solidity contract. PostgreSQL is the operational source of truth; blockchain adds auditability, not speed.

## Local demo

Install Node **20.19+ (20.x)** and Docker with Compose. Start Docker, then run from the repository root:

```sh
npm ci
npm run dev
```

Open **http://localhost:5173**. The launcher generates a git-ignored `.env` with random local credentials when none exists. It starts PostgreSQL 16, applies the Prisma migrations, seeds the synthetic accounts, configures the restricted application login, starts or connects to loopback Hardhat, deploys the contract if needed and starts the API and Vite. Leave ports 5432, 8545, 4000 and 5173 available. Stop the foreground launcher with Ctrl+C. Compose retains the database volume.

Use [the demo walkthrough](docs/DEMO.md) for the accounts and `GM-014` scenario. **`npm run demo:reset` resets the local demo database**; stop the application first. A newly started in-memory Hardhat node has no previous chain history. Reset the synthetic database and redeploy for a fresh demonstration.

## Development commands

| Command | Purpose |
|---|---|
| `npm run db:up` | Start the Compose PostgreSQL service |
| `npm run db:migrate` / `npm run db:seed` | Develop migrations / rerun the idempotent synthetic seed |
| `npm run chain:node` / `npm run chain:deploy` | Run local RPC / deploy the Merkle root registry |
| `npm run lint` / `npm run typecheck` | ESLint and strict TypeScript |
| `npm test` | Workspace tests; API tests migrate a disposable local schema |
| `npm run build -w @medichain/web` | Build the browser application |

Configuration placeholders are in `.env.example`. `DATABASE_URL` is for migration and setup; `APP_DATABASE_URL` is for the runtime login. Keep signer configuration in backend secret storage. The frontend only needs `VITE_API_URL`. The local API health endpoint is `http://localhost:4000/api/health`.

The Playwright smoke test runs against separate local ports (4400, 5174 and 18545), a disposable schema and a real Hardhat node. Install Chromium once with `npx playwright install chromium` (on Windows the suite also supports an installed Chrome). `npm test` includes the browser flow. Leave Docker running.

See [architecture](docs/ARCHITECTURE.md), [privacy](docs/PRIVACY.md) and [implementation decisions](docs/DECISIONS.md).

This is a synthetic-data proof of concept, not legal advice or a compliance certification. Deployment in a hospital, including under India’s DPDP Act 2023 and hospital data-governance rules, requires independent legal, privacy and security review and a smart-contract audit.
