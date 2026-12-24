# Beauty Salon Backend

Express + PostgreSQL API for the Hilina Beauty Salon and Spa public website and
owner dashboard. Responses are plain JSON (arrays/objects, string IDs) in
the shapes the frontend models use; errors are
`{ "error": { "code", "message", "details?" } }`.

## Run it

```bash
cd backend
npm install
cp .env.example .env   # set DATABASE_URL, JWT_SECRET, OWNER_* values
npm run migrate        # migrations + minimal fresh-DB bootstrap
npm run dev            # http://localhost:3000/api  (npm start for production)
npm test               # unit/HTTP tests, no database needed
npm run check          # node --check on every JS file
```

PostgreSQL must be running and the database in `DATABASE_URL` must exist
(`createdb beauty_salon`). The owner logs in with `OWNER_USERNAME` / `OWNER_PASSWORD` from `.env`.
On a fresh database, `npm run migrate` creates that owner account
(password stored only as a bcrypt hash) and one blank settings row;
it inserts no salon content. On an existing database it never changes
the owner account or saved content.

## Layout

```
src/
  server.js  app.js
  config/       env.js, db.js (pg pool + transactions)
  middleware/   auth (JWT), validate (zod), rateLimit, errorHandler, asyncHandler
  shared/       errors, time, utils, validation, dbHelpers
  modules/
    auth/            owner login
    bookings/        bookings, availability, blocked slots, conflict prevention
    services/  workers/  gallery/  reviews/  faqs/
    salon-settings/  site content, opening hours, theme
    finance/         owner-only income/expenses, booking payments,
                     recurring expenses, budgets, CSV export
    uploads/         owner image uploads (multer -> Cloudinary; local disk fallback in dev)
    public/          GET /site aggregate
  scripts/      migrate.js, bootstrap.js, check-syntax.js
tests/          node:test suites (no DB required)
uploads/        local-dev uploaded images, served at /uploads/<file>
```

Each module is `*.routes.js` → `*.controller.js` → `*.service.js` →
`*.repository.js` (parameterized SQL only) with `*.validation.js` schemas.

## API

Public (no login):

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/site` (also `/api/public/site`) | settings, theme, services, workers, gallery, reviews, faqs, branches (active) |
| GET | `/api/settings`, `/api/theme` | salon content / theme colours |
| GET | `/api/services`, `/api/workers`, `/api/gallery`, `/api/reviews`, `/api/faqs`, `/api/branches` | active/published only; `?category=` on services/gallery; workers include `branchId` + `branchName` |
| GET | `/api/services/:id`, `/api/workers/:id`, `/api/gallery/:id` | |
| GET | `/api/availability?date=YYYY-MM-DD&workerId=&serviceId=&branchId=` | half-hour slots with `time`, `finishTime`/`endTime`, `nextAvailableTime`, `available` + `availableWorkerIds`; `workerId=any` allowed |
| POST | `/api/bookings` | `{serviceId, workerId\|"any", branchId?, date, time, customerName, phone, email?, notes?} — `branchId` derived from the worker when omitted; must be active and match the worker's branch` → booking with `code`, status `pending` |
| POST | `/api/bookings/cancel` | `{code, phone}` |
| POST | `/api/bookings/lookup` | `{code, phone}` → booking |

Owner (`Authorization: Bearer <token>` from `POST /api/auth/login`
with `{username, password}` or `{email, password}`; `GET /api/auth/me`):

| Method | Path | Notes |
| --- | --- | --- |
| GET/POST | `/api/owner/bookings` | filters `date, from, to, status, workerId, branchId, serviceId, q`; POST creates a manual booking |
| POST | `/api/owner/bookings/walk-in` | confirmed walk-in booking |
| GET/PUT/PATCH/DELETE | `/api/owner/bookings/:id` | PATCH accepts `status`, `date`, `time`, `workerId`, `branchId`, customer fields |
| POST/PATCH | `/api/owner/bookings/:id/confirm\|cancel\|finish\|no-show\|release` | status actions |
| PATCH/POST | `/api/owner/bookings/:id/move` | `{date, time, workerId?}` with conflict check |
| GET/POST | `/api/owner/blocked-slots` | `{date, time, endTime?\|durationMin?, workerId\|"any", reason}` |
| DELETE | `/api/owner/blocked-slots/:id` | |
| GET/POST, PUT/PATCH/DELETE `/:id` | `/api/owner/services`, `/workers`, `/gallery`, `/reviews`, `/faqs`, `/branches` | full CRUD incl. inactive/unpublished; deleting a branch in use by workers/bookings is refused (409); worker create/update accept `branchId` (defaults to first branch) |
| GET/PUT/PATCH | `/api/owner/settings`, `/api/owner/theme` | partial updates merge |
| GET | `/api/owner/finance` | filters `from,to,branchId,workerId,entryType,category,paymentMethod,status,source,q,groupBy`; summary, chart, breakdowns, entries, payments, recurring, budgets |
| POST/PATCH/DELETE | `/api/owner/finance/entries[/:id]` | manual income/expense CRUD; booking entries are protected |
| POST | `/api/owner/finance/entries/:id/payments` | record payment/refund `{kind?,amount,tipAmount?,paymentMethod,paymentDate,reference?,note?}` |
| POST | `/api/owner/finance/bookings/:bookingId/payments` | record payment/refund for a confirmed booking |
| PATCH/DELETE | `/api/owner/finance/payments/:id` | edit/delete one payment/refund |
| POST/PATCH/DELETE | `/api/owner/finance/recurring[/:id]` | monthly recurring expense reminders |
| POST | `/api/owner/finance/recurring/:id/mark-paid` | creates expense, advances reminder one month |
| POST/DELETE | `/api/owner/finance/budgets[/:id]` | monthly category budgets (POST upserts) |
| GET | `/api/owner/finance/export.csv` | filtered CSV download |
| POST | `/api/owner/uploads` | multipart field `image` (or `file`); JPEG/PNG/WebP/GIF, size limit `MAX_UPLOAD_MB`; production uploads to Cloudinary and returns its `secure_url` as `{url, path, imageUrl}` plus `publicId` |
| DELETE | `/api/owner/uploads/:filenameOrPublicIdOrEncodedUrl` | deletes the Cloudinary picture (or local-dev file); a stored `secure_url#focus=...` may be URL-encoded |

