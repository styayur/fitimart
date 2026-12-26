# Browser qualification

[Playwright](../../../scripts/check_browser.py) served each freshly unpacked public archive from the parent of fitimart/. Set FITIMART_EXPORT to this parent, FITIMART_SUBPATH to /fitimart, FITIMART_BROWSER to the engine and FITIMART_EVIDENCE to a separate empty directory per process. Run from the corresponding checkout. Python tooling and git metadata are outside the served site. No upstream requests are necessary in this suite.

| Public package | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| rc | [13 groups](evidence/rc-chromium.json) | [13 groups](evidence/rc-firefox.json) | [13 groups](evidence/rc-webkit.json) |
| stable | [13 groups](evidence/stable-chromium.json) | [13 groups](evidence/stable-firefox.json) | [13 groups](evidence/stable-webkit.json) |

Groups cover wallet draw, competing checkout, failure and retry, receipt, migration interruption, damaged input, compact and storefront browsing, OPML and batch controls, language switching, offline and recovery, and degraded delivery. [Sustained use](SOAK-TEST.md) adds the actual imported product detail route, Ctrl+K and fresh-profile restore. [Native visibility](../../../scripts/check_visibility.py) uses an isolated browser with default focus emulation disabled. It verifies real events in loaded tabs. It does not assert background polling on a hidden page.

The [RC visual report](evidence/rc-visual.json) covered 11 routes at 1440, 768 and 390 px. Manual inspection included the [mobile wallet](evidence/rc-dashboard-390.png), [language controls](evidence/windows-settings-390.png), [unbroken title](evidence/long-title-after.png), and bilingual home. Wallet actions remain distinct and long words wrap inside cards. Checks at 360×800, 390×844, 768×1024, 1280×720 and 1920×1080 include settings and three loaded feed views. CI also exercises 320 px reflow, Escape and focus return, command search, contrast, touch targets, reduced motion and live-region semantics. Browser automation does not establish real-device or human screen-reader certification.
