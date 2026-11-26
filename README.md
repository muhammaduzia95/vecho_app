# Vecho merchant dashboard (app.vecho.pk)

Next.js 16 app for store owners: orders, products, customers, reviews, menus, videos, store design and settings.
It uses the **same MySQL database** as admin.vecho.pk and vecho.pk. Photos go to **Cloudflare R2**.

## 1. Database (once)
phpMyAdmin → your Vecho database → **Import** → `db/003-merchant-app.sql`, then `db/004-action-plan.sql` (or run `npm run db:migrate`).
(Needs `schema.sql` and `002-website.sql` from the admin repo to be imported already.)

## 2. Cloudflare R2 (photos)
1. R2 → your bucket (e.g. `vecho-media`) → **Settings → Public access**: connect a custom domain such as `media.vecho.pk` (or turn on the r2.dev URL).
2. R2 → **Manage API tokens → Create API token** → *Object Read & Write*, only this bucket.
3. Copy the Account ID, Access Key ID and Secret Access Key into the variables below.

Without R2 variables uploads go to the `uploads/` folder: local testing only. On Vercel uploads are refused until R2 is set.

## 3. Vercel
Vercel → Add New → Project → import this repo (Next.js, auto). Domain: `app.vecho.pk`. Full guide: `DEPLOY-VERCEL.md`.
Environment variables (see `.env.example`):

| Variable | Value |
|---|---|
| `DATABASE_URL` | same as the admin (remote MySQL host, not `localhost`) |
| `APP_SECRET` | **same value** as admin and storefront (encrypts AI key + courier passwords) |
| `COOKIE_DOMAIN` | `.vecho.pk` (also on vecho.pk so one login works on both) |
| `WEBSITE_URL` | `https://vecho.pk` |
| `STORE_BASE_DOMAIN` | `vecho.pk` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | from step 2 (**required** on Vercel) |
| `STORE_IP`, `STORE_CNAME_TARGET` | values Vercel shows in the vecho-store project → Domains |
| `VERCEL_TOKEN`, `VERCEL_STORE_PROJECT_ID`, `VERCEL_TEAM_ID` | optional: auto-adds merchants' own domains to the storefront project |

Product Studio AI (descriptions, SEO, captions) is configured in **Admin → AI & Studio** (provider, key, prompts). No key here.
Couriers: merchants link Leopards / TCS in **Settings → Couriers**, then book, track, print airway bills and cancel from the order page.

## Try it locally
```
cp .env.example .env      # fill DATABASE_URL
npm install
npm run db:migrate        # creates the tables
node scripts/seed-demo.mjs demo@vecho.pk "Demo-Pass-2026"   # sample store (never on live data)
npm run dev               # http://localhost:3002
```

## What's live vs Coming soon
Live: orders (confirm on WhatsApp, ship, deliver, returns, packing slips, manual orders, CSV), products (variants, photos, video link, bulk edit, CSV import/export), categories, menus, inventory, customers, reviews, discounts, analytics, social videos, pages, policies, store design, WhatsApp settings, checkout thank-you WhatsApp button, COD + manual JazzCash/Easypaisa/bank transfer, custom domain check, plan renewal.

Coming soon: payment gateways, courier booking, automatic WhatsApp messages, Vecho AI, automations, apps, staff logins, email alerts, AI photos/ads/videos.

The storefront (name.vecho.pk) reads these same tables; it is a separate app.
