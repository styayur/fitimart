"""Accept the Fitimart static build offline: hydration, purchase, migration, fault injection, OPML/bulk flows, and responsive routes.

Set FITIMART_BROWSER (chromium|firefox|webkit, default chromium) to run the same full-flow
script on each engine; the report records the engine and every remote response is either
local or intercepted, so no run touches the real network.
"""
import faulthandler
import functools
import http.server
import os
import sys
import json
from pathlib import Path
import re
import threading
from time import monotonic
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ATOMIC = 1_000_000

PROBE_RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Probe Feed</title><link>https://example.com/</link><description>Probe feed for fault injection.</description>
<item><title>Probe entry</title><link>https://example.com/entry</link><guid>probe-1</guid>
<pubDate>Tue, 10 Dec 2026 10:00:00 GMT</pubDate><description>Probe body.</description></item></channel></rss>"""

PROBE_RSS_TWO = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Probe Two</title><link>https://example.org/</link><description>Second probe feed.</description>
<item><title>Probe Two entry</title><link>https://example.org/entry</link><guid>probe-two-1</guid>
<pubDate>Wed, 11 Dec 2026 10:00:00 GMT</pubDate><description>Second body.</description></item></channel></rss>"""

LEGACY_PROFILE = {
    "credits": 12345,
    "cartProductIds": ["openai-api"],
    "cartQuantities": {"openai-api": 2},
    "favoriteProductIds": ["openai-api"],
    "watchedConceptIds": ["universal-memory-api"],
    "libraryProductIds": ["visual-studio-code"],
    "createdConcepts": [],
    "orders": [{
        "id": "legacy-order", "createdAt": "2026-01-01T00:00:00Z", "total": 480,
        "balanceAfter": 11865, "items": [{"productId": "openai-api", "name": "OpenAI API", "quantity": 1, "unitPrice": 480}],
    }],
    "topUps": [{"id": "legacy-topup", "amount": 1000, "createdAt": "2026-01-01T00:00:00Z"}],
    "transactions": [{"id": "legacy-tx", "userId": "demo-user", "productId": "openai-api", "quantity": 1, "creditsSpent": 480, "createdAt": "2026-01-01T00:00:00Z", "status": "COMPLETED"}],
    "backings": [{"id": "legacy-back", "conceptId": "universal-memory-api", "userId": "demo-user", "credits": 200, "createdAt": "2026-01-01T00:00:00Z"}],
    "conceptBackingTotals": {"universal-memory-api": 200},
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def make_context(browser, locale="en-US", viewport=None):
    context = browser.new_context(viewport=viewport or {"width": 1440, "height": 1000}, locale=locale, accept_downloads=True)
    remote = []

    def route_request(route):
        hostname = urlparse(route.request.url).hostname
        if hostname in ("127.0.0.1", "localhost", None):
            route.continue_()
        else:
            remote.append(route.request.url)
            route.abort()

    context.route("**/*", route_request)
    return context, remote


READ = """async () => {
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Timed out reading IndexedDB state')), 15000);
      const req = indexedDB.open('fitimart.market');
      // Never install an empty database while racing the app's initial open.
      req.onupgradeneeded = () => { req.transaction.abort(); resolve(null); };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(Error('IndexedDB read blocked'));
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('state');
          tx.onabort = () => reject(tx.error);
          const store = tx.objectStore('state');
          const keys = store.getAllKeys(), values = store.getAll();
          tx.oncomplete = () => resolve(Object.fromEntries(keys.result.map((k,i)=>[k,values.result[i]])));
        } catch (error) {
          reject(error);
        } finally {
          db.close();
        }
      };
    });
  } finally {
    clearTimeout(timer);
  }
}"""


def format_money(atomic, economy, locale):
    value = int(atomic) // ATOMIC
    fraction = f"{int(atomic) % ATOMIC:06d}"[:economy["displayPrecision"]]
    grouped = f"{value:,}"
    amount = f"{grouped}.{fraction}" if fraction else grouped
    return economy["displayPattern"].replace("{amount}", amount).replace("{currency}", economy["currencyLabel"] or economy["currencyCode"])


def wait_market(page, condition):
    expression = condition
    for field in ("cartProductIds", "orders", "transactions", "wallet", "economy", "favoriteProductIds", "watchedConceptIds", "libraryProductIds", "conceptBackingTotals", "topUps", "backings"):
        expression = expression.replace(field + "?.", "market." + field + "?.")
        expression = re.sub(r"\b" + re.escape(field) + r"\b(?!\?)", "market." + field, expression)
    wait_read(page, expression)


def wait_read(page, predicate, timeout=30000):
    """Wait until the committed IndexedDB state satisfies a raw predicate over `market`."""
    # wait_for_function sees a Promise as truthy before an async predicate resolves.
    # Evaluate each read to completion before deciding whether to retry.
    expression = "async () => { const market = await (" + READ + ")(); return !!market && (" + predicate + "); }"
    deadline = monotonic() + timeout / 1000
    while not page.evaluate(expression):
        if monotonic() >= deadline:
            raise AssertionError(f"Timed out waiting for committed state matching {predicate}")
        page.wait_for_timeout(50)


def main():
    output = Path(os.environ.get("FITIMART_EVIDENCE", ROOT / "work/dependency-browser"))
    output.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=os.environ.get("FITIMART_EXPORT", str(ROOT / "out"))))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}" + os.environ.get("FITIMART_SUBPATH", "").rstrip("/")
    browser_name = os.environ.get("FITIMART_BROWSER", "chromium").strip().lower()
    if browser_name not in ("chromium", "firefox", "webkit"):
        raise SystemExit(f"Unsupported FITIMART_BROWSER {browser_name!r}; expected chromium, firefox or webkit.")
    report = {"ok": False, "browser": browser_name, "checks": [], "remote_requests": [], "page_errors": []}
    def passed(description):
        report["checks"].append(description)
        print(f"{browser_name} completed {description}", flush=True)

    faulthandler.dump_traceback_later(120, repeat=True)
    try:
        with sync_playwright() as p:
            browser = getattr(p, browser_name).launch(headless=True)

            # Fresh profile: browser language, exact purchase, celebration, receipt, and duplicate click protection.
            context, remote = make_context(browser, locale="en-US")
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            response = page.goto(origin + "/", wait_until="networkidle")
            assert response.status == 200
            expect(page.get_by_role("heading", level=1)).to_contain_text("Great ideas")
            expect(page.locator(".wallet-button")).to_have_attribute("aria-label", re.compile(r"Wallet: .*USD"))
            wait_read(page, "typeof market.revision === 'string' && market.wallet?.initialized")
            initial_state = page.evaluate(READ)
            initial_balance = int(initial_state["wallet"]["balanceAtomic"])
            assert initial_state["economy"]["initialWealthMode"] == "random", initial_state["economy"]
            assert 1_000_000 * ATOMIC <= initial_balance <= 10**18, initial_balance
            assert initial_balance % ATOMIC == 0, initial_balance
            wallet_button = page.locator(".wallet-button")
            exact = format_money(initial_state["economy"]["initialCreditAtomic"], initial_state["economy"], "en-US")
            expect(wallet_button).to_have_attribute("aria-label", f"Wallet: {exact}")
            expected_compact = page.evaluate(
                """({ major, economy }) => {
                  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(major);
                  const currency = economy.currencyLabel || economy.currencyCode;
                  return economy.displayPattern.replaceAll("{amount}", compact).replaceAll("{currency}", currency);
                }""",
                {"major": int(initial_state["economy"]["initialCreditAtomic"]) / ATOMIC, "economy": initial_state["economy"]},
            )
            expect(wallet_button).to_contain_text(expected_compact)
            page.get_by_role("button", name="Add OpenAI API to bag", exact=True).click()
            wait_market(page, "cartProductIds?.length === 1")
            page.goto(origin + "/checkout/", wait_until="networkidle")
            expect(page.get_by_role("button", name=re.compile(r"^Pay"))).to_be_disabled()
            page.get_by_role("checkbox").check()
            pay = page.get_by_role("button", name=re.compile(r"^Pay"))
            expect(pay).to_be_enabled()
            rival = context.new_page()
            rival.goto(origin + "/checkout/", wait_until="networkidle")
            rival.get_by_role("checkbox").check()
            pay.click()
            rival.get_by_role("button", name=re.compile(r"^Pay")).click()
            expect(rival.locator(".settings-message", has_text="Market changed in another tab.")).to_be_visible()
            rival_state = rival.evaluate(READ)
            assert len(rival_state["orders"]) == 1, rival_state["orders"]
            rival.close()
            main_state = page.evaluate(READ)
            assert len(main_state["orders"]) == 1, main_state["orders"]
            assert main_state["wallet"]["balanceAtomic"] == str(initial_balance - 480 * ATOMIC)
            assert rival_state["wallet"]["balanceAtomic"] == main_state["wallet"]["balanceAtomic"]
            expect(page.locator(".purchase-success")).to_be_visible()
            expect(page.locator(".coin-burst")).to_have_count(7)
            animation_name = page.locator(".coin-burst").first.evaluate("el => getComputedStyle(el).animationName")
            assert animation_name == "coin-bounce", animation_name
            wait_market(page, "orders.length === 1")
            state = page.evaluate(READ)
            assert len(state["transactions"]) == 1
            assert state["schemaVersion"] == 2
            assert state["wallet"]["balanceAtomic"] == str(initial_balance - 480 * ATOMIC)
            order = state["orders"][0]
            assert order["totalAtomic"] == str(480 * ATOMIC)
            assert order["balanceAfterAtomic"] == str(initial_balance - 480 * ATOMIC)
            assert order["items"][0]["quantity"] == 1
            assert state["libraryProductIds"] == ["openai-api"]
            with page.expect_download() as download_info:
                page.get_by_role("button", name="Save receipt", exact=True).click()
            receipt_path = output / "fitimart-receipt.txt"
            download_info.value.save_as(str(receipt_path))
            receipt = receipt_path.read_text(encoding="utf-8")
            assert "FITIMART / SIMULATION RECEIPT" in receipt
            assert "OpenAI API" in receipt and "480.00 USD" in receipt
            page.screenshot(path=str(output / "purchase-celebration.png"), full_page=True)

            # Rapid repeated settlement must create only one order and one debit.
            page.goto(origin + "/", wait_until="networkidle")
            page.get_by_role("button", name="Add OpenAI API to bag", exact=True).click()
            wait_market(page, "cartProductIds?.length === 1")
            page.goto(origin + "/checkout/", wait_until="networkidle")
            page.get_by_role("checkbox").check()
            page.get_by_role("button", name=re.compile(r"^Pay")).evaluate("(el) => { el.click(); el.click(); }")
            expect(page.locator(".purchase-success")).to_be_visible()
            wait_market(page, "orders.length === 2")
            state2 = page.evaluate(READ)
            assert len(state2["orders"]) == 2
            assert state2["wallet"]["balanceAtomic"] == str(initial_balance - 960 * ATOMIC)

            # Explicit language override persists; auto follows the browser locale on a fresh profile.
            page.select_option('select[aria-label="Language"]', "zh")
            page.goto(origin + "/", wait_until="networkidle")
            expect(page.get_by_role("heading", level=1)).to_contain_text("把灵感")
            page.reload(wait_until="networkidle")
            expect(page.get_by_role("heading", level=1)).to_contain_text("把灵感")
            stored_preference = page.evaluate("localStorage.getItem('fitimart-language')")
            assert stored_preference == "zh"

            # Initial-wealth mode editing never overwrites the active wallet.
            balance_before = page.evaluate(READ)["wallet"]["balanceAtomic"]
            page.goto(origin + "/settings/", wait_until="networkidle")
            page.get_by_label(re.compile("Initial wealth mode|初始财富模式")).select_option("fixed")
            page.locator('.settings-card input[inputmode="decimal"]').first.fill("500")
            page.get_by_role("button", name=re.compile("保存经济设置|Save economy settings")).click()
            wait_market(page, "economy?.initialCreditAtomic === '500000000' && economy?.initialWealthMode === 'fixed'")
            state3 = page.evaluate(READ)
            assert state3["wallet"]["balanceAtomic"] == balance_before
            assert state3["economy"]["initialCreditAtomic"] == str(500 * ATOMIC)
            assert state3["economy"]["initialWealthMode"] == "fixed"

            # Feed safety validation works without a network request.
            page.goto(origin + "/feeds/", wait_until="networkidle")
            page.locator(".feed-add-card input[type=url]").fill("http://localhost/private.xml")
            page.locator(".feed-add-card button[type=submit]").click()
            expect(page.locator(".settings-message")).to_contain_text("Localhost")
            assert not remote, remote
            assert not errors, errors
            passed("fresh profile exact purchase, coin animation, receipt, duplicate-click guard, cross-tab settlement rejection, random initial wealth")
            passed("browser language detection, manual override persistence, safe initial-wealth edit")
            passed("feed URL safety validation without remote calls")
            # Abort after the wallet put. The earlier debit and receipt must remain unchanged.
            page.goto(origin + "/", wait_until="networkidle")
            page.select_option('select[aria-label="语言"]', "en")
            page.get_by_role("button", name="Add OpenAI API to bag", exact=True).click()
            wait_market(page, "cartProductIds?.length === 1")
            page.goto(origin + "/checkout/", wait_until="networkidle")
            page.get_by_role("checkbox").check()
            page.evaluate("""() => {
              const put = IDBObjectStore.prototype.put;
              IDBObjectStore.prototype.put = function(v,k) {
                if (k === 'orders') throw new DOMException('full','QuotaExceededError');
                return put.call(this,v,k);
              }
            }""")
            page.get_by_role("button", name=re.compile(r"^Pay")).click()
            expect(page.locator(".settings-message[role=alert]")).to_contain_text("Storage full")
            failed = page.evaluate(READ)
            assert failed["wallet"] == state3["wallet"] and failed["orders"] == state3["orders"]
            assert failed["transactions"] == state3["transactions"] and failed["cartProductIds"]
            page.reload(wait_until="networkidle")
            page.get_by_role("checkbox").check()
            page.get_by_role("button", name=re.compile(r"^Pay")).click()
            expect(page.locator(".purchase-success")).to_be_visible()
            retry = page.evaluate(READ)
            assert len(retry["orders"]) == len(failed["orders"]) + 1
            assert len(retry["transactions"]) == len(failed["transactions"]) + 1
            assert int(retry["wallet"]["balanceAtomic"]) == int(failed["wallet"]["balanceAtomic"]) - 480 * ATOMIC
            assert retry["orders"][0]["balanceAfterAtomic"] == retry["wallet"]["balanceAtomic"]
            passed("failed order retried exactly once after reload")
            context.close()

            # Legacy profile migration preserves recoverable user data.
            context2, remote2 = make_context(browser, locale="en-US")
            page2 = context2.new_page()
            errors2 = []
            page2.on("pageerror", lambda error: errors2.append(str(error)))
            legacy = LEGACY_PROFILE
            page2.add_init_script("localStorage.setItem('mini-market-demo-v1', " + json.dumps(json.dumps(legacy)) + ")")
            page2.goto(origin + "/", wait_until="networkidle")
            wait_market(page2, "orders?.length === 1")
            migrated = page2.evaluate(READ)
            assert page2.evaluate("JSON.parse(localStorage.getItem('mini-market-demo-v1'))") == legacy
            assert migrated["wallet"]["balanceAtomic"] == str(12345 * ATOMIC)
            assert migrated["economy"]["initialWealthMode"] == "fixed"
            assert migrated["economy"]["initialCreditAtomic"] == "1000000000000000000"
            assert migrated["favoriteProductIds"] == ["openai-api"]
            assert migrated["watchedConceptIds"] == ["universal-memory-api"]
            assert migrated["libraryProductIds"] == ["visual-studio-code"]
            assert migrated["orders"][0]["totalAtomic"] == str(480 * ATOMIC)
            assert migrated["topUps"][0]["amountAtomic"] == str(1000 * ATOMIC)
            assert migrated["transactions"][0]["amountAtomic"] == str(480 * ATOMIC)
            assert migrated["backings"][0]["amountAtomic"] == str(200 * ATOMIC)
            assert migrated["conceptBackingTotals"]["universal-memory-api"] == str(200 * ATOMIC)
            assert not remote2, remote2
            assert not errors2, errors2
            passed("legacy Mini Market profile migrated without resetting balances or history")

            # Responsive route smoke test including the new feeds and settings pages.
            for width in (320, 390, 768, 1280):
                page2.set_viewport_size({"width": width, "height": 844})
                for route in ("", "cart/", "checkout/", "dashboard/", "feeds/", "settings/", "library/", "marketplace/", "future/", "marketplace/view/?slug=missing"):
                    page2.goto(origin + "/" + route, wait_until="networkidle")
                    assert not page2.evaluate("document.documentElement.scrollWidth > window.innerWidth"), f"overflow {width} {route}"
            passed("responsive route checks at 320px, 390px, 768px and 1280px")
            page2.screenshot(path=str(output / "mobile-feeds.png"), full_page=True)

            # U02: Storefront/Compact toggle swaps grid markup, keeps URL state across reload, restores storefront.
            page2.set_viewport_size({"width": 1440, "height": 1000})
            page2.goto(origin + "/marketplace/", wait_until="networkidle")
            expect(page2.locator(".grid-products").first).to_be_visible()
            expect(page2.locator(".grid-products-compact")).to_have_count(0)
            page2.get_by_role("button", name="Compact", exact=True).click()
            expect(page2.locator(".grid-products-compact").first).to_be_visible()
            expect(page2.locator(".grid-products")).to_have_count(0)
            expect(page2).to_have_url(re.compile(r"view=compact"))
            expect(page2.get_by_role("button", name="Compact", exact=True)).to_have_attribute("aria-pressed", "true")
            page2.reload(wait_until="networkidle")
            expect(page2.locator(".grid-products-compact").first).to_be_visible()
            page2.goto(origin + "/marketplace/?view=compact", wait_until="networkidle")
            expect(page2.locator(".grid-products-compact").first).to_be_visible()
            page2.get_by_role("button", name="Storefront", exact=True).click()
            expect(page2.locator(".grid-products").first).to_be_visible()
            expect(page2.locator(".grid-products-compact")).to_have_count(0)
            expect(page2).not_to_have_url(re.compile(r"view=compact"))
            assert not page2.evaluate("document.documentElement.scrollWidth > window.innerWidth")
            passed("storefront/compact browse modes toggle grids, persist via URL across reload and deep link")
            context2.close()

            # A v2 balance above Number.MAX_SAFE_INTEGER survives exactly, as do receipts.
            large, _ = make_context(browser)
            tab = large.new_page()
            original = {key: value for key, value in state.items() if key != "revision"}
            original["wallet"]["balanceAtomic"] = "9" * 33
            raw = json.dumps(original)
            tab.add_init_script("localStorage.setItem('fitimart-marketplace-v2', " + json.dumps(raw) + ")")
            tab.goto(origin + "/", wait_until="networkidle")
            # Network idle may precede hydration and the final migration write in WebKit.
            expect(tab.locator(".wallet-button")).to_have_attribute("aria-label", re.compile(r"Wallet: .*USD"))
            wait_read(tab, "typeof market.revision === 'string' && market.wallet?.initialized")
            restored = tab.evaluate(READ)
            del restored["revision"]
            assert restored == original
            assert tab.evaluate("localStorage.getItem('fitimart-marketplace-v2')") == raw
            tab.get_by_role("button", name="Add OpenAI API to bag", exact=True).click()
            wait_market(tab, "cartProductIds?.length === 1")
            tab.goto(origin + "/checkout/", wait_until="networkidle")
            tab.get_by_role("checkbox").check()
            tab.get_by_role("button", name=re.compile(r"^Pay")).click()
            expect(tab.locator(".purchase-success")).to_be_visible()
            paid = tab.evaluate(READ)
            assert paid["wallet"]["balanceAtomic"] == str(int("9" * 33) - 480 * ATOMIC)
            assert paid["orders"][0]["balanceAfterAtomic"] == paid["wallet"]["balanceAtomic"]
            assert len(paid["transactions"]) == len(original["transactions"]) + 1
            assert tab.evaluate("localStorage.getItem('fitimart-marketplace-v2')") == raw
            passed("exact 33-digit simulated balance after purchase")
            large.close()

            # Fresh browser locale should choose the supported interface language automatically.
            context3, remote3 = make_context(browser, locale="zh-CN")
            page3 = context3.new_page()
            page3.goto(origin + "/", wait_until="networkidle")
            expect(page3.get_by_role("heading", level=1)).to_contain_text("把灵感")
            assert page3.evaluate("localStorage.getItem('fitimart-language')") == "auto"
            assert not remote3
            passed("fresh zh-CN browser profile selected Chinese automatically")
            context3.close()

            # Offline awareness (U08): banner appears on disconnect, local purchase still
            # settles, feed operations short-circuit with a guard message, banner clears on reconnect.
            context4, remote4 = make_context(browser)
            page4 = context4.new_page()
            errors4 = []
            page4.on("pageerror", lambda error: errors4.append(str(error)))
            page4.goto(origin + "/", wait_until="networkidle")
            offline_banner = page4.locator(".settings-message", has_text="Local data, purchases and receipts keep working")
            expect(offline_banner).to_have_count(0)
            page4.goto(origin + "/marketplace/", wait_until="networkidle")
            page4.get_by_role("button", name="Add OpenAI API to bag", exact=True).click()
            wait_market(page4, "cartProductIds?.length === 1")
            page4.goto(origin + "/feeds/", wait_until="networkidle")
            context4.set_offline(True)
            page4.wait_for_function("() => navigator.onLine === false")
            page4.evaluate("window.dispatchEvent(new Event('offline'))")
            expect(offline_banner).to_be_visible()
            page4.get_by_placeholder("https://example.com/feed.xml").fill("https://example.com/feed.xml")
            page4.get_by_role("button", name="Add feed", exact=True).click()
            expect(page4.locator(".toast-region .toast", has_text="Reconnect to add or refresh feeds.")).to_be_visible()
            offline_state = page4.evaluate(READ)
            assert offline_state["feedSubscriptions"] == [], offline_state["feedSubscriptions"]
            context4.set_offline(False)
            page4.wait_for_function("() => navigator.onLine === true")
            page4.evaluate("window.dispatchEvent(new Event('online'))")
            expect(offline_banner).to_have_count(0)
            assert not remote4, remote4
            assert not errors4, errors4
            passed("offline banner shows, bag add persists, feed add guarded, banner clears on reconnect")
            context4.close()

            # Q03 fault injection: rate limit, server error, proxy unavailability, and degraded
            # recovery through the cors.dev fallback. Remote responses are intercepted locally.
            feed_phase = {"mode": "ratelimited"}
            feed_calls = []
            context5 = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="en-US")

            def feed_route(route):
                hostname = urlparse(route.request.url).hostname
                if hostname in ("127.0.0.1", "localhost", None):
                    route.continue_()
                    return
                feed_calls.append((feed_phase["mode"], hostname))
                if hostname == "example.com":
                    if feed_phase["mode"] == "ratelimited":
                        route.fulfill(status=429, headers={"Retry-After": "1"}, body="rate limited")
                    else:
                        route.fulfill(status=500, body="server error")
                elif hostname == "proxy.cors.dev":
                    if feed_phase["mode"] == "recovery":
                        route.fulfill(status=200, headers={"Content-Type": "application/rss+xml"}, body=PROBE_RSS)
                    elif feed_phase["mode"] == "proxy-down":
                        route.abort()
                    else:
                        route.fulfill(status=500, body="proxy error")
                else:
                    route.abort()

            context5.route("**/*", feed_route)
            page5 = context5.new_page()
            errors5 = []
            page5.on("pageerror", lambda error: errors5.append(str(error)))
            page5.goto(origin + "/feeds/", wait_until="networkidle")
            page5.get_by_placeholder("https://example.com/feed.xml").fill("https://example.com/feed.xml")
            page5.get_by_role("button", name="Add feed", exact=True).click()
            card5 = page5.locator(".feed-subscription-card")
            badge5 = card5.locator(".feed-title-row .badge")
            banner5 = card5.locator(".feed-error-banner")
            failures5 = card5.locator(".feed-health-details div").filter(has_text="Consecutive failures").locator("dd")
            last_failure5 = card5.locator(".feed-health-details div").filter(has_text="Last failure").locator("dd")
            delivery5 = card5.locator(".feed-health-details div").filter(has_text="Delivery path").locator("dd")
            expect(card5).to_have_count(1)
            expect(badge5).to_have_attribute("data-status", "BACKOFF")
            expect(badge5).to_have_text(re.compile("retrying", re.I))
            expect(banner5).to_contain_text("HTTP_429")
            expect(page5.locator(".feed-health-summary .badge-warning")).to_contain_text(re.compile("1 with errors", re.I))
            page5.get_by_role("button", name="Health details").click()
            expect(failures5).to_have_text("1")
            expect(last_failure5).to_have_text("HTTP_429")
            rate_state = page5.evaluate(READ)
            assert len(rate_state["feedSubscriptions"]) == 1 and rate_state["feedItems"] == [], rate_state
            # 429 is a definitive failure: the proxy fallback chain must not be touched.
            assert feed_calls == [("ratelimited", "example.com")], feed_calls

            # 500 from direct and proxy: server-error code, second consecutive failure, still no items.
            feed_phase["mode"] = "server-error"
            page5.get_by_role("button", name="Refresh", exact=True).click()
            expect(banner5).to_contain_text("HTTP_5XX")
            expect(failures5).to_have_text("2")
            assert page5.evaluate(READ)["feedItems"] == []
            assert ("server-error", "proxy.cors.dev") in feed_calls, feed_calls

            # Proxy unavailable (network abort) behind the direct 500 surfaces PROXY_FAILURE.
            feed_phase["mode"] = "proxy-down"
            page5.get_by_role("button", name="Refresh", exact=True).click()
            expect(banner5).to_contain_text("PROXY_FAILURE")
            expect(failures5).to_have_text("3")

            # The cors.dev fallback recovers: degraded proxy delivery imports the entry.
            feed_phase["mode"] = "recovery"
            page5.get_by_role("button", name="Refresh", exact=True).click()
            expect(badge5).to_have_attribute("data-status", "DEGRADED")
            expect(badge5).to_have_text(re.compile("degraded", re.I))
            expect(banner5).to_have_count(0)
            expect(card5.locator(".feed-item-row").first).to_contain_text("Probe entry")
            expect(page5.locator(".feed-health-summary .badge-warning")).to_have_count(0)
            expect(page5.locator(".feed-health-summary .badge").filter(has_text="degraded or cached")).to_be_visible()
            expect(delivery5).to_have_text("proxy")
            recovered = page5.evaluate(READ)
            assert len(recovered["feedItems"]) == 1 and recovered["feedItems"][0]["title"] == "Probe entry", recovered
            recovered_state = next(iter(recovered["feedRefreshStates"].values()))
            assert recovered_state["status"] == "DEGRADED" and recovered_state["failureCount"] == 0, recovered_state
            assert not errors5, errors5
            passed("feed fault injection: 429 backoff without fallback, 500 and proxy-down failures, degraded recovery imports items")
            context5.close()

            # Q03 migration interruption: the finalize write between the prepared migration state
            # and its verification marker fails once. The prepared state must remain recoverable,
            # the legacy original untouched, and a reload must finalize without data loss.
            context6, remote6 = make_context(browser)
            page6 = context6.new_page()
            errors6 = []
            page6.on("pageerror", lambda error: errors6.append(str(error)))
            page6.add_init_script("""
              (() => {
                const loads = Number(localStorage.getItem("migration-interrupt-load") || "0") + 1;
                localStorage.setItem("migration-interrupt-load", String(loads));
                if (loads === 1) {
                  const put = IDBObjectStore.prototype.put;
                  IDBObjectStore.prototype.put = function(value, key) {
                    if (key === "revision" && typeof value === "string") {
                      throw new DOMException("Migration interrupted", "AbortError");
                    }
                    return put.call(this, value, key);
                  };
                }
              })()
            """)
            page6.add_init_script("localStorage.setItem('mini-market-demo-v1', " + json.dumps(json.dumps(LEGACY_PROFILE)) + ")")
            page6.goto(origin + "/feeds/", wait_until="networkidle")
            alert6 = page6.locator(".settings-message[role=alert]")
            expect(alert6).to_contain_text("Storage failed")
            expect(alert6).to_contain_text("Migration interrupted")
            interrupted = page6.evaluate(READ)
            assert isinstance(interrupted["revision"], dict) and "prepared" in interrupted["revision"], interrupted["revision"]
            assert interrupted["wallet"]["balanceAtomic"] == str(12345 * ATOMIC)
            assert len(interrupted["orders"]) == 1
            assert page6.evaluate("JSON.parse(localStorage.getItem('mini-market-demo-v1'))") == LEGACY_PROFILE
            page6.reload(wait_until="networkidle")
            wait_read(page6, "typeof market.revision === 'string' && market.orders?.length === 1")
            finalized = page6.evaluate(READ)
            assert finalized["wallet"]["balanceAtomic"] == str(12345 * ATOMIC)
            assert finalized["orders"][0]["totalAtomic"] == str(480 * ATOMIC)
            assert len(finalized["transactions"]) == 1
            expect(alert6).to_have_count(0)
            assert page6.evaluate("JSON.parse(localStorage.getItem('mini-market-demo-v1'))") == LEGACY_PROFILE
            assert not remote6, remote6
            assert not errors6, errors6
            passed("migration interruption: prepared state survives the failed finalize, reload completes it, legacy original preserved")
            context6.close()

            # Q02 full-flow coverage: OPML export/import round trip with duplicate detection,
            # and bulk pause/resume/refresh/remove over locally intercepted feeds.
            context7 = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="en-US", accept_downloads=True)

            def probe_route(route):
                hostname = urlparse(route.request.url).hostname
                if hostname in ("127.0.0.1", "localhost", None):
                    route.continue_()
                elif hostname == "example.com":
                    route.fulfill(status=200, headers={"Content-Type": "application/rss+xml"}, body=PROBE_RSS)
                elif hostname == "example.org":
                    route.fulfill(status=200, headers={"Content-Type": "application/rss+xml"}, body=PROBE_RSS_TWO)
                else:
                    route.abort()

            context7.route("**/*", probe_route)
            page7 = context7.new_page()
            errors7 = []
            page7.on("pageerror", lambda error: errors7.append(str(error)))
            page7.on("dialog", lambda dialog: dialog.accept())
            page7.goto(origin + "/feeds/", wait_until="networkidle")
            page7.get_by_placeholder("https://example.com/feed.xml").fill("https://example.com/feed.xml")
            page7.get_by_role("button", name="Add feed", exact=True).click()
            expect(page7.locator(".feed-subscription-card .feed-title-row .badge")).to_have_attribute("data-status", "READY")
            wait_read(page7, "market.feedSubscriptions?.length === 1 && market.feedItems?.length === 1")

            with page7.expect_download() as download_info:
                page7.get_by_role("button", name="Export OPML", exact=True).click()
            assert download_info.value.suggested_filename.endswith(".opml"), download_info.value.suggested_filename
            opml_path = output / "fitimart-subscriptions-export.opml"
            download_info.value.save_as(str(opml_path))
            exported = opml_path.read_text(encoding="utf-8")
            assert '<opml version="2.0">' in exported and "https://example.com/feed.xml" in exported, exported

            import_path = output / "fitimart-subscriptions-import.opml"
            import_path.write_text(
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<opml version="2.0"><head><title>Probe subscriptions</title></head><body>'
                '<outline text="Probe Feed" type="rss" xmlUrl="https://example.com/feed.xml"/>'
                '<outline text="Probe Two" type="rss" xmlUrl="https://example.org/feed.xml"/>'
                "</body></opml>",
                encoding="utf-8",
            )
            page7.set_input_files("input[type=file]", str(import_path))
            preview = page7.locator(".feed-opml-preview")
            expect(preview).to_contain_text("2 feeds ready")
            expect(preview).to_contain_text("0 rejected")
            page7.get_by_role("button", name=re.compile(r"^Import 2 feeds")).click()
            expect(page7.locator(".feed-discovery-card .form-hint[role=status]", has_text="OPML import:")).to_contain_text("1 added, 1 already subscribed, 0 failed")
            wait_read(page7, "market.feedSubscriptions?.length === 2 && market.feedItems?.length === 2")

            page7.locator(".feed-select-all input").check()
            bar = page7.locator(".feed-bulk-bar")
            expect(bar).to_contain_text("2 selected")
            bar.get_by_role("button", name="Pause", exact=True).click()
            wait_read(page7, "market.feedSubscriptions?.every((entry) => entry.enabled === false)")
            expect(bar).to_have_count(0)
            for index in range(2):
                expect(page7.locator(".feed-subscription-card").nth(index).get_by_role("button", name="Refresh", exact=True)).to_be_disabled()
                expect(page7.locator(".feed-subscription-card").nth(index).get_by_role("button", name="Enable", exact=True)).to_be_visible()
            page7.locator(".feed-select-all input").check()
            expect(bar).to_be_visible()
            bar.get_by_role("button", name="Resume", exact=True).click()
            wait_read(page7, "market.feedSubscriptions?.every((entry) => entry.enabled === true)")
            # Bulk actions clear the selection after their state commit; waiting for the bar to
            # disappear keeps the re-selection from racing the handler's trailing state update.
            expect(bar).to_have_count(0)
            page7.locator(".feed-select-all input").check()
            bar.get_by_role("button", name="Refresh", exact=True).click()
            expect(page7.locator(".feed-discovery-card .form-hint[role=status]")).to_contain_text("Refreshed 2 feeds.")
            wait_read(page7, "Object.keys(market.feedRefreshStates).length === 2 && Object.values(market.feedRefreshStates).every((entry) => entry.status === 'READY')")
            expect(bar).to_have_count(0)
            page7.locator(".feed-select-all input").check()
            expect(bar).to_contain_text("2 selected")
            bar.get_by_role("button", name="Remove", exact=True).click()
            wait_read(page7, "market.feedSubscriptions?.length === 0 && market.feedItems?.length === 2")
            expect(page7.locator(".empty-state")).to_contain_text("No external feeds yet.")
            expect(bar).to_have_count(0)
            assert not errors7, errors7
            passed("OPML export/import round trip with duplicate detection; bulk pause, resume, refresh and remove")
            context7.close()
            browser.close()

        report.update(ok=True, remote_requests=[], page_errors=[], limits=[
            "Offline build acceptance uses synthetic state; live feeds are tested separately by tests/live-feeds.spec.py.",
            "Fault-injection, proxy-fallback and OPML responses are intercepted locally per engine; no run contacts the real network.",
        ])
        (output / f"report-{browser_name}.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        if browser_name == "chromium":
            (output / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        sys.stdout.write(f"PASS ({browser_name}): " + "; ".join(report["checks"]) + "\n")
    finally:
        server.shutdown()
        server.server_close()
        faulthandler.cancel_dump_traceback_later()


if __name__ == "__main__":
    main()
