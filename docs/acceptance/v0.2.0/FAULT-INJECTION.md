# Fault injection

| Probe | Expected invariant and observation | Reproduction |
| --- | --- | --- |
| Competing tabs, double submit, same order ID and repeated Buy now with a fresh ID | Single committed debit. Stale peer sees conflict. Original bag and quantities survive a direct purchase. | check_browser.py, money-commerce.test.mjs |
| Abort or quota error after wallet write | No partial order or balance change. Reload and retry once. Failure has no success animation. | check_storage.cjs, check_browser.py |
| Reload during IDB write | Complete old or complete new state only | check_storage.cjs |
| Concurrent checkout vs feed, wallet reset or restore | Both write orders tested. Only matching revision commits. Loser cannot silently replace winner. | check_storage.cjs, six serializations |
| No Web Locks or BroadcastChannel constructor or post failure | IDB serialization still protects initialization and writes. No promise of instant peer notification. | check_storage.cjs |
| Corrupt or interrupted migration | Retain input and recover prepared revision once | [Migration results](MIGRATION-RESULTS.md) |
| Network exception (including injected DNS failure), CORS, timeout, 403, 500, proxy outage, cancellation | Bounded attempts, correct failure and no late commit after cancellation. DNS and CORS are indistinguishable to page fetch. | feed-services.test.mjs, check_browser.py |
| 429, 304, unsupported validators, stale response | Respect Retry-After, validate cached body, retry unsupported validators unconditionally and retain stale warning. No success without content. | feed-services.test.mjs, [live evidence](LIVE-FEEDS.md) |
| Invalid XML, JSON, 206 or oversized stream | Reject and preserve previously imported content | feed-services.test.mjs, feed-parse-limits.test.mjs |
| Translation queue and offline transitions | Provider errors retain originals. Cached translations remain scoped to input and language. Local settlement persists across reconnect. | translation-service.test.mjs, check_browser.py, check_assurance.py |

Browser script names refer to scripts/ and unit files to tests/. [Raw transaction traces](evidence/storage-chromium.json) contain assertion outcomes with synthetic inputs. Failure cases use controlled fixtures, separate from live-service runs.
