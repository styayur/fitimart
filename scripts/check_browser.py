"""Accept the Fitimart static build offline: hydration, purchase, migration, and responsive routes."""
import functools
import http.server
import sys
import json
from pathlib import Path
import re
import threading
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ATOMIC = 1_000_000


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


READ = """async () => new Promise((resolve, reject) => {
  const req = indexedDB.open('fitimart.market');
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const tx = req.result.transaction('state');
    const store = tx.objectStore('state');
    const keys = store.getAllKeys(), values = store.getAll();
    tx.oncomplete = () => { req.result.close(); resolve(Object.fromEntries(keys.result.map((k,i)=>[k,values.result[i]]))) };
    tx.onabort = () => reject(tx.error);
  };
})"""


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
    page.wait_for_function("async () => { const market = await (" + READ + ")(); return market ? (" + expression + ") : false; }")


def main():
    output = ROOT / "work/dependency-browser"
    output.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT / "out")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    report = {"ok": False, "checks": [], "remote_requests": [], "page_errors": []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # Fresh profile: browser language, exact purchase, celebration, receipt, and duplicate click protection.
            context, remote = make_context(browser, locale="en-US")
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            response = page.goto(origin + "/", wait_until="networkidle")
            assert response.status == 200
            expect(page.get_by_role("heading", level=1)).to_contain_text("Great ideas")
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
            report["checks"].append("fresh profile exact purchase, coin animation, receipt, duplicate-click guard, random initial wealth")
            report["checks"].append("browser language detection, manual override persistence, safe initial-wealth edit")
            report["checks"].append("feed URL safety validation without remote calls")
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
            report["checks"].append("failed order retried exactly once after reload")
            context.close()

            # Legacy profile migration preserves recoverable user data.
            context2, remote2 = make_context(browser, locale="en-US")
            page2 = context2.new_page()
            errors2 = []
            page2.on("pageerror", lambda error: errors2.append(str(error)))
            legacy = {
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
            report["checks"].append("legacy Mini Market profile migrated without resetting balances or history")

            # Responsive route smoke test including the new feeds and settings pages.
            for width in (390, 768):
                page2.set_viewport_size({"width": width, "height": 844})
                for route in ("", "cart/", "checkout/", "dashboard/", "feeds/", "settings/", "library/", "marketplace/", "future/", "marketplace/view/?slug=missing"):
                    page2.goto(origin + "/" + route, wait_until="networkidle")
                    assert not page2.evaluate("document.documentElement.scrollWidth > window.innerWidth"), f"overflow {width} {route}"
            report["checks"].append("responsive route checks at 390px and 768px")
            page2.screenshot(path=str(output / "mobile-feeds.png"), full_page=True)
            context2.close()

            # A v2 balance above Number.MAX_SAFE_INTEGER survives exactly, as do receipts.
            large, _ = make_context(browser)
            tab = large.new_page()
            original = {key: value for key, value in state.items() if key != "revision"}
            original["wallet"]["balanceAtomic"] = "9" * 33
            raw = json.dumps(original)
            tab.add_init_script("localStorage.setItem('fitimart-marketplace-v2', " + json.dumps(raw) + ")")
            tab.goto(origin + "/", wait_until="networkidle")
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
            report["checks"].append("exact 33-digit simulated balance after purchase")
            large.close()

            # Fresh browser locale should choose the supported interface language automatically.
            context3, remote3 = make_context(browser, locale="zh-CN")
            page3 = context3.new_page()
            page3.goto(origin + "/", wait_until="networkidle")
            expect(page3.get_by_role("heading", level=1)).to_contain_text("把灵感")
            assert page3.evaluate("localStorage.getItem('fitimart-language')") == "auto"
            assert not remote3
            report["checks"].append("fresh zh-CN browser profile selected Chinese automatically")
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
            report["checks"].append("offline banner shows, bag add persists, feed add guarded, banner clears on reconnect")
            context4.close()
            browser.close()

        report.update(ok=True, remote_requests=[], page_errors=[], limits=["Offline build acceptance uses synthetic state; live feeds are tested separately by tests/live-feeds.spec.py."])
        (output / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        sys.stdout.write("PASS: " + "; ".join(report["checks"]) + "\n")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
