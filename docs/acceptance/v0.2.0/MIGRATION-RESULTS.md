# Migration and wallet consistency

Run [check_storage.cjs](../../../scripts/check_storage.cjs) from a full clone with the historic tags, Node 24 and Playwright's driver package. The runner imports modules from git show, serves them exclusively through intercepted routes, and stores synthetic data in isolated browser contexts. It records tag targets and normalized module hashes in each report.

| Input | Observed assertions |
| --- | --- |
| Mini Market | Preserve 12,345.123456 USD, quantity two, library, favorites, watched concept, top-up, backing, transaction, order total and unit price. Reopen with no redraw. |
| Fitimart alpha.1 | Early localStorage and import preserve the migrated account. No historical IndexedDB was assumed. |
| alpha.3, alpha.4, beta.1, beta.2 | Actual legacy modules plus localStorage and backup fixtures. Preserve balances, historical orders and receipts, transactions, feed items, subscriptions, collections and configured settings across reopen and export to a fresh profile. |
| Interrupted preparation | Fail finalization of existing and new wallets. Reload from prepared state, never reroll. Refuse a mismatched original until repaired. Legacy input remains intact. |
| Malformed data | Reject corrupted receipts, v1 ledger, monetary fields and inconsistent feed items before replacement. UI rejects damaged backup and reopens the previous account. |

At b9081bf [Chromium](evidence/storage-chromium.json), [Firefox](evidence/storage-firefox.json) and [WebKit](evidence/storage-webkit.json) passed 30/30 each. Independent review verified all eight tested module hashes and five historical targets against 2f8f6bf. Reports use a fixed logical instant where possible. A backup includes marketplace state, not the transient response cache or every device-local preference.

C05 deterministic quantiles map 10^6 through 10^12 USD to 10^12 through 10^18 atomic units. Only the draw and whole-dollar rounding use floating point. Reset and adjustment arithmetic use BigInt. Tests include zero, nonfinite input, equal bounds, reverse bounds, fractional input, oversized text, maximum and fixed mode. The custom integer range is 1 to 10^12 USD inclusive. Double initialization with and without Web Locks produces one persisted wallet. Browser cancellation and a confirmed 20,000 USD reset are exercised in [the sustained test](../../../scripts/check_assurance.py).
