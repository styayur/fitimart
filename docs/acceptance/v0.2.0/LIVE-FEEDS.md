# Q04 · Real browser and negative controls

The [original READY-only check](https://github.com/styayur/fitimart/blob/eb337a0/tests/live-feeds.spec.py#L54) rejected a valid proxy import. See the [original diagnostics](../preflight/LIVE-FEEDS-DIAGNOSTICS.md). HNRSS lacked an allow-origin header in the upstream observations. A failed browser fetch alone cannot distinguish CORS from other network failures.

[Regression contract](../../../tests/live-feeds.spec.py) from 416176a requires a direct first request and the actual authorized final URL, HTTP 200, titles from a clone of the exact native response, matching format, fresh success time, positive imported count, no cache, no failure and no local truncation. It matches the UI badge and persisted path. Untruncated direct success requires READY, proxy success requires DEGRADED. These are separate predicates. A revalidated 304 may reuse a valid body. Offline fixtures cover conditional retry and stale fallback. Local truncation also degrades a direct import.

| Browser run | Result |
| --- | --- |
| [51897146907](https://github.com/styayur/fitimart/actions/runs/51897146907) · 416176a | [FAILED](evidence/live-51897146907.json) GitHub Atom returned 429 with Retry-After 300. Preserved without relabeling. |
| [51897850385](https://github.com/styayur/fitimart/actions/runs/51897850385) · 324f953 | [Successful retest](evidence/live-51897850385.json) after backoff, unchanged live contract. |
| [51898844600](https://github.com/styayur/fitimart/actions/runs/51898844600) · 2f8f6bf | [Successful retest](evidence/live-51898844600.json) with the purchase guard. |
| [51899430757](https://github.com/styayur/fitimart/actions/runs/51899430757) · 9699b2b | [Successful retest](evidence/live-51899430757.json) after static identity changes. |
| [51899901052](https://github.com/styayur/fitimart/actions/runs/51899901052) · c93ddbf | [Successful retest](evidence/live-51899901052.json) with RSS detail routing fixed. |
| [51900784449](https://github.com/styayur/fitimart/actions/runs/51900784449) · 66bcd85 | [Final RC branch](evidence/live-51900784449.json) exact selected product ID in bag and full purchase checks. |

All five successful runs imported 110 entries. HNRSS 20, GitHub Blog 10, Daring Fireball JSON 48 and GitHub Atom 10 arrived by proxy. 少数派 10, Rust Atom 10 and JSON Feed 2 arrived directly. Both public proxy probes returned feed content. A real HNRSS product entered the bag, its 25,000,000 atomic simulated purchase survived reload. Blocking requests after success produced STALE, then BACKOFF without cache. MyMemory returned translated text and original display was restored. The independent Feed reviewer checked the first failure and retest. Reports omit the purchased article title. No upstream body, translated article, profile or cookies are committed.

## Stable nomination

At bccd06b all seven sources, both proxy probes, the purchase and the negative cache controls passed in [the first report](evidence/live-51904006603.json). MyMemory returned HTTP 429. The whole [run](https://github.com/styayur/fitimart/actions/runs/51904006603) therefore failed. After five minutes [the same commit](https://github.com/styayur/fitimart/actions/runs/51904753977) passed including translation. [Retest report](evidence/live-51904753977.json). No live-service conditions were changed.

The bounded offline-reader revision b4d3183 repeated [the live suite](https://github.com/styayur/fitimart/actions/runs/51905827549) with [all seven sources, translation, purchase and fault controls](evidence/live-51905827549.json). The subsequent wait for the offline WebKit wallet fixture does not change the live script.
