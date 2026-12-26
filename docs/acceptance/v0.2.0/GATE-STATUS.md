# Gate ledger · Stable qualification

[Pre-tag snapshot](evidence/pretag.json) saved before creating the annotated v0.2.0 tag on [dd76ffbba0a0c03eaefd2b7d13d39f0f560fa881](https://github.com/styayur/fitimart/commit/dd76ffbba0a0c03eaefd2b7d13d39f0f560fa881). Public Stable asset and post-deploy checks are recorded separately in the [release record](RELEASE-CHECKLIST.md). [RTM](RTM.md) maps the original G series to this ledger.

| Gate | Scope | Evidence | Status |
| --- | --- | --- | --- |
| S01 | Required product behavior | [Matrix](RTM.md) | VERIFIED_EXISTING |
| S02 | Confirmed P0–P2 | [Register](DEFECT-REGISTER.md), D15 and D16 retested on Windows | IMPLEMENTED_VERIFIED |
| S03 | Atomic money and settlement | [Faults](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| S04 | Migration | [Actual tags](MIGRATION-RESULTS.md) | IMPLEMENTED_VERIFIED |
| S05 | RSS, Atom, JSON and live import | [Real services](LIVE-FEEDS.md) | IMPLEMENTED_VERIFIED |
| S06 | Privacy and hostile input | [Review](SECURITY-REVIEW.md) | IMPLEMENTED_VERIFIED |
| S07 | Chromium, Firefox, WebKit | [Downloaded RC](BROWSER-RESULTS.md) | VERIFIED_EXISTING |
| S08 | UI and accessibility | [33 screenshots](evidence/rc-visual.json), [five widths with long titles](evidence/load-after.json) and keyboard CI | IMPLEMENTED_VERIFIED |
| S09 | Performance and sustained use | [Benchmark](PERFORMANCE.md), [30 rounds](SOAK-TEST.md) and native tab events | VERIFIED_EXISTING |
| S10 | Required checks | [PR](https://github.com/styayur/fitimart/actions/runs/51906513492), [merged head](https://github.com/styayur/fitimart/actions/runs/51907301950), [CodeQL](https://github.com/styayur/fitimart/actions/runs/51907301281). 93/93, type, lint, build, browser, keyboard and archive | VERIFIED_EXISTING |
| S11 | Identity and assets | [RC archive](evidence/rc-archive.json), [Stable preview](evidence/stable-package-input.json) and main pre-tag checksum with 374 files. Exact tag and UI checks | IMPLEMENTED_VERIFIED |
| S12 | Review and protection | [Independent findings](INDEPENDENT-AUDIT.md), exact head a8af276, no unresolved threads, required verify and PR squash | VERIFIED_EXISTING |
| S13 | Deployment and recovery | Main triggers Pages. Only merge tested previews. Restore by reviewed forward commit to main and redeploy, preserve tags and releases. | VERIFIED_EXISTING |
