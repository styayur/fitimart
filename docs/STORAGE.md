# Market migration and recovery

Baseline 7f97ae3f436c42645dc5cb576e30810f4dd335f8 follows v0.2.0-alpha.1. The diff spans the app, components, library, tests and tooling. The original release and the branch both use browser-local simulated atomic amounts.

On first load lib/storage.ts validates fitimart-marketplace-v2 or converts mini-market-demo-v1. Both original values stay untouched. IndexedDB fitimart.market v1 holds one record per field in state plus a revision. The provider and StorageService commit changed fields and revision together. Startup reopens a read transaction and compares the migration result. A concurrent initializer uses the winning revision. A stale tab cannot publish a debit. Reload after a conflict or storage error and check orders before retrying. Failed writes invalidate dependent revisions. Async feed imports reject stale snapshots. The ledger arrays still grow and are cloned on settlement.

Language preference remains under fitimart-language. Raw feed and translation caches keep their own databases and the bounded feed fallback. Catalog input, locks and toast state are in memory. No real payment credentials, account authority, cookies, session storage, SQLite or OPFS are involved. Feed URLs, reading choices and custom proxy settings can be sensitive. Keep exports private.

Use Settings to export the complete v2 market before reset or downgrade. Import in a fresh profile and compare balance, orders and sources. Derived caches are separate. Reset replaces active state and retains migration sources. Older builds see only the old snapshot and may lack quota for a newer export. Do not clear the shared origin. Names are collision guards only. Origin-wide estimates cannot reserve room and an automatic persist request would cover sibling apps. Keep a file backup.

## Evidence

Run npm test, npm run typecheck, npm run lint, npm run build and python scripts/check_browser.py with Playwright. Browser tests cover stale and repeated checkout, rollback after injected quota failure, a v1 wallet and historical receipts. Use an empty profile for measurements. Windows Chromium 1260, performance.now, one run in ms, synthetic feedItems with id and 500 ASCII title characters, 33-digit balance. Original JSON stringify/set and get/parse versus first read including migration, favorite-only transaction and reopen. Full state and export/import matched.

|Items|Old write / read|Migration|Write / reopen|
|---|---|---|---|
|100|0.8 / 0.2|5.8|0.4 / 1.0|
|5000|16.6 / 1.8|32.7|0.8 / 5.8|

The old startup was a synchronous read. Reopen includes a database connection and validation. Writes happen on actions, with no autosave timer. Offline fixtures do not establish live feed or provider availability.
