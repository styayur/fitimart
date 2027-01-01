# beta.1 → beta.2 performance comparison (Q06)

Measured 2026-12-24 on one Windows host (Node 26.14.0 via fnm, Chromium via Playwright,
local `127.0.0.1` static server, all remote requests aborted, five cold contexts per page).
Tool: `python scripts/check_perf.py <out-dir> <label>` (run with `uv run --with playwright`).

- beta.1 identity: tag `v0.2.0-beta.1` → commit `dddbff2`, built in an isolated
  `git worktree` (`npm ci && npm run build`, `NEXT_PUBLIC_BASE_PATH` empty).
- beta.2 identity: branch `release/beta.2-consolidation` at `04a4c76`, `npm run build` output.

## Artifact weight

| Metric | beta.1 | beta.2 | Δ |
|---|---:|---:|---:|
| `out/` total bytes | 8,399,800 (≈8.40 MB) | 8,469,609 (≈8.47 MB) | +0.83% |
| First-load JS on `/` | 876,375 | 886,102 | +1.1% |
| First-load JS on `/marketplace/` | 869,324 | 880,136 | +1.2% |
| First-load JS on `/feeds/` | 868,307 | 893,961 | +3.0% |
| First-load CSS (all pages) | 77,981 | 82,486 | +5.8% |

Growth is attributable to the beta.2 feature surface (feed discovery/OPML/bulk UI,
library workspace, dual browse modes, offline banner). The largest increase in first-load JavaScript was on the feeds page (3.0%).
These totals do not isolate the effect of code splitting.

## Cold-load timings (median ms, same-session alternating runs)

| Page | Metric | beta.1 | beta.2 |
|---|---|---:|---:|
| `/` | domContentLoaded | 36 | 31 |
| `/` | load | 128 | 117 |
| `/` | FCP | 132 | 108 |
| `/marketplace/` | domContentLoaded | 31 | 34 |
| `/marketplace/` | load | 115 | 114 |
| `/marketplace/` | FCP | 104 | 96 |
| `/feeds/` | domContentLoaded | 31 | 32 |
| `/feeds/` | load | 81 | 89 |
| `/feeds/` | FCP | 68 | 80 |

Five-sample load ranges: beta.1 `/` [114–205], beta.2 `/` [112–158];
`/marketplace/` beta.1 [89–118] vs beta.2 [110–115]; `/feeds/` beta.1 [74–94] vs beta.2 [81–90].
Distributions overlap on every page; the deltas sit inside run-to-run noise.

## Ledger hot paths (deterministic, `tests/ledger-perf.test.mjs`, beta.2 tree)

10,000-transaction ledger: normalize ≈2 ms, export+import ≈7 ms, 100 sequential
settlements ≈17 ms, library receipt scan ≈2 ms; scaling assertions pass 100→10k.

## Verdict

The five cold-load samples per page showed overlapping load times. First-load
JavaScript increased by up to 3.0% and CSS grew by 5.8%. At 10,000 entries,
normalization, export plus import, and the receipt scan each took under 10 ms.
The 100 sequential settlements took about 17 ms in total.
