# Beauty Salon Database

PostgreSQL schema for the salon backend. There is no seed/demo data.

```
migrations/001_init.sql        tables, indexes, booking conflict index
migrations/005_branches.sql    branches table + workers.branch_id +
                               bookings.branch_id (no branch rows inserted;
                               owner creates real branches)
migrations/006_branch_map_defaults.sql
                               updates only old starter placeholder
                               map/location values on existing databases
migrations/007_rename_salon_hilina.sql
                               renames old seeded name values to Hilina
migrations/008_finance_tracker.sql
                               owner finance entries/payments, recurring
                               expenses and budgets; backfills confirmed/
                               finished bookings once as unpaid income
```

Apply from the backend folder:

```bash
cd ../backend
cp .env.example .env   # set DATABASE_URL and OWNER_* first
npm run migrate        # tracked in schema_migrations, safe to re-run
```

Notes:

- Minimal bootstrap: `npm run migrate` also creates, only when missing,
  the owner account from `OWNER_USERNAME` / `OWNER_EMAIL` / `OWNER_NAME` /
  `OWNER_PASSWORD` (bcrypt hash only) and one blank `salon_settings` row
  with the salon name. No services, workers, branches, gallery, reviews,
  FAQs, prices or pictures are inserted. Existing owner/settings rows are
  never changed, so redeploys cannot reset owner edits.
- Booking conflict prevention lives in the schema as a partial unique
  index: one active (`pending`/`confirmed`/`finished`) booking per
  worker + date + start time. `cancelled`/`no-show`/`released` bookings
  do not block slots. The API also checks time-range overlap and blocked
  slots inside a transaction.
- Branches: workers belong to one branch (`workers.branch_id`) and
  bookings store the worker's branch (`bookings.branch_id`). The owner
  creates branches in the dashboard before adding workers.
  A branch used by workers/bookings cannot be deleted (FK RESTRICT + API
  409); set it inactive instead.
- Contact details, prices and images start blank; the owner enters real
  details from the dashboard before going live.
- Finance: `finance_entries.booking_id` is unique, so a confirmed
  booking can never create duplicate income. `finance_payments` is the
  payment/refund ledger. No finance seed/demo rows are inserted.
migrations/009_multi_package_booking.sql  booking_services snapshots for one-or-more services/packages per booking; backfills existing bookings
migrations/010_half_hour_booking.sql      caps salon_settings.slot_minutes at 30 (keeps a smaller owner step) so booking starts are every 30 minutes
