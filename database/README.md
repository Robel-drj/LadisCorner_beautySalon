# Beauty Salon Database

PostgreSQL schema and demo data for the salon backend.

```
migrations/001_init.sql        tables, indexes, booking conflict index
migrations/005_branches.sql    branches table (Branch 1 Wesen/Kota Zero,
                               map search Hilina Beauty Salon; Branch 2
                               Around Salitamret; only if none exist),
migrations/006_branch_map_defaults.sql
                               updates only the old starter placeholder
                               map/location values on existing databases
                               workers.branch_id + bookings.branch_id
                               backfilled to Branch 1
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
- Branches: workers belong to one branch (`workers.branch_id`, defaults to
  Branch 1) and bookings store the worker's branch (`bookings.branch_id`).
  A branch used by workers/bookings cannot be deleted (FK RESTRICT + API
  409); set it inactive instead.
- Demo phone, email and images are placeholders — replace them from the
  owner dashboard (settings, services, workers, gallery) before going live.
