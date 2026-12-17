# Zaboraa Finance — Complete Technical & Functional Reference

**Version:** Application Baseline V3.5 / Schema 2026-12-16  
**Product Name:** Zaboraa Finance (`https://finance.zaboraa.com`)  
**Repository / Runtime:** React 19 + TypeScript + Vite 8 SPA + Express 4 (`server.ts`) / Vercel Serverless (`api/[...all].ts`, `api/auth/google.ts`) + Supabase (PostgreSQL + Auth + RLS + Storage + Vault RPCs) + Google Gemini (`@google/genai`)  
**Scope:** Exhaustive reference covering architecture, build pipeline, environment variables, security/cryptography, routes, UI components, API endpoints, database schema & migrations, bank statement & Gmail parsers, deduplication, auto-categorization, portfolio accounting rules, invoicing, tests, and deployment runbooks.

---

## 1. System Overview & Core Stack

Zaboraa Finance is a private, single-owner + family multi-account accounting, tax preparation, invoicing, bank statement ingestion, Gmail alert sync, AI categorization, and consolidated wealth-tracking portal.

### 1.1 Tech Stack & Key Dependencies (`package.json`)
- **Frontend:** React `^19.0.1`, React DOM `^19.0.1`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), Lucide React icons `^0.546.0`, Motion `^12.23.24`, Recharts `^3.10.1`.
- **Build & Tooling:** Vite `^8.3.0`, `@vitejs/plugin-react` `^6.1.1`, TypeScript `^7.0.2`, `tsx` `^4.21.0`, `esbuild` `^0.28.2`, Playwright `^1.65.0`, Vitest `^5.1.0`.
- **Document & Data Parsers:** `pdfjs-dist` `^6.5.438` (browser-side & unit-tested PDF extraction; worker copied to `public/pdf.worker.min.js` on `postinstall`), `xlsx` `^0.18.5`, `papaparse` `^5.7.1`, `pdf-lib` `^1.17.1` (dev/test fixture generation).
- **Backend / Auth / Database:** `@supabase/supabase-js` `^2.119.0`, `@supabase/ssr` `^0.12.7`, `express` `^4.21.2`, `express-rate-limit` `^8.7.4`, `helmet` `^8.3.0`, `multer` `^2.5.0`, `dotenv` `^17.2.3`, `@vercel/node` `^31.0.0`, `@google/genai` `^3.4.0`.
- **NPM Scripts:**
  - `npm run dev` → `tsx server.ts` (Express server on port `3000` with Vite middleware in development).
  - `npm run build:api` → `node scripts/build-api-lib.mjs` (pre-bundles self-contained serverless libs into `api/_lib/`).
  - `npm run build` → `node scripts/build-api-lib.mjs && vite build` (builds serverless API libs + Vite client bundle into `dist/`).
  - `npm run start` → `node server.ts`
  - `npm run lint` → `tsc --noEmit`
  - `postinstall` → copies `node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs` to `public/pdf.worker.min.js`.

### 1.2 Metadata & Branding
- **`metadata.json`:** Name `Zaboraa Finance`, capability `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`.
- **Brand Assets:**
  - `src/components/ui/ZaboraaLogoIcon.tsx`: Cloud-circuit Z SVG emblem (`viewBox="0 0 280 196"`), proportional width `Math.round(size * (280 / 196))`, unique `useId()` linear gradients (cyan `#38bdf8` → cobalt `#2563eb` → violet `#8b5cf6`).
  - `public/favicon.svg`: Matching `280x196` SVG icon.
  - `src/components/ui/ZaboraaWordmark.tsx`: Combines `ZaboraaLogoIcon` + `Zaboraa Finance` wordmark; used across `AuthNavShell`, `LandingSkeleton`, `GoogleSignInModal`, and `DesignSystemPlayground`.

---

## 2. Environment Variables & Configuration Files

