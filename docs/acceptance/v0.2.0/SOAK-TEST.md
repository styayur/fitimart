# Bounded use and recovery

[Exercise](../../../scripts/check_assurance.py) uses a persistent Chromium profile, loopback export, intercepted local feeds and a new browser for import. Example from a release checkout after verifying and extracting into work/assurance/rc/site

    python scripts/check_assurance.py work/assurance/rc/site --subpath fitimart --rounds 30

Each cycle refreshes 250 rows and retains earlier entries. A first single purchase leaves the bag intact. The first checkout includes a feed product and the catalog item. Later purchases use the bag deliberately. Every committed order must appear on the peer dashboard after acknowledging its stale-state prompt. The final balance, receipt, clipboard, rejected malformed backup and full state except revision are checked across restart and import.

| Report | Seconds | Refreshes including subscription | Orders | Offline cycles | Injected visibility events | Heap start → end (bytes) | Storage estimate start → end | Errors / unexpected |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [windows](evidence/windows-soak.json) | 87.39 | 31 | 31 | 10 | 20 | 17062060 → 126160872 | 86764 → 1707917 | 0 / 0 |
| [rc](evidence/rc-soak.json) | 97.31 | 31 | 31 | 10 | 20 | 17016229 → 64419301 | 86795 → 1708553 | 0 / 0 |
| [stable](evidence/stable-soak.json) | 91.48 | 31 | 31 | 10 | 20 | 18071011 → 65375236 | 86795 → 1709193 | 0 / 0 |

The preliminary Windows run recorded 279 items before explicit refresh waits and preceded the HTTP error listener. Both public archives retained 280 items. [Its missing prefetch files](evidence/navigation-failures.json) were corrected and retested. Before and after heap samples span different routes, retained content and garbage collection states. They cannot establish absence of leaks. Each run toggled favorites 21 times. Real page visibility is measured separately via an isolated Chromium process without Playwright focus emulation. See [rc](evidence/rc-visibility.json), [stable](evidence/stable-visibility.json). No public service is used for repeated refreshes.