Field shapes match the frontend models, e.g. a service is
`{id, name, category, description, price, durationMin, imageUrl, active}`,
a branch is `{id, name, location, phone, hours, mapUrl, mapQuery, isActive, sortOrder}`,
a booking is `{id, code, serviceId, workerId, branchId, branchName, date, time, endTime, finishTime, nextAvailableTime, durationMin,
customerName, phone, status, notes, walkIn, ...}` with status one of
`pending, confirmed, finished, cancelled, no-show, released`.
`imageUrl` fields accept a full `https://` URL, an uploaded
`/uploads/...` path, or a frontend `assets/...` path. Client-side
temporary IDs in create/update bodies are accepted and ignored; use the
ID from the response.

## Picture storage

Production owner uploads go to Cloudinary so pictures survive Render
restarts/redeploys. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
`CLOUDINARY_API_SECRET`, and optionally `CLOUDINARY_FOLDER=beauty-salon`
in the backend host environment. Keep the API secret backend-only; never
commit it or put it in the frontend. If Cloudinary is missing or partly
configured in production, uploads fail with a clear error instead of using
temporary disk. Local development with no Cloudinary values uses
`backend/uploads/`.

## Booking conflicts

A slot is held by `pending`, `confirmed` and `finished` bookings;
`cancelled`, `no-show` and `released` free it. Creation/move/reactivation
runs in a transaction that locks the worker row and checks time-range
overlap (a 150-minute service blocks later starts) plus blocked slots,
and a partial unique index on `(worker_id, booking_date, start_time)`
for held statuses is the database backstop. Conflicts return
`409 {error:{code:"CONFLICT"|"BOOKING_CONFLICT"}}`. Public bookings must
fall on open days, inside opening hours, on the booking-step boundary
(every 30 minutes; a smaller owner `slotMinutes` is respected and a
larger legacy value is capped at 30 by migration 010), finish by
closing, and not past the next half-hour boundary today (salon
timezone `SALON_TIMEZONE`: Ethiopian 5:00 bookable until 5:30, 5:30
until 6:00). Availability/booking responses carry exact `finishTime`
(start + combined duration) and `nextAvailableTime` (finish rounded up
to the next step boundary; Ethiopian 5:30 + 2h45 → finish 8:15, next
booking 8:30). Owner bookings skip
the schedule checks; pass `"force": true` to book over a blocked slot or
outside a worker's specialties.

## Security

Helmet headers, CORS allow-list (`CORS_ORIGIN`), rate limits (general,
login, booking), zod validation on every input, parameterized SQL,
bcrypt password hashes, JWT owner auth. Set a long random `JWT_SECRET`
and a strong `OWNER_PASSWORD` in `.env`; never commit `.env`.

## Finance rules

Confirming a booking/package (or creating a confirmed walk-in) creates
exactly one expected income entry linked by unique `booking_id`, using
the booking `total_price` snapshot. Pending bookings create none.
Finished/released-after-confirmed income remains. Cancelled/no-show
unpaid income is void; paid money becomes refund due until a refund is
recorded. Moving/editing a booking updates its unpaid income date,
branch, worker, service and amount; reducing the price below money
received flags the excess as refund due. Payments are a ledger
(`finance_payments`), so partial payments, tips, refunds and payment
edits keep an audit trail. Money is PostgreSQL `NUMERIC(14,2)` and
totals are summed in cents. Migration 008 backfills existing
confirmed/finished bookings once as unpaid; released bookings are not
backfilled because prior confirmation cannot be proven.
Multi-service booking: `POST /api/bookings` and walk-in accept `serviceIds: [5,7,11,18]` across Hair, Makeup, Nails and Packages (single `serviceId` still works). Any active services/packages may be combined; duplicates/empty/inactive selections are rejected. Availability accepts `?serviceIds=15,18` or repeated `serviceIds` params. Responses include `serviceIds`, `services[]` snapshots, combined `serviceNames`, `totalPrice`, and `durationMin`. Owner PATCH with `serviceIds` replaces selected services; a plain move preserves snapshots/total. Worker eligibility prefers a worker who can do all selected services; if none exists at the branch, workers who can do the longest selected service (tie: higher price, then first selected) are the eligible main workers, availability/booking still use the combined duration, and `worker_id` stores the main worker. Availability and booking responses include `mainServiceId`, `mainServiceName`, and `mainServiceDurationMin` (availability also `mainWorkerFallback` and `eligibleWorkerIds`). Single-service bookings are unchanged.