### 2.1 Environment Variables (`.env.example`)
| Variable | Scope | Purpose |
|---|---|---|
| `ALLOWED_EMAILS` | Server | Comma-separated allowlist of Google emails permitted to sign in (e.g. `wasimssayyed@gmail.com,congodb1@gmail.com`). Fail-closed in Google auth when enforced. |
| `DISABLE_SANDBOX_LOGIN` | Server | Set `'true'` to explicitly disable local sandbox password login. |
| `SANDBOX_LOCAL_PASSWORD` | Server | Overrides default sandbox password (`VMware123!`). Required in `NODE_ENV=production` to enable sandbox login. |
| `SANDBOX_TOKEN_SECRET` | Server | HMAC-SHA256 signing key for `sandbox.<payload>.<sig>` tokens (falls back to `ENCRYPTION_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or ephemeral process secret). |
| `ENCRYPTION_KEY` | Server | Secret passphrase deriving AES-256-GCM keys via PBKDF2-SHA256 (`100,000` iterations) for PANs, payment instructions, and Gmail OAuth Vault fallback payloads. |
| `GEMINI_API_KEY` | Server | Google Gemini API key (never exposed in client bundle). |
| `GEMINI_MODEL_FLASH` | Server | Override for high-throughput Gemini Flash model (`gemini-2.5-flash`). |
| `GEMINI_MODEL_PRO` | Server | Override for deep financial reasoning Gemini Pro model (`gemini-2.5-pro`). |
| `GOOGLE_CLIENT_ID` | Server | Google OAuth 2.0 Web Client ID (used for ID token `aud` verification and Gmail OAuth token exchange). |
| `GOOGLE_CLIENT_SECRET` | Server | Google OAuth 2.0 Client Secret (server-side Gmail authorization code & refresh token exchange). |
| `VITE_GOOGLE_CLIENT_ID` | Client/Server | Client-side GIS Sign-In & Gmail consent popup Client ID. |
| `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` / `VITE_SUPABASE_URL` | Shared | Supabase project URL. |
| `SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY` | Shared | Supabase anonymous key used with user JWTs and RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Privileged key bypassing RLS where required (user bootstrap, Gmail sync service, Vault RPCs, `42501` fallback checks). Never sent to client. |
| `USE_SUPABASE_EDGE_GMAIL_SYNC` | Server | Optional flag to delegate Gmail sync to `supabase/functions/gmail-sync` Edge Function instead of local/bundled `runGmailSyncForUser`. |
| `VITE_APP_URL` / `NEXT_PUBLIC_APP_URL` | Shared | Application origin URL. |

### 2.2 Configuration & Git Rules
- **`vercel.json`:**
  - `/api/auth/google` → `/api/auth/google`
  - `/api/(.*)` → `/api/[...all]`
  - `/((?!api/).*)` → `/index.html`
  - Enforces a strict **2-Serverless-Function** layout on Vercel (`api/[...all].ts` + `api/auth/google.ts`) to stay compatible with Vercel Hobby/Pro function limits.
- **`.gitignore`:** Ignores `node_modules/`, `build/`, `dist/`, `coverage/`, `.DS_Store`, `*.log`, `.env*` (except `!.env.example`), `scripts/` (with explicit whitelists `!scripts/rls-verify.ts`, `!scripts/auth-sweep.ts`, `!scripts/build-api-lib.mjs`), `public/assets/aistudio/`, `.vercel`.
- **`vite.config.ts` / `vitest.config.ts`:** Vite React + Tailwind v4 SPA config with Next.js compatibility shims under `src/lib/next-shims/` (`headers.ts`, `navigation.ts`, `server.ts`) so Next-style modules run smoothly in Vite.

---

## 3. Runtime Architectures (Dev, Production Node, and Vercel Serverless)

### 3.1 Local / Express Server (`server.ts` + `src/server-app.ts`)
- Runs Express on port `3000` with `helmet` security headers, JSON body parsing (with upload limits), rate limiters (`authLimiter`, `aiLimiter`), and Vite dev middlewares (or static `dist/` in production).
- Exposes all `/api/*` endpoints directly and serves `index.html` fallback for client routes.

### 3.2 Vercel Serverless Build & Bundle Pipeline (`scripts/build-api-lib.mjs`)
Vercel does **not** ship `src/` into `/var/task/` alongside compiled `api/*.ts` handlers unless imported statically or bundled into `api/_lib/`. To prevent `Cannot find module '/var/task/src/...'` runtime errors and avoid pulling browser-only packages (`pdfjs-dist`, `xlsx`) into serverless cold starts:
1. **`scripts/build-api-lib.mjs`** uses `esbuild` (`platform: 'node'`, `target: 'node20'`, `format: 'esm'`, `packages: 'external'`, `treeShaking: true`):
   - **Bundle 1:** `src/lib/gmail-sync-service.ts` → `api/_lib/gmail-sync-service.js` + `.d.ts` (with `serverSupabaseStubPlugin` replacing `supabase/client` imports so only an explicit `serviceSupabase` server client is used).
   - **Bundle 2:** `commitUploadTransactions` from `src/lib/actions/transactions.ts` → `api/_lib/upload-finalize.js` + `.d.ts` (with `serverSupabaseStubPlugin` + `heavyParserStubPlugin` stubbing `pdfjs-dist`, `xlsx`, and `../parsers/*` cleanly to `browser-parser-stub` with no-op `GlobalWorkerOptions` and `getDocument` exports).
2. **`api/[...all].ts` and `api/%5B...all%5D.ts`** must remain byte-identical copies containing **zero `../src/` imports**, statically importing `./_lib/gmail-sync-service.js` and `./_lib/upload-finalize.js`, plus shared helpers from `./_lib/bootstrap.ts` and `./_lib/middleware.ts`.
3. **`api/auth/google.ts`** is a standalone serverless function handling Google GIS sign-in & sandbox fallback (`POST /api/auth/google`) with zero `../src/` imports.

---

## 4. Security, Authentication & Cryptography

### 4.1 Sign-In Flows
1. **Google Identity Services (GIS) Flow (`src/lib/google-gis.ts`, `src/lib/google-auth-server.ts`, `POST /api/auth/google`):**
   - Client obtains a Google ID token JWT via GIS (`VITE_GOOGLE_CLIENT_ID`).
   - Server fetches Google JWKS from `https://www.googleapis.com/oauth2/v3/certs` (respecting `Cache-Control` `max-age`, auto-refreshing on unknown `kid`), verifies `RS256` signature via `node:crypto`, validates `iss`, `aud`, `exp`, and `email_verified`.
   - Checks `ALLOWED_EMAILS` allowlist; unauthorized emails receive `403`.
   - Server ensures Supabase auth user exists (`auth.admin.createUser` / `generateLink({ type: 'magiclink' })`), updates metadata if needed, exchanges `token_hash` via `anonClient.auth.verifyOtp`, returns `{ session, user }`, and triggers idempotent `ensureBatch2bBootstrap(serviceSupabase, user)`.
2. **Local Sandbox Password Flow (`src/lib/sandbox-auth.ts`, `src/lib/sandbox-auth-server.ts`, `POST /api/auth/local-login`, `GET /api/auth/sandbox-status`):**
   - Enabled in non-production unless `DISABLE_SANDBOX_LOGIN=true` (and in production only if `SANDBOX_LOCAL_PASSWORD` is explicitly set).
   - Default expected password: **`VMware123!`** (verified with timing-safe `crypto.timingSafeEqual`).
   - Issues HMAC-SHA256 signed token `sandbox.<base64urlPayload>.<base64urlSig>` (`24h` TTL) accepted by `requireAuth` (`api/_lib/middleware.ts` & `src/server-app.ts`).
3. **Idle Auto-Logout (`src/hooks/useIdleLogout.ts`, `src/components/auth/IdleWarningModal.tsx`):**
   - Tracks user mouse/keyboard/touch activity across the authenticated portal.
   - Displays countdown modal at **25 minutes** (`1,500,000 ms`) and automatically calls `signOut('/')` at **30 minutes** (`1,800,000 ms`).

### 4.2 Field-Level Encryption (`src/lib/crypto.ts`)
- **Envelope Format:** `zbf:v1:<base64_16B_salt>:<base64_12B_iv>:<base64_ciphertext>`
- **Key Derivation:** PBKDF2-SHA256, `100,000` iterations, 256-bit AES-GCM key derived from `ENCRYPTION_KEY`.
- **Protected Fields:**
  - Owner PAN (`profiles.pan_encrypted`, validated against `/^[A-Z]{5}[0-9]{4}[A-Z]$/` via `POST /api/profile/pan`).
  - Bank/UPI payment instructions (`payment_instructions` account number, IFSC, IBAN, SWIFT encrypted before DB write; revealed only on explicit `POST /api/payment-instructions/:id/reveal`).
  - Gmail OAuth tokens in Vault fallback (`gmail_oauth_vault_fallback` encrypted with `ENCRYPTION_KEY` when set).

### 4.3 Zero-PII AI Guard (`src/lib/ai/pii-mask.ts`)
`maskForAI(text, profileName)` runs **before every Gemini API call** (anomalies, chat, monthly report, batch categorize, Gmail single-txn categorize, Auto-Categorize batch):
- Redacts emails → `[EMAIL-REDACTED]`
- Redacts PANs (`AAAAA9999A`) → `[PAN-REDACTED]`
- Redacts Aadhaar (formatted/12-digit) → `[AADHAAR-REDACTED]`
- Redacts bank account numbers (9–18 digits) → `[ACCT-REDACTED]`
- Redacts Indian mobile numbers (`+91`/`0` + `[6-9]xxxxxxxxx`) → `[MOBILE-REDACTED]`
- Redacts IFSC codes (`AAAA0XXXXXX`) → `[IFSC-REDACTED]`
- Redacts masked account/card tails (`XX1234`, `**3597`, `ending in 4819`) → `[ACCT-XXXX]`
- Redacts CIF / Customer IDs → `[CIF-REDACTED]`
- Redacts owner full name and word parts (`>= 3` chars) → `[NAME-REDACTED]`

---

## 5. Frontend Routing, Shell & UI Architecture

Routing is state-synchronized with browser `window.location.hash` inside `src/App.tsx`, wrapped in `UserPreferencesProvider` (`src/lib/contexts/UserPreferencesContext.tsx`) and `PageErrorBoundary`.

### 5.1 Routes (`src/App.tsx`)
| Hash / Route | Auth Required | Component | Purpose |
|---|---|---|---|
| `/` | No | `LandingSkeleton` | Internal Zaboraa Finance portal entry & Google Sign-In / Sandbox trigger |
| `#dashboard` | Yes | `src/app/(auth)/dashboard/page.tsx` | Financial overview: Net Worth, Tax Provision, Portfolio V3.5 snapshot, Gmail Sync banner, Budget Health, Cashflow, Category chart, Upcoming Recurring, Pending Invoices |
| `#portfolio` | Yes | `src/app/(auth)/portfolio/page.tsx` | Consolidated V3.5 Wealth & Income Registry (9 interactive tabs: Overview, Receipts, Expected Pipeline, Clients & Banks, Assets, Donation, Trading Loss, Upwork Tracker, Reconciliation) |
| `#analytics` | Yes | `src/app/(auth)/analytics/page.tsx` | Consolidated AI Financial Report generator, history selector, and PDF print export |
| `#accounts` | Yes | `src/app/(auth)/accounts/page.tsx` | Registered bank accounts, credit cards, wallets, balances, and account CRUD |
| `#account-detail?id=<id>` | Yes | `src/app/(auth)/accounts/[id]/page.tsx` | Single-account ledger, opening balance, balance timeline chart (`BalanceChart`), PDF password management |
| `#upload` | Yes | `src/app/(auth)/upload/page.tsx` | Drag-and-drop statement ingestion (`.csv`, `.xlsx`, `.xls`, `.pdf`), Excel template export, PDF password prompt, Column Mapping Wizard, Review Screen, Upload History, Revert/Edit modals |
| `#transactions` | Yes | `src/app/(auth)/transactions/page.tsx` | Server-paginated immutable ledger, filters, bulk edit, manual add, drawer inspection, self-transfer link review, Gmail data wipe, Ledger wipe |
| `#invoices` | Yes | `src/components/invoices/InvoiceList.tsx` | Invoice listing, filters, Record Payment modal, New Invoice builder |
| `#invoices/<id>` | Yes | `src/components/invoices/InvoiceView.tsx` | Printable A4/PDF invoice view (`pdfGenerator.ts`) |
| `#invoices/<id>/edit` | Yes | `src/components/invoices/InvoiceForm.tsx` | Draft invoice editor (`TransactionPicker` linked payments) |
| `#clients` | Yes | `src/components/clients/ClientList.tsx` | Client directory (`CountryPicker`, `CurrencyPicker`, GSTIN/tax fields) |
| `#recurring` | Yes | `src/app/(auth)/recurring/page.tsx` | Recurring bills & income schedules (`RecurringList`, `AddRecurringModal`) |
| `#budgets` | Yes | `src/app/(auth)/budgets/page.tsx` | Category budgets by FY & period (monthly/quarterly/yearly) (`BudgetCard`, `AddBudgetModal`) |
| `#rules` | Yes | `src/app/(auth)/rules/page.tsx` | Priority-ordered rule engine management (`RuleCard`, `AddRuleModal`) |
| `#auto-categorize` | Yes | `src/app/(auth)/auto-categorize/page.tsx` | Merchant-grouped AI categorization workspace (Draft → Needs Decision → Approve → Apply → Revert) |
| `#reports-itr` / `#reports/itr` | Yes | `src/app/(auth)/reports/itr/page.tsx` | Indian FY (`Apr–Mar`) ITR summary tables, Workspace split, Invoice export |
| `#ai` / `#ask-ai` | Yes | `src/app/(auth)/ai/page.tsx` | Conversational Ask-Your-Data AI assistant + anomaly scanner (`ChatInterface`, `AnomalyCard`) |
| `#settings` | Yes | `src/app/(auth)/settings/page.tsx` | Legal & PAN profile, Business Profile, Payment Instructions, Theme toggle (`#F8FAFC` light / `#0B1120` dark), Gmail Integration, Encrypted Backup, Session sign-out |
| `#settings/ai` | Yes | `src/app/(auth)/settings/ai/page.tsx` | Master AI switch, `GEMINI_API_KEY` connection probe, model overview, test prompt runner |
| `#playground` | No | `src/components/showcase/DesignSystemPlayground.tsx` | Design tokens (`src/types/design-system.ts`), typography, and component gallery |

### 5.2 Navigation Shell (`src/components/navigation/AuthNavShell.tsx`)
- **Desktop Sidebar (`w-64`, `sticky top-0 h-screen`):**
  - **Overview:** Dashboard, Wealth & Portfolio, Analytics
  - **Banking & Ledger:** Accounts, Upload Statements, Transactions
  - **Invoicing & Planning:** Invoices, Clients, Recurring, Budgets
  - **Tax & Tools:** Rules, Auto-Categorize, Reports, Ask AI, Settings
- **Mobile Bottom Navigation:** Dashboard, Portfolio, Ledger, Upload, Settings.

---

## 6. Complete Backend API Endpoint Matrix

All endpoints (except `/api/auth/google`, `/api/auth/sandbox-status`, `/api/auth/local-login`, and optional-auth `/api/gmail/status`) enforce `requireAuth` (validating Bearer Supabase JWT or valid HMAC sandbox token, plus `ALLOWED_EMAILS` check).

| Method & Path | Express (`server-app.ts`) | Vercel (`api/`) | Function / Description |
|---|---|---|---|
| `POST /api/auth/google` | Yes | `api/auth/google.ts` | Verifies Google GIS ID token via Google JWKS, enforces `ALLOWED_EMAILS`, provisions/verifies Supabase user, runs `ensureBatch2bBootstrap`, returns session. |
| `GET /api/auth/sandbox-status` | Yes | `api/auth/google.ts` | Returns `{ sandboxEnabled: boolean }` based on `NODE_ENV` & env flags. |
| `POST /api/auth/local-login` | Yes | `api/auth/google.ts` | Validates sandbox password (`VMware123!` or `SANDBOX_LOCAL_PASSWORD`) with `timingSafeEqual`, returns HMAC `sandbox.*` token + user. |
| `GET /api/portfolio` | Yes | `api/[...all].ts` | Loads user's `portfolio_states` row (or `ai_settings.feature_toggles.portfolio_state` fallback), auto-seeding V3.5 baseline if empty. |
| `PUT /api/portfolio` | Yes | `api/[...all].ts` | Validates and upserts updated `PortfolioState` JSONB + version/updatedAt into Supabase. |
| `POST /api/ai/test` | Yes | `api/[...all].ts` | Verifies server `GEMINI_API_KEY` with Gemini 2.5 Flash test ping. |
| `POST /api/ai/anomalies` | Yes | `api/[...all].ts` | Runs PII-masked transaction anomaly detection via Gemini Flash (`aiLimiter`). |
| `POST /api/ai/chat` | Yes | `api/[...all].ts` | Runs conversational Ask-Your-Data query over PII-masked financial summaries (`aiLimiter`). |
| `POST /api/ai/monthly-report` | Yes | `api/[...all].ts` | Generates narrative monthly financial review using `gemini-2.5-pro`. |
| `POST /api/ai/categorize` | Yes | `api/[...all].ts` | AI categorization helper for transaction batches. |
| `GET /api/export` | Yes | `api/[...all].ts` | Exports filtered ledger/reports data. |
| `POST /api/upload` | Yes | `api/[...all].ts` | Receives parsed/staged upload payload, enforces SHA-256 hash checks, stages rows. |
| `POST /api/upload/finalize` | Yes | `api/[...all].ts` | Calls `commitUploadTransactions` (`./_lib/upload-finalize.js` on Vercel), applying dedup, rules, category assignment, self-transfer linking, and balance recomputation. |
| `GET /api/upload/:id/categorize-preview` | Yes | Express (`server-app.ts`) | Previews rule/AI category suggestions for staged upload rows before commit. |
| `PATCH /api/staged-transactions/:id/category` | Yes | Express (`server-app.ts`) | Updates staged row category/transfer flag and optionally creates a persistent merchant rule (`apply_to_future`). |
| `PATCH /api/transactions/:id` | Yes | `api/[...all].ts` | Updates transaction fields (`category_id`, `workspace_id`, `notes`, `tags`, `is_transfer`, `is_self_transfer`, `status`), writes `audit_log`. |
| `GET /api/backup` | Yes | `api/[...all].ts` | Exports complete encrypted-vault-compatible user JSON backup across all tables. |
| `GET/POST /api/payment-instructions` | Yes | `api/[...all].ts` | Lists masked payment instructions or creates a new instruction with AES-256-GCM encrypted sensitive fields. |
| `PATCH /api/payment-instructions/:id` | Yes | `api/[...all].ts` | Updates existing payment instruction, re-encrypting changed bank details. |
| `POST /api/payment-instructions/:id/reveal` | Yes | `api/[...all].ts` | Decrypts sensitive account/IBAN/routing numbers on demand for authenticated owner. |
| `POST /api/profile/pan` | Yes | `api/[...all].ts` | Validates PAN regex (`^[A-Z]{5}[0-9]{4}[A-Z]$`), encrypts via `ENCRYPTION_KEY`, and updates `profiles.pan_encrypted` (or removes when `remove_pan: true`). |
| `GET /api/gmail/status` | Yes | `api/[...all].ts` | Returns `gmail_connected`, `gmail_email`, `gmail_last_synced`, `gmail_sync_enabled`, `gmail_imported_count` (using `serviceSupabase` fallback if user JWT encounters `42501`), and `parse_errors`. |
| `POST /api/gmail/connect` | Yes | `api/[...all].ts` | Exchanges Google OAuth authorization code for access + refresh tokens, verifies `gmail.readonly` email, stores encrypted payload in Supabase Vault (`upsert_gmail_vault_token`), updates `profiles`. |
| `POST /api/gmail/disconnect` | Yes | `api/[...all].ts` | Deletes Vault token (`delete_gmail_vault_token`) and resets `profiles.gmail_*` flags. |
| `PATCH /api/gmail/settings` | Yes | `api/[...all].ts` | Toggles background 6-hour scheduled sync (`profiles.gmail_sync_enabled`). |
| `POST /api/gmail/sync` | Yes | `api/[...all].ts` | Executes incremental Gmail bank alert sync (`runGmailSyncForUser` via `./_lib/gmail-sync-service.js` on Vercel, or Supabase Edge Function when enabled). |
| `DELETE /api/gmail/data` | Yes | `api/[...all].ts` | Calls `deleteGmailImportedData` — wipes `gmail_auto` rows without `upload_id`, converts statement-linked rows back to `statement_import`, unlinks self-transfers/invoices, clears `gmail_sync_log` & `email_parse_errors`, resets `gmail_last_synced`, recomputes balances. |
| `GET /api/analytics/reports` | Yes | `api/[...all].ts` | Lists cached `analytics_reports`. |
| `POST /api/analytics/generate` | Yes | `api/[...all].ts` | Generates new consolidated financial analytics report via Gemini Pro with cooldown/cache protection. |
| `GET /api/auto-categorize/status` | Yes | Express (`server-app.ts`) | Returns total/uncategorized txn counts, active draft batch, or last applied batch. |
| `POST /api/auto-categorize/analyze` | Yes | Express (`server-app.ts`) | Groups uncategorized txns by normalized merchant, runs PII-masked AI classification across the strict 13 categories, saves `draft` batch. |
| `POST /api/auto-categorize/draft` | Yes | Express (`server-app.ts`) | Persists edits/approvals/scopes on the active `draft` batch. |
| `POST /api/auto-categorize/apply` | Yes | Express (`server-app.ts`) | Creates scoped `transaction_rules`, updates matching uncategorized/non-locked transactions, transitions batch to `applied`. |
| `POST /api/auto-categorize/revert` | Yes | Express (`server-app.ts`) | Deletes AI-suggested rules from batch & resets non-manual transactions back to Uncategorized (`reverted`). |
| Edge Function: `supabase/functions/gmail-sync` | N/A | Supabase Deno | Scheduled 6-hour background cron / optional webhook sync across users with `gmail_sync_enabled = true`. |

---

## 7. Complete Database Schema, Migrations, Security & Storage

### 7.1 Chronological Migration Ledger (`supabase/migrations/`)
1. `20240001000000_extensions.sql` — Enables `uuid-ossp`, `pgcrypto`, `moddatetime`.
2. `20240002000000_accounts.sql` — `accounts` table (bank accounts, wallets, cards, last4, currency, purpose).
3. `20240002000001_categories.sql` — `categories` table (system + user categories, `icon`, `color_index`, `is_income`).
4. `20240002000002_workspaces.sql` — `workspaces` table (Personal, Business/Consulting, Shared/Family).
5. `20240002000003_rls_accounts.sql` — RLS policies for `accounts`.
6. `20240002000004_seed_categories.sql` — `seed_default_categories(p_user_id)` RPC.
7. `20240002000005_on_new_user_trigger.sql` — `handle_new_user_setup()` trigger on `auth.users` creating default categories & workspaces.
8. `20240002000006_rls_categories.sql` — RLS policies for `categories`.
9. `20240002000007_rls_workspaces.sql` — RLS policies for `workspaces`.
10. `20240003000000_statement_uploads.sql` — `statement_uploads` table (SHA-256 `file_hash`, status, parser_version, row_count, period dates).
11. `20240003000001_staged_transactions.sql` — `staged_transactions` table (pre-commit review rows).
12. `20240003000002_rls_uploads.sql` — RLS for uploads & staged transactions.
13. `20240003000003_storage_buckets.sql` — Private `statements` storage bucket + owner folder RLS.
14. `20240004000000_transactions.sql` — Core immutable `transactions` ledger (`debit`, `credit`, `balance`, `balance_after`, `source`, `status`, `txn_type`, `reference_number`, `tags`, etc.).
15. `20240004000001_audit_log.sql` — `audit_log` tracking insert/update/delete traces.
16. `20240004000002_rules.sql` — `transaction_rules` table (`priority`, pattern matchers, `set_category`, `set_workspace`, `set_txn_type`, `set_tags`).
17. `20240004000003_rls_transactions.sql` — RLS for `transactions`.
18. `20240004000004_rls_rules.sql` — RLS for `transaction_rules`.
19. `20240004000005_rls_audit_log.sql` — RLS for `audit_log`.
20. `20240007000000_recurring.sql` — `recurring_transactions` table + RLS.
21. `20240007000001_budgets.sql` — `budgets` table (FY, monthly/quarterly/yearly limits) + RLS.
22. `20240008000000_invoicing.sql` — Legacy v1 `invoices` table + RLS.
23. `20240009000001_profiles.sql` — `profiles` table (`full_name`, `email`, `phone`, `address`, `pan_encrypted`, `default_fy`, `dark_mode`).
24. `20240009000002_ai_settings.sql` — `ai_settings` table (`ai_enabled`, `feature_toggles`).
25. `20240009000003_accounts_opening_balance.sql` — Adds `opening_balance`, `current_balance` to `accounts`.
26. `20240009000004_transactions_transfer_pair.sql` — Adds `transfer_pair_id`, `is_self_transfer` to `transactions`.
27. `20240009000005_ai_settings_report_cache.sql` — Monthly AI report cache columns.
28. `20240010000001_business_profiles.sql` — `business_profiles` (company name, GSTIN, PAN, address, `invoice_prefix`, `next_invoice_number`, `logo_url`).
29. `20240010000002_clients.sql` — `clients` table (billing address, GSTIN, country, currency, default payment terms).
30. `20240010000003_payment_instructions.sql` — `payment_instructions` (bank/UPI/SWIFT/WISE encrypted instruction templates).
31. `20240010000004_invoices_v2.sql` — Updatable v2 `invoices` schema (line items, taxes, `linked_transaction_id`, `amount_paid`, `payment_status`).
32. `20240010000005_invoice_numbering_rpc.sql` — Atomic `allocate_invoice_number(p_user_id)` RPC.
33. `20240010000006_logos_bucket.sql` — `logos` storage bucket for business logos on PDF invoices.
34. `20240011000001_batch_2b_family_and_seed.sql` — `families`, `family_members`, `get_user_family_ids()`, `is_family_owner()`, plus owner/holder metadata columns (`owner_full_name`, `account_holder_name`, `operated_by_owner`).
35. `20240012000001_batch_4b_dedup_self_transfer.sql` — `upi_ref_no`, `imps_ref_no`, `raw_description`, `category_source`, indexes for multi-tier dedup & transfer pairing.
36. `20240013000001_batch_5b_gmail_sync.sql` — `gmail_sync_log`, `email_parse_errors`, `gmail_oauth_vault_fallback`, and `SECURITY DEFINER` RPCs `upsert_gmail_vault_token`, `get_gmail_vault_token`, `delete_gmail_vault_token`.
37. `20240014000001_batch_6b_analytics_reports.sql` — `analytics_reports` table + RLS.
38. `20261115000000_fix_authenticated_grants.sql` — Restores `GRANT SELECT, INSERT, UPDATE, DELETE` across 21 public tables for `authenticated` (`42501` fix).
39. `20261116000000_statement_uploads_edit_columns.sql` — Adds `column_mapping`, date range, and edit metadata to `statement_uploads`.
40. `20261116000001_profiles_gmail_refresh_token.sql` — Gmail OAuth sync profile fields (`gmail_connected`, `gmail_email`, `gmail_last_synced`, `gmail_sync_enabled`).
41. `20261117000000_accounts_pdf_password.sql` — `pdf_password_hint` / encrypted PDF password persistence columns on `accounts`.
42. `20261117000001_fix_service_role_and_gmail_grants.sql` — Explicit `GRANT SELECT, INSERT, UPDATE, DELETE` to both `authenticated` and `service_role` on all 21 tables + sequences, plus `DELETE` RLS policies on `gmail_sync_log` and `email_parse_errors`.
43. `20261118000000_auto_categorization.sql` — `seed_canonical_auto_categories(p_user_id)`, `auto_categorization_batches`, rule scoping columns (`rule_scope`, `scoped_account_id`, `batch_id`, `is_ai_suggested`), and transaction lock column (`manual_category_locked`).
44. `20261216000000_portfolio_registry.sql` — `portfolio_states` JSONB table (`user_id PK`, `version`, `state`), owner RLS (`user_id = auth.uid()`), `moddatetime` trigger, grants to `authenticated` & `service_role`.

### 7.2 Seeded Initial Data (`src/lib/batch2b-seed.ts`)
On first authenticated bootstrap (`ensureBatch2bBootstrap`), if missing, seeds:
- **Family:** `Sayyed Family` (`Alisha Wasim Sayyed`, `Minaz Salim Sayyed`, `Salim Gaffar Sayyed`)
- **Profile:** Wasim Salim Sayyed (encrypted PAN)
- **Business Profile:** Cifor Systems
- **10 Accounts:** HDFC Savings (`3597`), ICICI Savings (`8458`), Kotak Savings (`5231`), Kotak Cifor Systems (`8212`), Alisha HDFC (`5320`), Alisha ICICI (`5244`), Alisha Kotak (`3011`), Minaz Kotak (`9735`), Minaz IDFC (`0553`), Salim SBI (`7904`)
- **3 Starter Rules:** Swiggy/Zomato, Fuel, SIP/Transfer starters.

---

## 8. Statement Parsing, Deduplication, Balance & Transfer Engines

### 8.1 Statement Parsers (`src/lib/parsers/`)
- **Dispatcher (`index.ts`):** Inspects Page-1 non-transaction metadata (`extractPage1HeaderMetaText`) so body narrations mentioning other banks (`@paytm`, `Bank of India`, `GPay`) never hijack bank detection.
- **Supported Formats:**
  - **PDF:** `pdf-hdfc.ts` (dynamic X-coordinate column detection, 2-row HDFC summary cell extraction, Page 2+ headerless continuation support, tight-gap word healing, wrapped card terminal noise stripping, `Xxxxx` masked-payee `UNREADABLE PAYEE - CHECK PDF` guard), `bom.ts` (Bank of Maharashtra), `boi.ts` (Bank of India), `paytm-upi.ts`, `gpay.ts`, `pdf-generic.ts`. Encrypted PDFs throw `PdfPasswordError` triggering `PdfPasswordModal` (with optional local password save).
  - **Spreadsheets / CSV:** `xlsx.ts` (fast single-sheet & multi-sheet Excel `.xlsx`/`.xls` parser supporting 7-column bank exports up to 5-year 4,500+ row statements), `csv.ts`, `column-mapper.ts` (interactive Column Mapping Wizard for non-standard exports).
  - **Narration Cleanup (`bank-transaction.ts`, `strip-statement-noise.ts`, `utils.ts`):** Normalizes UPI VPAs, handles split Paytm/Mandate/Intent strings without fragments (`Usi Ng` → `UPI Payment`), extracts `upi_ref_no` / `imps_ref_no`, normalizes dates (`DD/MM/YYYY`, `DD-MM-YY`, ISO), preserves distinct tax lines (`CGST` vs `SGST`).

### 8.2 Cross-Source Deduplication (`src/lib/dedup-sync.ts`)
Used symmetrically whether a **Gmail alert arrives before a statement upload** or a **statement upload arrives after Gmail alerts**:
- **Tier 1 (Exact Reference Match):** Matches normalized `reference_number`, `upi_ref_no`, or `imps_ref_no` with same direction/amount (±₹0.01) across the account. Never false-merges distinct tax lines (CGST vs SGST) or distinct UPI refs on the same day.
- **Tier 2 (Fuzzy Window Match):** Within `±2` days on the same account with identical amount & counterparty token similarity.
- **Enrichment:** When a `statement_import` row matches an earlier `gmail_auto` row:
  - Keeps single ledger entry, links `upload_id`, fills authoritative bank `balance` / `balance_after`, and upgrades generic Gmail counterparty labels (e.g., `"IMPS Recipient"`, `"UPI Transfer"`) to the real payee name from the bank statement.
  - Preserves opposite-direction IMPS/NEFT legs across **different** owner accounts so self-transfers are linked cleanly instead of deduplicated.

### 8.3 Self-Transfer Pair Linking (`src/lib/self-transfer.ts`)
- Scans newly imported or synced rows for matching debit/credit amounts across two accounts owned/operated by the user within transfer tolerances (NEFT, RTGS, IMPS, UPI self-transfers).
- Links pairs via `transfer_pair_id` and marks `is_self_transfer = true`, `is_transfer = true` so internal money movement doesn't inflate Income or Expense totals.

### 8.4 Authoritative Balance & Reconciliation (`src/lib/balance-utils.ts`)
- `orderTransactionsChronologically` heals intra-day scrambled rows using running `balance` continuity.
- `computeAuthoritativeAccountBalance` anchors on the latest statement/bank `balance` / `balance_after` (or `opening_balance`) and applies subsequent balance-less `gmail_auto` debits/credits chronologically.
- Statement uploads check opening + credits − debits = closing balance within **±₹1** tolerance (`reconciliation_warning`).

---

## 9. Gmail Auto-Sync & Error Handling (`src/lib/gmail-sync-service.ts`, `src/lib/parsers/gmail/`)

### 9.1 Sync Pipeline (`runGmailSyncForUser`)
1. Reads encrypted OAuth token from Supabase Vault (`getValidGmailAccessToken`), automatically refreshing via `https://oauth2.googleapis.com/token` when `< 60s` remains.
2. Loads `profiles` (`gmail_last_synced`, `owner_full_name`), `accounts` (mapped by `account_number_last4`), active `transaction_rules` ordered by `priority ASC`, `categories`, and `ai_settings`.
3. Lists Gmail messages matching `GMAIL_ALERT_QUERY_BASE after:<lastSyncedUnixSec - 60s>` (defaults to 30 days on first sync).
   - Covers HDFC, Bank of Maharashtra, Bank of India, SBI, ICICI, Axis, Kotak, IDFC FIRST, Yes Bank, IndusInd + subject keywords (`IMPS`, `NEFT`, `RTGS`, `UPI`, `ATM`, `Debit Alert`, `Credit Alert`) while excluding OTPs & e-statements.
4. For each message:
   - Fetches `format=full`, decodes plain/HTML body (`hdfc.ts`, `bom.ts`, `boi.ts`, `generic.ts`).
   - Ignores OTPs/declines (`ignored`); logs parse errors or unmatched `last4` to `email_parse_errors`.
   - Reconciles `balance_alert` updates chronologically per account.
   - Checks 2-tier cross-source deduplication (`findBestCrossSourceMatch`).
   - Applies **rules before AI** (`findFirstMatchingRule` with account purpose context); if unmatched and `aiEnabled`, runs single-transaction PII-masked Gemini Flash categorization (`> 0.75` confidence → `confirmed`, else `review`).
   - Inserts into `transactions` (`source = 'gmail_auto'`) preserving Gmail `internalDate` as `created_at`.
   - **Important Supabase Promise Rule:** All non-blocking `serviceSupabase.from(...).insert(...)` / `.update(...)` calls (such as `email_parse_errors`, `gmail_sync_log`, and `profiles`) are wrapped in `try/catch` or `Promise.resolve(...)` rather than calling `.catch()` directly on `PostgrestFilterBuilder` (which is a thenable without `.catch()`).
5. Runs `detectAndLinkSelfTransfers`, recomputes `current_balance` for touched accounts, writes `gmail_sync_log`, and stamps `profiles.gmail_last_synced`.

### 9.2 Gmail Wipe (`deleteGmailImportedData`)
- Queries `transactions` where `source = 'gmail_auto'` (with `42501` fallback from user JWT client to `serviceSupabase`).
- Splits into `upload_id IS NULL` (pure Gmail rows → deleted in 150-row chunks after unlinking `transfer_pair_id` & `invoices.linked_transaction_id`) and `upload_id IS NOT NULL` (statement-backed → preserved by updating `source = 'statement_import'`).
- Clears `gmail_sync_log` and `email_parse_errors`, resets `profiles.gmail_last_synced = null` (keeping Gmail OAuth connected), recalculates balances for affected accounts, and appends an `audit_log` entry.

---

## 10. Rules Engine & Auto-Categorization

### 10.1 Rules Engine (`src/lib/rules-engine.ts`)
- Evaluates active `transaction_rules` sequentially by lowest `priority` first.
- Supports rule scopes: `'all'`, `'personal'` (personal accounts only), `'business'` (business accounts only), `'account'` (specific `scoped_account_id`).
- First matching rule sets `category_id`, `workspace_id`, `txn_type`, `is_transfer`, and `tags` during both manual statement commits and Gmail sync.

### 10.2 Canonical Auto-Categorization (`src/lib/auto-categorize/`)
- Enforces **strictly 13 canonical categories** (`ALLOWED_AUTO_CATEGORIES` in `constants.ts`):
  1. `Food & Groceries` (expense)
  2. `Pharmacy / Health` (expense)
  3. `Fuel / Petrol` (expense)
  4. `Transport / Vehicle` (expense)
  5. `Rent & Utilities` (expense)
  6. `Shopping` (expense)
  7. `Entertainment` (expense)
  8. `Business Expense` (expense)
  9. `Business Income` (income)
  10. `Salary / Income` (income)
  11. `Family Transfer` (transfer/expense)
  12. `Bank Charges` (expense)
  13. `Other` (expense)
- Groups UPI/QR/spelling variants (`merchant-grouping.ts`), flags ambiguity requiring human decision (`person_name`, `mixed_personal_business`, `low_confidence`, `transfer_confirm`), creates scoped rules on **Apply**, and cleanly rolls back AI-suggested rules & categories on **Revert** without overwriting manually locked categories (`manual_category_locked`).

---

## 11. Wealth & Income Portfolio Registry V3.5 (`src/lib/portfolio/`)

### 11.1 Core Accounting Principles & Seeded V3.5 Baseline (`v35-seed.ts`, `calculations.ts`)
- **Rule of Truth:** All portfolio income equals **bank receipts only** (`₹3,12,13,952.58` across 85 seeded receipts Feb 2023 – Dec 2026); invoice/tracker discrepancies vs. bank settle strictly on actual bank amount.
- **Opening Saving (Pre-2023):** `₹16,00,000` (already deployed into assets). **Total Funds Available:** `₹3,28,13,952.58`.
- **Expected / Pipeline Payments (`₹50,80,000`):** EBLA Kuwait AVS (`₹23,50,000`) + EBLA Qatar MOCI (`₹27,30,000`). Kept completely separate from Bank-Verified Income until received; when marked received via modal (`Convert Expected → Received`), creates a real receipt using actual bank date/amount and recalculates donations & living residual.
- **Real Estate Separation (`computeRealEstateBreakdown`):**
  - **Flat B-401 (Kool Homes Solitaire — Fully Paid):** Combined `₹1,17,58,100` separated strictly into:
    - **Flat Purchase Cost:** `₹1,15,77,500` (White RTGS + 1% TDS `₹85,50,000` + Black/NOC Cash `₹23,50,000` + Govt Charges/Stamp/Reg/Advocate `₹7,02,500`).
    - **Interior Expenses:** `₹1,80,600` (15 itemized interior & furnishing line items displayed in their own dedicated section).
  - **Flat C-1104 (Under Construction):** Total Contract `₹88,50,000`, Paid `₹14,50,000` (`₹8,00,000` RTGS + `₹6,50,000` Cash, 16.38%), Balance Due `₹72,50,000`.
- **Jewellery (MPK Gems / Kawediya Jewellers, GSTIN `27AATCM8693H1ZI`):** Total `₹54,74,879` across 6 GST bills + 1 kg cash silver (`Gold`: `38.02g` / `₹5,96,541`; `Silver`: `23,325.10g` / `₹48,78,338`).
- **Vehicles & Loans:** Mercedes GLC 220d (`₹29,00,000` + `₹16,800` battery + `₹30,000` sunroof = `₹29,46,800`), TVS Jupiter (`₹1,13,000`), Afaz Shaikh Personal Loan Receivable (`₹1,00,000`).
- **Trading Loss (Counted Once):** Motilal Oswal RISE (`+₹6,86,541.00`), Kotak Neo Alisha (`-₹12,03,415.85`), Kotak Neo Wasim (`-₹9,27,877.34`) → Net `-₹14,44,752` (all 3 closed to ₹0; MCX donation/Kuwait funds lost inside this figure are never double-subtracted).
- **Donation Schedule:** `5%` of bank income in `2023–2024`, `10%` from `2025+`. Tracks `Owed`, `Distributed` (`₹7,67,734`), `Kept Aside Cash` (`₹90,000`), `Lost in MCX` (`₹9,60,500 + ₹5,95,000`), and net cash remaining to distribute.
- **Living Residual Formula (`46` months default):**  
  `Living Remaining = Total Funds Available − Saved Bank Balances − Assets Held (Paid) − Trading Net Loss (once) − Personal Loan Receivable − Donation Distributed − Donation Kept Aside − Kuwait Visit (₹1,15,000) − Cash Builder Reserve (₹1,50,000) − Extra Outflows`

### 11.2 Portfolio UI Tabs (`src/components/portfolio/`)
1. `PortfolioOverviewTab.tsx` — Top KPIs, Money Flow waterfall, Income by Year, Configuration modal.
2. `PortfolioReceiptsTab.tsx` — Searchable/filterable receipt registry, Add/Edit/Delete receipt, Sync from Bank Ledger modal (deduped against `linkedTransactionId`).
3. `PortfolioExpectedTab.tsx` — Ongoing pipeline editor + one-click Bank Receipt conversion + Historical Tracker Reconciliation table.
4. `PortfolioClientsBanksTab.tsx` — Client Group rollup + 6 HDFC Kondhwe Khurd accounts (₹25,000/Current reserve tracker = ₹1,00,000 total).
5. `PortfolioAssetsTab.tsx` — Real Estate (with **separate Flat Purchase & Interior Expense cards** for B-401), MPK Gems GST bills + weight/payment reconciliation, Vehicles, Loans, Custom Assets CRUD.
6. `PortfolioDonationTradingTab.tsx` — Donation ledger & Trading P&L tab.
7. `PortfolioUpworkTrackerTab.tsx` — Upwork earnings (`$52,243.23` gross / `$51,184.83` withdrawn / `₹41,87,377.56` banked across 40 NEFTs) & Open Tracker Items.

---

## 12. Invoicing, Budgets, Recurring, ITR Reports & AI Modules

- **Invoicing (`src/lib/actions/invoicesV2.ts`, `clients.ts`, `businessProfile.ts`, `paymentInstructionsServer.ts`, `src/lib/invoices/pdfGenerator.ts`):**
  - Sequential numbering via `allocate_invoice_number` RPC.
  - Multi-currency support, GST/tax calculation, client country/currency pickers, decrypted payment instructions insertion, transaction-linked payment reconciliation, draft editing, and A4 PDF generation.
- **Budgets & Recurring (`src/lib/actions/budgets.ts`, `recurring.ts`):**
  - Indian FY (`2024-25`, `2025-26`, `2026-27`) budget tracking across Monthly / Quarterly / Yearly periods with threshold alerts (`BudgetHealthRow`).
  - Recurring schedules with Upcoming widget on Dashboard.
- **ITR & Reports (`src/app/(auth)/reports/itr/page.tsx`, `src/components/reports/`):**
  - Aggregates Indian Financial Year (`1 Apr – 31 Mar`) income/expense breakdown by Personal vs Business workspace, category totals, and invoice exports.
- **Encrypted Backup (`GET /api/backup`, `src/components/settings/BackupSection.tsx`):**
  - Full client/server portable backup export of user ledgers, rules, budgets, clients, invoices, and settings.

---

## 13. Testing, Build Verification & Operational Runbook

### 13.1 Unit & Integration Tests (`tests/unit/`, `vitest.config.ts`)
- `vercel-api-bundle.test.ts` — Verifies `api/[...all].ts` === `api/%5B...all%5D.ts`, zero `../src/` imports, exclusion of `pdfjs-dist`/`xlsx` from `api/_lib/upload-finalize.js`, and executes `GET /api/gmail/status`, `POST /api/gmail/sync` (both valid alert + failing message error log without `.catch is not a function`), and `POST /api/upload/finalize` in an isolated `/var/task` Node ESM sandbox with no `src/` folder.
- `portfolio-reconciliation.test.ts` — Asserts V3.5 totals (`₹3,12,13,952.58`), Flat B-401 Purchase (`₹1,15,77,500`) + Interior (`₹1,80,600`) = `₹1,17,58,100`, C-1104 Balance (`₹72,50,000`), MPK Gems (`₹54,74,879`), Trading Loss (`-₹14,44,752`), Living Residual & expected-payment conversion.
- `multi-bank-gmail-sync.test.ts` — Tests multi-bank Gmail alerts (HDFC, BOM, BOI, generic), bidirectional dedup, intra-day balance healing, `deleteGmailImportedData` + `42501` fallback, HDFC/BOM PDF column parsing, narration noise cleanup.
- `excel-and-gmail.test.ts` — Tests 4,500-row 5-year Excel statement parsing and Gmail edge cases.
- `auto-categorize.test.ts` — Tests canonical 13-category enforcement, merchant grouping, decision flags, apply/revert.
- `statement-3597-parity.test.ts`, `dedup.test.ts`, `parsers.test.ts`, `formatters.test.ts`, `guards.test.ts`.

### 13.2 End-to-End Playwright Suite (`tests/e2e/01` through `15`)
Covers auth guards (`01-auth`), accounts (`02-accounts`), uploads (`03-upload`), transactions (`04-transactions`), recurring (`05-recurring`), budgets (`06-budgets`), rules (`07-rules`), categories (`08-categories`), invoices (`09-invoices`), clients (`10-clients`), payment instructions (`11-payment-instructions`), AI (`12-ai`), analytics (`13-analytics`), settings (`14-settings`), and security/PII redaction (`15-security`).

### 13.3 Production Troubleshooting Reference
| Symptom | Root Cause | Permanent Fix |
|---|---|---|
| `Cannot find module '/vercel/build/scripts/build-api-lib.mjs'` | `.gitignore` ignored `scripts/` so `scripts/build-api-lib.mjs` was missing on `main`. | Keep `!scripts/build-api-lib.mjs` in `.gitignore` and ensure `scripts/build-api-lib.mjs` is committed to `main`. |
| `Cannot find module '/var/task/src/lib/gmail-sync-service'` | `api/[...all].ts` imported `../src/` at runtime instead of bundled `./_lib/`. | Run `node scripts/build-api-lib.mjs` during `npm run build`; import strictly from `./_lib/gmail-sync-service.js` and `./_lib/upload-finalize.js`. |
| `serviceSupabase.from(...).insert(...).catch is not a function` | Supabase `PostgrestFilterBuilder` is a `PromiseLike` thenable without `.catch()`. | Always wrap non-blocking Supabase calls in `try/catch` or `Promise.resolve(...)` instead of chaining `.catch()` directly on `.insert()` / `.update()` / `.delete()`. |
| `permission denied for table transactions` (`42501`) | Missing Postgres table/sequence grants for `authenticated` or `service_role`. | Migrations `20261115000000` & `20261117000001` grant all 21 tables; `deleteGmailImportedData` & `/api/gmail/status` also fall back to `serviceSupabase` on `42501`. |
