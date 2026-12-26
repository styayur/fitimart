# Axiology qualification

Base 94b4370f49bca907a30f3f57d4623cc4b67dc66a on top of [Agora](../v0.2.0/RELEASE-CHECKLIST.md). High risk due to settlement, storage, interface and publication changes. The portfolio gate workflow named in AGENTS.md was absent at baseline. Apply the active rulesets, verify the exact PR commit, resolve threads and compare the squash tree. The release and live checks below require separate evidence. This table defines criteria and does not assert future results.

[Desktop](desktop.png) · [Mobile](mobile.png) · [Design](../../ARCHITECTURE.md) · [History](../../../CHANGELOG.md)

|Gate|Acceptance evidence required|
|---|---|
|A01|Fetch main, inspect rules and latest, check:version across package, lock, UI and changelog|
|A02|check_storage.cjs with six historical releases including v0.2.0. Preserve exact wallet, orders and revision on repeated open|
|A03|check_axiology.py at 390, 1024, 1440 and 1920 in both languages, check_visual.py plus screenshot review|
|A04|Global search, persisted layouts, detail and empty RSS filter in check_axiology.py|
|A05|check_browser.py and check_assurance.py for bag, direct purchase, quota rollback, duplicate, stale tab and receipt|
|A06|money-commerce tests, 33-digit browser case and one-millionth direct buy|
|A07|Nine original editions, typed catalog and exported product routes. Upload, reject and remove a local cover|
|A08|axiology.test.mjs for every pricing mode and invalid configurations|
|A09|Deterministic per-ID draws and scenario ordering, independent Python example|
|A10|Activate, fork, import, reset, delete and switch back with intact orders and cart. Reject invalid parked states|
|A11|Check purchased and favorite states, named groups, persistence, archive navigation, read filters and receipts|
|A12|Fixture parser, proxy, translation, fallback and OPML tests. Live checks tracked independently|
|A13|Lab event logging off by default, optional selections, source masking and unchanged shopping state|
|A14|CSV protection, JSON round trip, replay transition validation and synthetic Python analysis|
|A15|URL policy, HTML text reduction, request bounds, local-only covers, keyboard, contrast and reflow checks|
|A16|Exact PR and merged CI, audit, unit, types, lint, root, Pages preview, three browser engines and CodeQL|
|A17|Protected squash, absent tag, annotated main commit, source-version check, release workflow, Latest, downloaded tar and checksum, isolated archive test|
|A18|Match deployment SHA and verify production in Chromium with check_axiology.py pages and check_production.py against the downloaded archive|

## Recovery

If a check fails, record the failure and repeat the affected checks after a fix. Preserve all existing tags and assets. Deploy a reviewed forward fix for a production regression. Use Settings backups in an isolated profile to verify restoration. Never clear the shared Pages origin to recover an individual world.
