# Defect register

Reproductions use disposable data. Commit names refer to the [Assurance PR](https://github.com/styayur/fitimart/pull/69). D01–D03 carry forward [preflight identifiers](../preflight/DEFECT-REGISTER.md).

| ID | Severity | Reproduce | Expected | Observed and cause | Fix | Regression | State |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D01 | P2 | 600 JSON entries, max 999 | total 600, emit 500 | premature slice hid truncation | eb337a0 | feed-parse-limits | VERIFIED_EXISTING |
| D02 | P1 | HNRSS via authorized proxy | successful degraded path | READY-only test rejected valid data | 416176a | live-feeds.spec.py | IMPLEMENTED_VERIFIED |
| D03 | P2 | customize random bounds | inclusive whole USD | constants only | 47b41a9 | wallet-storage, check_assurance | IMPLEMENTED_VERIFIED |
| D04 | P0 | random reset or change balance digit length | exact adjustment | dollars used as atoms, string ordering distorted delta | 47b41a9 | wallet-storage, check_storage | IMPLEMENTED_VERIFIED |
| D05 | P1 | upgrade pre-random or reopen interrupted initialization without locks | preserve account | missing fields and activation assumptions prevented recovery | 47b41a9 | check_storage | IMPLEMENTED_VERIFIED |
| D06 | P0 | race initialization, restore or notification | no lost commit | separate preparation, stale import and notification errors | 47b41a9 | check_storage | IMPLEMENTED_VERIFIED |
| D07 | P1 | import damaged receipt, feed item or display setting | reject before replacing | insufficient nested checks | 47b41a9, 324f953 | wallet-storage, check_storage | IMPLEMENTED_VERIFIED |
| D08 | P1 | refresh unordered oversized feed then shrink it | preserve purchases and prioritize unseen | first-window selection, missing archived price and ambiguous flags | 47b41a9, 416176a | feed-parse-limits, check_storage | IMPLEMENTED_VERIFIED |
| D09 | P1 | cached 429, validator rejection or abort | preserve backoff and cancel | stale fallback lost retry semantics | 416176a | feed-services | IMPLEMENTED_VERIFIED |
| D10 | P2 | switch languages after translation, refresh all during backoff | original visible, due count correct | stale translation and queue state | 324f953 | translation-service, independent UI | IMPLEMENTED_VERIFIED |
| D11 | P1 | single purchase then repeat with another ID | one debit, keep bag | missing dedicated flow then insufficient guard | 324f953, b9081bf | money-commerce, check_assurance | IMPLEMENTED_VERIFIED |
| D12 | P2 | inspect or copy fractional amount | exact digits | display precision obscured receipt detail | 416176a | check_storage, check_assurance | IMPLEMENTED_VERIFIED |
| D13 | P2 | mobile English language picker | legible selection | long default label clipped | b9081bf | mobile screenshot | IMPLEMENTED_VERIFIED |
| D14 | P1 | compare a prerelease label with Stable | reject | substring match and hydration-only label | 111bb89 | independent negative tests, check_release | IMPLEMENTED_VERIFIED |
| D15 | P3 | Windows local Next export, prefetch dynamic route | flat prefetch path | Windows outputs nested segment files. Direct navigation works and Linux export contains flat files | fb5064f | compare exported paths, check_assurance | IMPLEMENTED_VERIFIED |
| D16 | P1 | Open purchased RSS item from grid or palette | exported query route | nonexistent static slug causes 404 | fb5064f | check_assurance real click, reload and search | IMPLEMENTED_VERIFIED |
| D17 | P2 | Import a 254-character unbroken token | fit viewport | titles enlarged intrinsic width across three routes | b081f8a | check_feed_load | IMPLEMENTED_VERIFIED |
| D18 | P1 | Read wallet on initial WebKit launch or await a false async predicate | wait for committed data | static heading preceded IDB initialization and an unresolved Promise was truthy | b081f8a | check_browser, check_assurance and live bag ID | IMPLEMENTED_VERIFIED |

[Local negative observations](evidence/navigation-failures.json) cover the missing feed page and Windows segment files. [Windows retest](evidence/windows-navigation.json) served local output after running the postbuild step, with zero HTTP errors. Original nested files remain in place and matching aliases are idempotent. Linux release export is checked separately.
