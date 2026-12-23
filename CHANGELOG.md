# Changelog

## 0.2.0-alpha.4 — Refinement

### Added

- Random initial wealth mode for new wallets: a log-uniform integer USD amount between 1,000,000 and 1,000,000,000,000 inclusive, persisted once as exact six-decimal atomic units.
- Settings control for random versus fixed initial wealth, with fixed mode retaining the configurable initial credit.
- Wallet reset records previous and next atomic balances in the adjustment ledger.
- Configurable feed parse limit (default 200, ceiling 500) replacing the hardcoded 40-item cap, with source-side truncation detection surfaced in refresh status.
- Locale-aware amount parsing: thousand separators (comma, period, space, apostrophe), locale-specific decimal separators, and unambiguous rejection of multi-separator input.
- Cross-tab state synchronization via BroadcastChannel with stale-state detection and a reload action.
- Static export preview server (`npm start`) replacing the incompatible `next start`.
- Unified verification entry point (`npm run verify`).

### Changed

- Fresh wallets now start with a random simulated balance by default instead of exactly 1,000,000,000,000 USD.
- Existing v2 and legacy wallets are preserved during migration and normalized to fixed mode so upgrades never re-draw or overwrite balances, orders, favorites, transactions, or custom settings.
- Feed refresh now parses up to 200 items per response (up from 40), retaining all previously imported items.
- Amount input accepts grouped thousands and locale decimal separators while preserving exact atomic-unit accounting.

### Fixed

- Post-merge GitHub Pages deployment is dispatched on the default branch after a token merge, instead of using the raw merge SHA.
- `npm start` no longer fails with "next start" on a static export.

## 0.2.0-alpha.3

Verify committed market fields against the original before activating a migrated revision. A restart must repeat interrupted verification. Extend checkout coverage for quota recovery and 33-digit atomic balances. Simulation only.

## 0.2.0-alpha.2

Migrate the simulated market into IndexedDB and reject stale purchases. Both legacy storage sources remain available for recovery.

All notable changes are documented here. Fitimart is an experimental simulation project and does not follow a stable API or financial-data guarantee.

## [0.2.0-alpha.1] — 2026-11-07

### Added

- Fitimart identity, package metadata, documentation, and Pages path.
- RSS 2.0, Atom, and JSON Feed subscription manager.
- Feed source, subscription, item, refresh state, and product provenance models.
- Direct fetch, configurable public CORS proxy adapters, custom proxy template, validation, size/timeout limits, backoff, and cached-content recovery.
- IndexedDB raw feed cache and translation cache.
- RSS-derived marketplace products and a static-compatible imported-product detail route.
- Exact six-decimal atomic money using BigInt internally and strings in persisted JSON.
- Configurable initial credit, ISO 4217/custom currency display, precision, and pattern.
- Wallet reset adjustment records that preserve ledger history.
- Browser-language detection, manual override, English and Simplified Chinese interface support.
- Optional MyMemory translation with original-text fallback.
- Gold-coin purchase celebration, animated balance, and reduced-motion behavior.
- Schema v2 storage, legacy migration, migration backups, and JSON export/import.
- Deterministic feed, money, storage, proxy, translation, and localization tests.
- Offline Chromium acceptance and separate live-service acceptance.
- GitHub Pages subpath verification.
- Scheduled/manual live-feed workflow and tagged release workflow.

### Changed

- Local active storage key is `fitimart-marketplace-v2`; `mini-market-demo-v1` remains migration-only.
- Default wallet initialization uses exact `1,000,000,000,000 USD`.
- Cart, checkout, receipt, backing, wallet, and product calculations use atomic strings.
- Pages workflow name and deployment URL now target Fitimart.

### Preserved

- Curated catalogue and future concepts.
- Existing balances and ledger records through migration.
- Favorites, watched concepts, collections, user concepts, cart, and backings.
- Simulation-only commerce boundary.

### Known limitations

- Public proxy and translation availability is not guaranteed.
- Imported feed parsing retains the newest 40 entries per refresh.
- No backend authority, cross-device sync, or inter-tab transaction lock.
- Interface localization is currently English and Simplified Chinese.
