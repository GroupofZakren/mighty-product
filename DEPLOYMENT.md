# Mighty Product — Netlify Deployment & Setup Guide

This guide covers deploying **Mighty Product** to Netlify with permanent Supabase PostgreSQL persistence, secured server-side Admin Panel authentication, optional Email OTP 2FA, and optional Shopify catalog sync.

---

## 1. Set Up Supabase PostgreSQL

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard.
3. Paste and run **`supabase/migrations/001_initial_schema.sql`**.
   - Creates all 17 tables, foreign keys, indexes, `updated_at` triggers, and enables Row Level Security (RLS) with deny-all public access.
4. Paste and run **`supabase/seed.sql`**.
   - Safely inserts initial store settings, 5 payment methods, 4 social links, 4 categories, 2 catalogs, 6 products with variants, and 3 reviews using `ON CONFLICT DO NOTHING` (safe to re-run without overwriting existing data).
5. *(Optional for uploaded product videos)* Create a **Storage** bucket named `mighty-media` (public read for storefront playback) and copy your **Project URL** + **Service Role Key**.

---

## 2. Configure Netlify Build & Environment Variables

`netlify.toml` is already configured to run `npm run build:netlify`, publish `dist/`, bundle `netlify/functions/api.ts` with `esbuild`, route `/api/*` to the serverless function, and handle React Router SPA fallbacks.

In **Netlify → Site configuration → Environment variables**, add:

### Required on Production
| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Supabase PostgreSQL connection string (Transaction Pooler recommended for serverless). *Alternatively set both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.* |
| `ADMIN_PASSCODE` | Initial admin password (any length, never stored in source code). Once changed inside Admin → Store & Security, the DB-hashed password takes priority. |
| `SESSION_SECRET` | Random secret (`openssl rand -hex 32`) for session/token security. |

### Optional
| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Required if using Supabase JS client or Supabase Storage for videos. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase key (never put in `VITE_*` variables). |
| `SUPABASE_STORAGE_BUCKET` | Bucket name for uploaded videos (defaults to `mighty-media`). |
| `ADMIN_OTP_ENABLED` | Set to `true` to require 6-digit Email OTP verification after password login. |
| `RESEND_API_KEY` | Resend API key used to deliver Email OTP 2FA codes. |
| `OTP_FROM_EMAIL` | Verified sender address, e.g. `Mighty Product <security@yourdomain.com>`. |
| `ALLOWED_ORIGINS` | Comma-separated extra origins if frontend and API use separate domains. |
| `SHOPIFY_STORE_DOMAIN` | Server-side Shopify store domain for `/api/shopify/products`. |
| `SHOPIFY_STOREFRONT_TOKEN` | Server-side Shopify Storefront API token. |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | Optional Admin API token for enhanced Shopify sync. |

---

## 3. Deploy to Netlify

1. Push the repository to GitHub (or connect directly via Netlify CLI).
2. Import the repository in Netlify. It will automatically detect `netlify.toml`.
3. Confirm the build command is `npm run build:netlify` and publish directory is `dist`.
4. Deploy the site.

> **Production Safeguard:** If `DATABASE_URL` (or `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`) is missing on Netlify production, `/api/*` intentionally returns HTTP `503` instead of pretending to save orders to ephemeral serverless disk.

---

## 4. Post-Deployment Verification Checklist

1. **Health check:** Visit `https://<your-site>.netlify.app/api/health` and confirm `{ "ok": true, "storageMode": "postgres" }` (or `"supabase"`).
2. **Storefront load:** Confirm products, categories, catalogs, and payment methods load cleanly on desktop and mobile.
3. **Order placement:** Place a test Cash on Delivery order and confirm:
   - Server assigns a unique order number (`MP-...`).
   - Total matches authoritative server prices + shipping rules.
   - Tracking page (`/track`) shows status without exposing address, phone, email, or payment proof.
4. **Admin Panel login:** Click **Admin Panel** (or open `/admin`), sign in with your password (`ADMIN_PASSCODE` initially, or your updated password saved from Admin → Store & Security), verify the test order appears, change a product or setting, refresh, and confirm persistence from Supabase.
5. **Online payment verification:** Place a test JazzCash/EasyPaisa order and confirm it starts as `pending_verification` / `pending` and can only be marked `verified` by an authenticated admin.
6. **Optional Email OTP 2FA:** If Resend is configured, enable **Email OTP 2FA** inside Admin → Security and test login + code verification.
7. **Server backup:** Use **Download Backup** inside Admin Panel to export a full JSON snapshot from the database.
