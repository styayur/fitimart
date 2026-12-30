# Changelog

## Unreleased

- Keep originals and cached translations readable during service limits. Show the retry time and resume optional automatic translation after the pause.

## 0.3.0 — Axiology

- Explore a bilingual storefront, gallery and compact catalog with local illustrated editions, saved layouts, discovery orders and personal collections.
- Try eight exact pricing rules in independent market worlds. The default market keeps existing Agora data. New receipts preserve product snapshots.
- Run optional local choice sessions with versioned protocols, seeded ordering, consent-based event export and deterministic replay. See the [Research Kit](research/README.md).
- Review the [acceptance matrix](docs/acceptance/v0.3.0/RTM.md) and [storage boundaries](docs/STORAGE.md) before restoring a backup. All transactions are simulated.

## 0.2.0 — Agora

The first stable release promotes the Assurance candidate with the same marketplace behavior, storage schema and dependency versions. It includes precise simulated settlement, recoverable migration, bounded feed refresh, bilingual wallet controls and direct purchases. See the [release record](docs/acceptance/v0.2.0/RELEASE-CHECKLIST.md) for checksums and qualification.

## 0.2.0-rc.1 — Assurance

### Added

- Buy now settles one eligible item without disturbing the bag. Repeat attempts on a purchased item are rejected.
- Random wallets support inclusive whole-dollar limits. Wallet reset uses six-decimal atomic units and records the exact adjustment.
- Feed refresh supports cancellation and distinguishes a local import limit from publisher pagination.

### Fixed

- Open purchased feed items from the collection and command palette using the exported detail route. Supply missing dotted prefetch paths in Windows exports.
- Restore pre-random wallets without redrawing. Recover interrupted initialization without Web Locks and reject inconsistent backups before replacing local data.
- Keep exact receipt values, currency snapshots and archived feed prices. Avoid duplicate entries and prioritize unseen items in oversized feeds.
- Preserve Retry-After during cache recovery, retry unsupported conditional requests without validators and retain the full translation input.
- A JSON Feed with more than the 500-item ceiling now reports its true `totalParsed` and sets the `truncated` flag at the ceiling, matching the RSS/Atom path and the documented parse-limit contract (`docs/RSS.md`).

### Tests

- Added deterministic coverage for the JSON `>500` truncation regression, the public-proxy fallback `=> DEGRADED` status model, and `randomInitialCreditAtomic` boundary/determinism (invalid-source rejection, minimum at draw 0, near-maximum).

## 0.2.0-beta.2 — Consolidation

### Added

- Release identity gate (`npm run check:version`): package.json, package-lock.json, `lib/version.ts`, and the newest CHANGELOG entry must agree before verification passes.
- Unified verification tiers: `npm run verify` (deterministic checks + production build) and `npm run verify:full` (adds offline browser acceptance).
- Settings panel displays the running app version.

### Changed

- Version metadata unified to 0.2.0-beta.2 across package.json, package-lock.json, CHANGELOG, and UI version source.
- CHANGELOG now records the 0.2.0-beta.1 Circulation release retroactively, with its known identity gaps disclosed.

## 0.2.0-beta.1 — Circulation (2026-12-23, prerelease, recorded retroactively)

Release: https://github.com/styayur/fitimart/releases/tag/v0.2.0-beta.1 (prerelease, no release assets). Tag object `2481154bf35ebe22c72cf48f4c29eed8eb021fb6` → commit `dddbff2800c4e50d6b654c1cb8f75335f85cc15b`.

### Added

- Feed health summary (active subscriptions, total items, error count) and bulk "refresh all due" (PR #63).
- Smooth button transitions, active-press feedback, card hover lift, and focus-visible outlines for keyboard navigation (PR #64).

### Known identity gaps (fixed in 0.2.0-beta.2)

- package.json still read 0.2.0-alpha.4 and package-lock.json 0.2.0-alpha.3 at the beta.1 tag.
- The beta.1 tag commit never entered remote `main`; the release workflow run 51390461289 failed its "tag is on main" check, and the release was created manually without assets.
- `npm run verify` did not include browser acceptance.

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
