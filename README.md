# DealShelf — Affiliate Marketing Platform

A full-stack, mobile-responsive Affiliate Marketing Platform built with **React**, **Vite**, **modern CSS**, **Lucide Icons**, and **Supabase** (Auth, PostgreSQL, Storage, Edge Functions, and Row Level Security).

## 1. Setup Steps

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your public Supabase credentials (never add `service_role` keys to frontend env vars):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   VITE_SITE_URL=https://yourdomain.com
   VITE_CLICK_TRACK_URL=https://YOUR_PROJECT_REF.supabase.co/functions/v1/track-click
   ```
3. Run the SQL migrations in order inside the **Supabase SQL Editor** (or via `supabase db push`):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_storage_buckets.sql`
   - `supabase/migrations/004_seed_data.sql`
4. Create an account via `/register`, then grant yourself the `admin` role in SQL Editor:
   ```sql
   update public.user_roles
   set role = 'admin'
   where user_id = (select id from auth.users where email = 'you@example.com');
   ```
5. Deploy optional Edge Functions for server-side click tracking, sitemap XML, and scheduled deal expiry:
   ```bash
   supabase functions deploy track-click
   supabase functions deploy sitemap
   supabase functions deploy expire-deals
   ```
6. Start the development server:
   ```bash
   npm run dev
   ```

## 2. Deployment (Vercel)

- Connect the repository to Vercel.
- Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`, and optional `VITE_CLICK_TRACK_URL` in Project Environment Variables.
- `vercel.json` is preconfigured with SPA rewrites, security headers, and immutable asset caching.

## 3. External Affiliate API Approvals Required

The platform works completely with manually curated affiliate links and CSV-exportable click analytics. Automated live pricing, stock checks, and confirmed commission/sales reporting require official program approval and server-side API credentials for each retailer:
- Amazon Associates / Product Advertising API (PA-API 5.0)
- Flipkart Affiliate API
- Myntra / Ajio / Croma affiliate networks (e.g., CueLinks, Admitad, Impact, CJ, EarnKaro)
