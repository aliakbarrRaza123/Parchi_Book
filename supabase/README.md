# Parchi Book — D2 Supabase
This is a cleaned, manual SQL Editor setup matching the D2 JavaScript client
(`src/lib/api.js`, `formatV3.js`, `formatV4.js`, `ledger.js`, `errors.js`).
It is not a Supabase CLI migration history. If you already maintain a CLI migration
history, keep its applied migration files/identifiers and review a new forward
migration separately; do not reset the remote migration history or run db reset/push
against a live database on the basis of this folder.

## Which file to use?
- Existing, working Supabase project: run **verify_security.sql** (read-only) first.
  It shows the columns, RLS, storage policies, RPC definitions and effective grants.
  If D2 already works, do not apply any schema-changing SQL just to clean Git.
- Existing project needing an upgrade: **upgrade-existing.sql** is one transaction
  for the previously supplied Parchi Book V1/V3 or PB4 layouts. Back up database
  and attachments, inspect the live schema and test on a clone first. Run the
  whole file once, only after reviewing compatibility. Never run old scripts too.
  It replaces known obsolete checks/RPCs/policies and preserves every existing
  customer, entry, stored hash and photo object. It configures the private parchis
  bucket. Unexpected incompatible constraints/data can abort the transaction;
  do not disable checks or rewrite data to force it through.
- Brand-new Supabase project: **schema.sql** is the complete fresh D2 setup.
  Run once, never on an existing ledger. It expects standard Supabase auth/storage
  schemas and API roles. No separate setup or PB3/PB4 script is needed.
- **inspect-existing.sql**: additional read-only metadata inventory. For both
  inspection scripts run sections separately if the SQL Editor displays only
  the last result.

## Final contract
- customers: owner-scoped select + insert; entries: owner-scoped select only.
- RPCs: append_verified_entry (goods, payment, paid now; PB3), edit_verified_entry
  and cancel_verified_entry (append-only PB4). The latter use PB001–PB006 as in
  the app. An existing V1 writer and old paid-sale writer are disabled.
- No rehashing of old rows; PB3/PB4 preserve the exact JSON field order and UTC
  microseconds. Older V1/V2 records still have historical integrity limitations.
  No claim is made that a privileged database owner cannot rewrite the chain.
  The app's device checkpoint/independent receipt is needed to detect such changes.
- Photo digest is supplied by the client, stored in the ledger, and rechecked when
  the app downloads the actual photo. SQL verifies the object's owned path and
  existence, not its bytes. Storage policies block normal app users from updating
  or deleting objects in the private bucket.

## Local tests (no production database connection)
From the React Native project root (with actual final src present), install local
test dependencies and run:
```powershell
npm install --save-dev @electric-sql/pglite@0.6.4 esbuild@0.28.2
node supabase/tests/migration.test.mjs
```
If you install them, commit the resulting package.json and package-lock.json.
The test creates isolated embedded PostgreSQL databases with mocked Supabase
auth/storage schemas, tests fresh setup, upgrades including PB4 reruns,
actual SQL-to-JS hash parity, edit/cancel, old row preservation, grants, RLS and
storage policy behavior. It does NOT connect to the hosted Supabase project,
exercise real HTTP/PostgREST or upload image bytes, or test true concurrency.
Use the APK on a test account to verify the actual hosted backend.

## Repository replacement
Back up the old supabase folder outside the repository and replace the entire
folder with this one (do not merge it). It intentionally removes conflicting
historical setup/paid-now/PB3/PB4 scripts and duplicate verification files.
The old scripts remain in prior Git commits. Cleaning the repository does not
change Supabase or require resetting/creating a new database.
