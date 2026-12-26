# Market migration and recovery

Baseline 7f97ae3f436c42645dc5cb576e30810f4dd335f8 follows v0.2.0-alpha.1. The diff spans the app, components, library, tests and tooling. The original release and the branch both use browser-local simulated atomic amounts.

On first load lib/storage.ts validates fitimart-marketplace-v2 or converts mini-market-demo-v1. Both original values stay untouched. IndexedDB fitimart.market v1 holds one record per field in state plus a revision. The provider and StorageService commit changed fields and revision together. Startup reopens a read transaction and compares the migration result. A concurrent initializer uses the winning revision. A stale tab cannot publish a debit. Reload after a conflict or storage error and check orders before retrying. Failed writes invalidate dependent revisions. Async feed imports reject stale snapshots. The ledger arrays still grow and are cloned on settlement.

Language preference remains under fitimart-language. Raw feed and translation caches keep their own databases and the bounded feed fallback. Catalog input, locks and toast state are in memory. No real payment credentials, account authority, cookies, session storage, SQLite or OPFS are involved. Feed URLs, reading choices and custom proxy settings can be sensitive. Keep exports private.

Use Settings to export the complete v2 market before reset or downgrade. Import in a fresh profile and compare balance, orders and sources. Derived caches are separate. Reset replaces active state and retains migration sources. Older builds see only the old snapshot and may lack quota for a newer export. Do not clear the shared origin. Names are collision guards only. Origin-wide estimates cannot reserve room and an automatic persist request would cover sibling apps. Keep a file backup.

## Axiology worlds

An absent world means Agora with fixed base prices. A read alone never writes a new balance. The v2 record store accepts optional world metadata, parked states, named shelves and personal artwork. Switching swaps the complete active state with a flat parked entry inside the same revision-checked transaction. Imports validate every parked entry and require unique IDs and exactly one default. No downgrade path writes from an older app are supported. Close other versions before switching.

Create starts with the built-in catalog. Duplicate copies the active state and subscription preferences into a distinct ID. Configuration export contains the name, pricing rule and economy including starting credit. Import creates another world without orders or subscriptions. The Settings backup includes all worlds and personal images. A full reset affects every world. World reset discards only the active world's local records and reuses its initial wealth policy. Settings wallet reset retains the ledger.

Language, layout and motion preferences are browser-wide. Read markers use a per-world localStorage key, retaining the old default key. Read markers and shared raw-response and translation caches are outside the market backup. They can survive a world reset. A tab becomes stale when another commits a switch. Reload to follow the active world. Export before destructive actions.

## Assurance verification

Run `node scripts/check_storage.cjs` from a full checkout with the six historical release tags available. Set `PLAYWRIGHT_CORE` to the Playwright driver package directory as shown in [CI](../.github/workflows/ci.yml). This loads the historical modules directly in isolated contexts and exercises real IndexedDB commits, interruptions, stale revisions and exports. Use `python scripts/check_assurance.py out` after the root build to exercise the settings and checkout interfaces.

## Evidence

Run npm test, npm run typecheck, npm run lint, npm run build and python scripts/check_browser.py with Playwright. Browser tests cover stale and repeated checkout, rollback after injected quota failure, a v1 wallet and historical receipts. Use an empty profile for measurements. Windows Chromium 1260, performance.now, one run in ms, synthetic feedItems with id and 500 ASCII title characters, 33-digit balance. Original JSON stringify/set and get/parse versus first read including migration, favorite-only transaction and reopen. Full state and export/import matched.

|Items|Old write / read|Migration|Write / reopen|
|---|---|---|---|
|100|0.8 / 0.2|5.8|0.4 / 1.0|
|5000|16.6 / 1.8|32.7|0.8 / 5.8|

The old startup was a synchronous read. Reopen includes a database connection and validation. Writes happen on actions, with no autosave timer. Offline fixtures do not establish live feed or provider availability.

## Alpha.3 qualification

The migration transaction stores an object revision containing the prepared UUID. A fresh transaction must read and match every field before the UUID is made active as a string. Restart repeats verification. A serialized IndexedDB write checks for an existing revision before drawing a balance, including in browsers without Web Locks. The preparation marker identifies whether a legacy source must match. A different original or a damaged candidate stops activation. Preserve the profile and original export if this happens. Already active revisions remain valid. Before upgrading or downgrading, export the complete marketplace JSON from Settings and keep a copy. A previous v2 reader may import compatible v2 JSON. The v1 demo cannot represent all receipts or exact amounts. Avoid opening older clients during migration. Later edits to a legacy key do not replace active records.

In Chromium, two writers attempted a synthetic RSS update and checkout from the same revision. One commit won. Reloading the losing writer and retrying retained both exactly once. Reusing the order ID was rejected. A separate UI test aborts at the orders field after the wallet write, reloads and submits once. The 33-digit balance assertion uses integer arithmetic.

Single-run synthetic ledger stress at 100, 1,000, 5,000 and 10,000 orders compared every reimported state field and checked the next debit. At 10,000 the backup occupied 5,338,844 bytes. Bulk commit took 10.1 ms, startup read 11.3 ms, export plus import and comparison 26.3 ms, settlement commit 11.6 ms and an unrelated favorite update 3.6 ms. Settlement still copies the affected ledger arrays. These measurements do not justify splitting the order transaction.
