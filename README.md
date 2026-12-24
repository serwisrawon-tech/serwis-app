# Serwis: auto workshop app

A web app for a car workshop. Each car is a project that moves through divisions (mechanics, body work, paint shop, electrics). Technicians use their phones in Uzbek, the manager and the owner use a Polish or Russian panel.

- **Technicians** (`/t`): their division's jobs, Accept / Problem found / Done, photos from the camera, parts used, time spent. They never see prices or client contact details: the database blocks it, not only the screen.
- **Manager** (`/m`): board by status with a division filter, car intake where each division's work is written by hand, prices typed per car, parts typed in with supplier and netto/VAT/brutto, decisions on reported problems, handing over with payment.
- **Owner** (`/o`): revenue, profit, parts cost, payments, by division, by day, per car and per technician; job suggestions; people and PINs.

Stack: Next.js 15, Supabase (Postgres, Auth, Storage), hosted on Vercel.

## Setup (about 15 minutes, once)

### 1. Supabase
1. supabase.com → **New project**. Region: **Central EU (Frankfurt)**. Save the database password somewhere safe.
2. **SQL Editor** → New query → paste `supabase/migrations/0001_init.sql` → **Run**. Then do the same, in order, for `0002_optional_plate.sql` `0003_custom_jobs.sql`, `0004_parts_to_order.sql`, `0005_parts_wait_payouts.sql` and `0006_job_order.sql`. Together they create the tables, security rules, photo storage and a list of job suggestions.
3. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email" (people get logins from the owner, nobody signs up alone). Also turn off **Allow new users to sign up**.
4. **Project Settings → API**: copy the **Project URL**, the **anon / publishable** key and the **service_role / secret** key.

### 2. Vercel
1. vercel.com → **Add New → Project** → import this GitHub repository.
2. Under **Environment Variables** add:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_ANON_KEY` = anon / publishable key (the `NEXT_PUBLIC_` names also work)
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role / secret key (keep it secret)
3. **Deploy**. After a minute the app is live at `https://<name>.vercel.app`. A custom domain can be added under Settings → Domains.

### 3. First start
1. Open the site: it shows **Pierwsze uruchomienie**. Create the owner account (login + password).
2. Log in → **Ludzie**: add the manager and each technician with a login, a 6-digit PIN and a division.
3. **Katalog usług**: edit the list of services picked at intake (no prices: every job and part is priced by hand on the car).
4. **Ludzie**: set each technician's share (% of the net labour price). **Wypłaty** then calculates what to pay per week or month.
4. Technicians open the site on their phones, log in once, and add it to the home screen (Share → Add to Home Screen) so it opens like an app.

## Running locally
```
cp .env.example .env.local   # fill in the three values
npm install
npm run dev
```

## Backups
Supabase makes daily backups on paid plans. On the free plan, export the database regularly (Database → Backups) or upgrade before going live with real money.

## Where things are
- `supabase/migrations/0001_init.sql`: tables, security rules, technician actions, price list seed
- `app/t`: technician screens · `app/m`: manager · `app/o`: owner · `app/actions.js`: user management (server only)
- `lib/i18n.js`: all texts in PL / RU / UZ
