# Live Pages and public archive comparison

[Browser check](../../../scripts/check_production.py) against https://styayur.github.io/fitimart/ with two disposable Chromium profiles. Run from the corresponding release checkout with the exact version and the parent of the extracted fitimart directory. No response is fabricated. The fresh profiles get random wallets. Direct 少数派 import must match the native response and a visible product. A deliberately absent query returns zero rows before the title search. The run checks a 25 USD simulated purchase, favorite, exact downloaded receipt, detail refresh, reading state, archive filter, full state after reload and recovery, rejection of a broken backup, offline banner and reconnect, mobile widths and both languages.

| Run | UTC | Version | Items | Protocol | Identical loaded files | Page / console / HTTP errors |
| --- | --- | --- | ---: | --- | ---: | --- |
| [rc](evidence/rc-production.json) | 2026-12-26T05:36:02.762970+00:00 | Version 0.2.0-rc.1 | 10 | TLS 1.3 | 24 | 0 / 0 / 0 |
| [stable](evidence/stable-production.json) | 2026-12-26T06:19:06.124129+00:00 | Version 0.2.0 | 10 | TLS 1.3 | 25 | 0 / 0 / 0 |

Pages and release jobs independently compile the same revision. The raw settings hashes differ. The script requires exactly one build ID in each document, verifies its 21-character format, substitutes only that ID, then asserts byte equality. It also fetches the identified scripts, styles and fonts over HTTPS and compares their bytes to the unpacked archive. Both IDs and the resource digests are retained in each report. See the [deployment and tag record](RELEASE-CHECKLIST.md).

The Stable [production release](https://github.com/styayur/fitimart/releases/tag/v0.2.0) passed after publication with both English and Simplified Chinese views. Inspected [English mobile](evidence/stable-home-390.png), [Chinese mobile](evidence/stable-home-zh.png) and [desktop](evidence/stable-home-1280.png). The hero wraps naturally at 390 px and header controls stay visible. The pre-tag Pages settings digest also matches the post-publication observation. Deployment and tagged source were identical at this checkpoint. A later evidence-only merge can trigger a separate Pages rebuild.
