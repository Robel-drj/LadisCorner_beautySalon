# Hilina Beauty Salon and Spa

Full project for a beauty salon client website and owner dashboard.

- **Frontend:** Angular (`frontend/`)
- **Backend:** Express (`backend/`)
- **Database:** PostgreSQL (`database/`)

Production website with no seed/demo content: the public site shows only data saved in the database, with a loading screen while the backend wakes up. Light coffee with white is the default colour theme; the owner can change website colors, wording, pictures, services, workers and branches from the dashboard.

## Folder structure

```text
beauty-salon/
  frontend/                 Angular customer website + owner dashboard
    src/app/core/           models, API store, auth, theme
    src/app/shared/         shared picture component
    src/app/features/       home, services, gallery, workers, booking, auth
    src/app/features/owner-dashboard/
                            bookings, services, workers, gallery, settings, theme
  backend/                  Express API
    src/config/             environment + PostgreSQL connection
    src/middleware/         auth, validation, errors, rate limiting
    src/modules/            auth, bookings, services, workers, gallery,
                            reviews, faqs, salon-settings, finance, uploads, public
    src/scripts/            migrate (incl. minimal bootstrap), syntax check
    tests/                  backend tests
    uploads/                local-dev owner uploads (production uses Cloudinary)
  database/
    migrations/             PostgreSQL schema
  docs/                     extra notes if needed
```

## Setup

### 1. Create PostgreSQL database

In pgAdmin or psql, create a database and user, for example:

```sql
CREATE DATABASE beauty_salon;
CREATE USER salon_user WITH PASSWORD 'change-this-password';
GRANT ALL PRIVILEGES ON DATABASE beauty_salon TO salon_user;
```

### 2. Backend environment

```powershell
cd backend
copy .env.example .env
```

Edit `backend/.env`:

- Set `DATABASE_URL` or the `PG*` values.
- Set a long random `JWT_SECRET`.
- Set `OWNER_USERNAME` and a strong `OWNER_PASSWORD`.
- Keep `.env` private. Never share it.

### 3. Install, migrate, run backend

```powershell
cd backend
npm install
npm run migrate
npm run dev
```

Backend API: `http://localhost:3000/api`  
Health check: `http://localhost:3000/api/health`

### 4. Install and run frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm start
```

Customer website: `http://localhost:4200`  
Owner login: `http://localhost:4200/owner/login`

Login with `OWNER_USERNAME` / `OWNER_PASSWORD` from `backend/.env`. On a fresh database, `npm run migrate` creates only the owner account and one blank settings row (salon name only) — no services, workers, branches, prices or pictures. Add real content from the owner dashboard. On an existing database, migrate never changes the owner account or saved content.

## Booking conflict and release logic

- A booking holds the worker/date/time while status is `pending`, `confirmed`, or `finished`.
- Booking starts are every 30 minutes (Ethiopian 5:00, 5:30, 6:00…; a smaller owner step is kept, migration 010 caps the old 60-minute setting at 30). Choosing a start shows start, total duration, exact finish, and the next booking start (finish rounded up to the next 30-minute boundary). Example: Ethiopian 5:30 + 2h45 finishes 8:15, so the next booking for that worker can start 8:30.
- Another customer cannot book an overlapping held worker/date/time; overlapping starts are disabled and the backend also rejects conflicts. A same-day start stays bookable until the next half-hour boundary (5:00 until 5:30, 5:30 until 6:00 Ethiopian).
- Day off, outside working hours, and owner-blocked slots are disabled.
- Owner can confirm, cancel, move, finish, mark no-show, add walk-ins, and block slots.
- `finished` still holds the time. Owner must click **Release** to free it.
- `cancelled`, `no-show`, and `released` free the slot.

## Owner full control

From `/owner/login`, the owner manages:

- Bookings, walk-ins, blocked times, release times
- Income & expenses: confirmed booking/package income, partial/full payments,
  refunds, manual income/expenses, recurring rent/salary/utilities,
  monthly budgets, daily cash closing, CSV export and print report
- Salon name, tagline, phone, Telegram, address, opening hours, open days, booking start step (max 30 minutes), main picture
- Services: name, category, description, price in birr, duration, picture, active/visible
- Workers: add/edit/remove, name, role, specialties, picture, working days/hours, availability
- Gallery pictures and captions
- Website colors: ready-made themes and custom color pickers with preview, save, reset

Changes saved through the API/database appear on the customer website.

## Pictures

- No picture is shown by default. Empty picture fields render a neutral placeholder until the owner uploads or pastes a real picture.
- Owner can use image URLs or upload pictures through the backend upload endpoint. Production uploads are stored permanently in Cloudinary (`CLOUDINARY_*` backend env vars); local development without those values uses `backend/uploads/`.
- Pictures fill their frame with `object-fit: cover` and owner focus/zoom framing; they are never stretched and there are no blurred sides.

## Tests

```powershell
cd backend
npm test
npm run check

cd ..\frontend
npm run build
```

## Notes

- Do not commit or share `backend/.env`, `node_modules/`, or build output.
- Before giving the site to the client, enter the real phone, location, prices, workers, services, branches and pictures in the owner dashboard, and use a strong private owner password.
- For public deployment, use HTTPS, a strong owner password, database backups, and a production `JWT_SECRET`.

## Income & expense tracker

Owner dashboard → **Income & expenses** (owner login only).

- Pending bookings do not count as income. When the owner confirms a
  booking/package or adds a confirmed walk-in, exactly one expected
  income entry is created from the booking price snapshot. Confirming
  again does not double-count.
- **Booking payments** shows unpaid / partially paid / paid, received
  amount and balance due. Use **Mark fully paid** or **Record partial**,
  choose Cash, Telebirr, Bank transfer, Card or Other, and save.
  Tips can be added with a payment.
- Cancelled/no-show unpaid income becomes void. If money was already
  paid, it stays visible as **refund due** until the owner records the
  refund; it is never silently deleted.
- **Entries** adds manual income (product sale, deposit, other) and
  expenses (rent, salary, supplies, utilities, transport, marketing,
  maintenance, tax/fee, other, or a custom category), with branch,
  worker, customer/vendor, payment method/date, reference/receipt and note.
- **Overview** separates expected income, received income, outstanding
  balance, expenses, net profit (received − expenses) and projected net
  (expected − expenses), with Today / This week / This month / Last month /
  Custom filters, chart, category/service/worker/branch breakdowns and
  daily cash closing by payment method.
- **Recurring & budgets** stores monthly rent/salary/utility reminders.
  Mark paid creates the expense and moves the reminder to next month.
  Monthly category budgets warn near and over the limit.
- Export CSV uses the current filters. Print report prints the overview.
- Existing confirmed/finished bookings are backfilled once as unpaid
  expected income by migration 008. Released bookings are not backfilled
  because the old data cannot prove they were confirmed/finished first.
## Multi-service and package booking

Customers can tick several items across **Packages, Hair, Makeup and Nails** in the booking dropdown. The page shows every selected item, combined total price and combined duration live (for example Hair colour + Party makeup + Gel polish + Weekend glow). Availability uses the combined duration. Workers who can do every selected service/package are preferred; if nobody can do everything, the main worker is chosen by the longest selected service (tie: higher price, then first selected) and the salon arranges the shorter services — the customer is not blocked. Example: Albaso / Shuruba styling (120 min) + Everyday makeup (45 min) chooses a hair main worker for the combined 165 minutes. The backend recalculates price/duration, stores each item snapshot in `booking_services` (migration 009), and finance creates one combined expected-income entry.
