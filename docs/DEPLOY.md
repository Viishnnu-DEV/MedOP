# MediChain OP Deployment Guide

This guide deploys the public demo stack across four services:

- **Database:** PostgreSQL 16 on **Neon**
- **Smart Contract:** `OPQueueAudit.sol` on **Sepolia**
- **API + Anchor Worker:** Node.js / Express on **Render**
- **Web App:** Vite / React on **Vercel** (proxies `/api/*` to Render so login cookies stay on one domain)

> **Demo only.** Do not store real patient data on a public demo deployment.

---

## 1. PostgreSQL on Neon (Two Database URLs)

MediChain OP separates schema migrations from runtime API traffic using two roles:

1. **Owner URL (`DATABASE_URL`)** — used for `prisma migrate deploy` and `seed.ts`.
2. **Runtime URL (`APP_DATABASE_URL`)** — least-privilege `medichain_app` role used when the API serves requests.

### Steps
1. Create a new Neon project (PostgreSQL 16) with database name `medichain`.
2. Copy the **direct (non-pooled)** connection string from Neon. Keep it as `DATABASE_URL` (append `?sslmode=require` if missing).
3. Run migrations once from your machine (or let Render's build command run it):
   ```bash
   DATABASE_URL="YOUR_NEON_DIRECT_URL" npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
   ```
4. In the Neon **SQL Editor**, create the runtime login role and grant it the `medichain_runtime` role created by migration `202612080003_runtime_role`:
   ```sql
   CREATE ROLE medichain_app LOGIN PASSWORD 'REPLACE_WITH_STRONG_RANDOM_PASSWORD';
   GRANT medichain_runtime TO medichain_app;
   ```
5. Build `APP_DATABASE_URL` by copying your Neon connection string and replacing the username/password with `medichain_app` and that password:
   ```text
   postgresql://medichain_app:<password>@<neon-host>/medichain?sslmode=require
   ```
6. *(Optional)* If you do not want to manage a second role on a throwaway demo, you may set `APP_DATABASE_URL` to the same value as `DATABASE_URL`, though keeping them separate is strongly recommended.

---

## 2. Smart Contract on Sepolia

The contract `packages/contracts/contracts/OPQueueAudit.sol` stores only random `bytes32` batch IDs, Merkle roots, timestamps, and the submitter address — never patient data.

### Steps
1. Create a **dedicated deployer/anchor wallet** (do not reuse a personal wallet) and fund it with a small amount of Sepolia test ETH from a public faucet.
2. Get a Sepolia RPC URL (Alchemy, Infura, or `https://ethereum-sepolia-rpc.publicnode.com`).
3. Deploy using the repository script:
   ```bash
   SEPOLIA_RPC_URL="https://YOUR-SEPOLIA-RPC" \
   SEPOLIA_DEPLOYER_KEY="0xYOUR_DEPLOYER_PRIVATE_KEY" \
   npm run chain:deploy:sepolia
   ```
   *(On Windows PowerShell:)*
   ```powershell
   $env:SEPOLIA_RPC_URL="https://YOUR-SEPOLIA-RPC"
   $env:SEPOLIA_DEPLOYER_KEY="0xYOUR_DEPLOYER_PRIVATE_KEY"
   npm run chain:deploy:sepolia
   ```
4. Save the printed contract address for `AUDIT_CONTRACT_ADDRESS` on Render.
5. Set `ANCHOR_SIGNER_PRIVATE_KEY` on Render to the same deployer wallet key (or another wallet granted `ANCHORER_ROLE`). Never put this key in Vercel or GitHub.

---

## 3. API + Anchor Worker on Render

1. Create a new **Web Service** on Render connected to `https://github.com/Viishnnu-DEV/MedOP`.
2. Set **Environment** to `Node` (Node 20+).
3. Leave **Root Directory** blank (repo root).
4. Set the **Build Command**:
   ```bash
   npm ci && npx prisma generate --schema apps/api/prisma/schema.prisma
   ```
5. Set the **Start Command** (runs migrations, seeds the demo doctor when `ALLOW_DEMO_SEED=true`, and starts the Express API + Socket.IO + built-in blockchain anchor worker):
   ```bash
   npx prisma migrate deploy --schema apps/api/prisma/schema.prisma && npx tsx apps/api/prisma/seed.ts && DATABASE_URL="${APP_DATABASE_URL:-$DATABASE_URL}" npm run start -w @medichain/api
   ```
   *(Remove `&& npx tsx apps/api/prisma/seed.ts` after the first successful boot if you do not want seeding to run on every restart. The anchor worker starts automatically inside `apps/api/src/index.ts` via `startWorker()`.)*
6. Set **Health Check Path** to `/api/health`.
7. Add all required **Environment Variables** in Render (see Section 5 below).
8. Deploy and copy your Render service URL, e.g. `https://medichain-op-api.onrender.com`.

> **Note:** On Render, the API binds to `0.0.0.0` automatically when `NODE_ENV=production` (and listens on Render's `PORT`).

---

## 4. Web App on Vercel

1. Open [vercel.json](../vercel.json) in the repository root and replace:
   ```text
   https://YOUR-RENDER-SERVICE.onrender.com/api/:path*
   ```
   with your actual Render service URL, e.g.:
   ```text
   https://medichain-op-api.onrender.com/api/:path*
   ```
2. Commit and push that URL update.
3. Import `https://github.com/Viishnnu-DEV/MedOP` into **Vercel**.
4. Vercel automatically uses `vercel.json`:
   - **Build Command:** `npm run build -w @medichain/web`
   - **Output Directory:** `apps/web/dist`
   - `/api/:path*` is proxied to Render so `httpOnly; Secure; SameSite=Lax` login cookies stay on the same domain.
   - All other paths rewrite to `/index.html` so refreshing `/kiosk`, `/doctor`, or `/doctor/login` works.
5. Do **not** add backend secrets (database URLs, JWT secrets, Bhashini keys, signer private key, or demo doctor password) to Vercel.
6. Set `CORS_ORIGIN` and `QR_BASE_URL` on Render to your final Vercel URL (e.g., `https://med-op.vercel.app`) and redeploy Render if changed.

> **Doctor queue polling:** The doctor screen uses WebSockets (`Socket.IO`) for live updates and also polls `GET /api/one/doctor/queue/:id` every **10 seconds** automatically, so it keeps working even if WebSockets are blocked or unavailable behind a proxy.

---

## 5. Environment Variable Names (No Values)

### Render (API)
| Name | Notes |
|---|---|
| `NODE_ENV` | Set to `production` |
| `HOST` | Optional; defaults to `0.0.0.0` in production |
| `PORT` | Provided automatically by Render |
| `DATABASE_URL` | Neon owner/direct URL (used for migrations & seed) |
| `APP_DATABASE_URL` | Neon `medichain_app` least-privilege URL (used at runtime) |
| `JWT_SECRET` | Random secret string |
| `JWT_REFRESH_SECRET` | Different random secret string |
| `CONSENT_KEY` | Random secret string for card lookups & envelope encryption |
| `COOKIE_DOMAIN` | Optional; leave unset when using Vercel `/api` proxy |
| `CORS_ORIGIN` | Your Vercel URL (e.g., `https://med-op.vercel.app`) |
| `QR_BASE_URL` | Your Vercel URL (e.g., `https://med-op.vercel.app`) |
| `ALLOW_DEMO_SEED` | Set to `true` only for initial synthetic demo seeding |
| `DEMO_DOCTOR_EMAIL` | Email/username created by `seed.ts` for `/doctor/login` |
| `DEMO_DOCTOR_PASSWORD` | Password hashed (argon2id) by `seed.ts` |
| `CHAIN_RPC_URL` | Sepolia RPC URL |
| `CHAIN_ID` | `11155111` (Sepolia) |
| `CHAIN_NETWORK_NAME` | `sepolia` |
| `EXPLORER_URL` | `https://sepolia.etherscan.io` |
| `AUDIT_CONTRACT_ADDRESS` | Address printed by `npm run chain:deploy:sepolia` |
| `AUDIT_DEPLOYMENT_BLOCK` | Optional deployment block number |
| `ANCHOR_SIGNER_PRIVATE_KEY` | Backend-only private key for `anchorBatch` |
| `ANCHOR_INTERVAL_SECONDS` | e.g., `60` |
| `ANCHOR_BATCH_SIZE` | e.g., `50` |
| `ANCHOR_CONFIRMATIONS` | e.g., `2` for Sepolia |
| `BHASHINI_USER_ID` | Optional (ULCA pipeline mode) |
| `BHASHINI_API_KEY` | Optional (ULCA/Udyat key) |
| `BHASHINI_PIPELINE_ID` | Optional (ULCA pipeline mode) |
| `BHASHINI_INFERENCE_KEY` | Optional (Dhruva direct inference key) |

### Local Sepolia Deploy Only
| Name | Notes |
|---|---|
| `SEPOLIA_RPC_URL` | Sepolia RPC URL |
| `SEPOLIA_DEPLOYER_KEY` | Deployer private key |

### Vercel (Web)
No secret variables are required when using the `/api/:path*` rewrite in `vercel.json`.

---

## 6. Post-Deploy Verification
1. Open `https://<your-vercel-domain>/api/health` → confirm `database: "up"` and `chain: "up"`.
2. Open `https://<your-vercel-domain>/` → click **Patient Check-in** and complete a synthetic test visit.
3. Open `https://<your-vercel-domain>/doctor` while logged out → confirm redirect to `/doctor/login`.
4. Sign in with `DEMO_DOCTOR_EMAIL` / `DEMO_DOCTOR_PASSWORD`, verify and save the visit, wait for `ANCHOR_INTERVAL_SECONDS`, then click **Check record** to confirm it verifies against Sepolia.
5. Refresh `/doctor` and `/kiosk` directly to verify SPA routing works.

## 7. Troubleshooting
- **Login cookie not sent / immediate 401:** Confirm `vercel.json` points `/api/:path*` to the exact Render URL and do not set a mismatched `COOKIE_DOMAIN`.
- **Render health check timeout:** Confirm `NODE_ENV=production` so the API binds to `0.0.0.0`.
- **`Check record` shows `Waiting`:** Ensure the anchor wallet has Sepolia test ETH and check Render logs for anchoring errors.
- **Seed fails with "Demo seed requires a local development database":** Set `ALLOW_DEMO_SEED=true` on Render for the synthetic demo seed, then unset it after initial seeding if desired.
