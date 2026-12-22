# Beauty Salon Database

PostgreSQL schema and demo data for the salon backend.

```
migrations/001_init.sql        tables, indexes, booking conflict index
seeds/001_demo_content.sql     Ladies Corner salon settings/theme, services,
                               workers, gallery, reviews, FAQs
```

Apply from the backend folder:

```bash
cd ../backend
cp .env.example .env   # set DATABASE_URL and OWNER_* first
npm run migrate        # tracked in schema_migrations, safe to re-run
npm run seed           # idempotent demo content + owner from .env
```

Notes:

- The owner account is **not** in the SQL seed. `npm run seed` creates or
  updates it from `OWNER_USERNAME` / `OWNER_EMAIL` / `OWNER_NAME` /
  `OWNER_PASSWORD` in `backend/.env`, storing only a bcrypt hash.
- Re-running the seed does not duplicate demo rows and does not overwrite
  owner edits. Delete the demo rows first if you want a fresh copy.
- Booking conflict prevention lives in the schema as a partial unique
  index: one active (`pending`/`confirmed`/`finished`) booking per
  worker + date + start time. `cancelled`/`no-show`/`released` bookings
  do not block slots. The API also checks time-range overlap and blocked
  slots inside a transaction.
- Demo phone, email and images are placeholders — replace them from the
  owner dashboard (settings, services, workers, gallery) before going live.
