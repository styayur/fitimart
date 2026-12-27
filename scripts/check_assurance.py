"""Exercise an isolated release export using local, deterministic feeds and a fresh browser profile."""
import argparse
import functools
import http.server
import json
import re
import tempfile
import threading
from pathlib import Path
from time import perf_counter

from playwright.sync_api import expect, sync_playwright

from check_browser import Handler, READ, wait_read


def run(pw, base, output, rounds):
    errors, unexpected = [], []
    start = perf_counter()
    report = {"rounds": rounds, "errors": errors, "unexpected": unexpected}
    refreshes = -1

    def intercept(route):
        nonlocal refreshes
        address = route.request.url
        if address.startswith(base) or address.startswith("http://127.0.0.1:"):
            return route.continue_()
        headers = {"Access-Control-Allow-Origin": "*"}
        if address == "https://example.org/":
            return route.fulfill(headers=headers, content_type="text/html", body='<link rel="alternate" type="application/rss+xml" href="/daily.xml">')
        if address == "https://example.org/daily.xml":
            refreshes += 1
            entries = "".join(f'<item><guid>id-{i}</guid><title>Dispatch {i:04}</title><description><![CDATA[<p>Article {i}</p><script>window.untrusted=true</script><svg><title>Remove me</title></svg><form>Private</form>]]></description></item>'
                              for i in range(max(1, refreshes), max(1, refreshes)+250))
            return route.fulfill(headers=headers, content_type="application/rss+xml", body=f"<rss><channel><title>Daily</title><language>en</language>{entries}</channel></rss>")
        if address.startswith("https://example.org/"):
            return route.fulfill(headers=headers, status=404)
        if address.startswith("https://api.mymemory.translated.net/get?"):
            return route.fulfill(headers=headers, json={"responseStatus":200,"responseData":{"translatedText":"测试译文"}})
        unexpected.append(address)
        route.abort()

    def configure(context):
        context.route("**/*", intercept)
        context.on("response", lambda response: unexpected.append([response.url, response.status])
                   if response.url.startswith(base) and response.status >= 400 else None)
        context.on("weberror", lambda error: errors.append(str(error.error)))
        page = context.pages[0] if context.pages else context.new_page()
        page.set_default_timeout(12000)
        return page

    def go(path):
        response = page.goto(base + path, wait_until="domcontentloaded")
        assert response.ok, path

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    def market():
        return page.evaluate("async()=>JSON.parse(JSON.stringify(await ("+READ+")()))")

    def measure():
        return page.evaluate("""async () => ({heap:performance.memory.usedJSHeapSize,
          bytes:(await navigator.storage.estimate()).usage})""")

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        options = dict(locale="en-US", viewport={"width":1280,"height":720}, reduced_motion="reduce",
                       args=["--enable-precise-memory-info"])
        ctx = pw.chromium.launch_persistent_context(profile, **options)
        page = configure(ctx)
        go("settings/")
        expect(page.locator(".settings-version")).to_be_visible()
        report["version"] = page.locator(".settings-version").inner_text()
        assert report["version"] == "Version " + json.loads(Path("package.json").read_text(encoding="utf8"))["version"]
        expect(button("Save economy settings")).to_be_visible()
        original = market()
        low, high = page.get_by_label("Minimum USD"), page.get_by_label("Maximum USD")
        low.fill("20000")
        high.fill("10000")
        button("Save economy settings").click()
        expect(page.locator(".settings-message-error")).to_be_visible()
        assert market()["wallet"] == original["wallet"]
        high.fill("20000")
        button("Save economy settings").click()
        wait_read(page, "market.economy.randomMaxUsd === '20000'")
        page.reload()
        expect(low).to_have_value("20000")
        page.once("dialog", lambda dialog: dialog.dismiss())
        button("Reset wallet to initial wealth").click()
        assert market()["wallet"] == original["wallet"]
        page.once("dialog", lambda dialog: dialog.accept())
        button("Reset wallet to initial wealth").click()
        wait_read(page, "market.wallet.balanceAtomic === '20000000000'")
        assert market()["walletAdjustments"][0]["previousAtomic"] == original["wallet"]["balanceAtomic"]
        report["customReset"] = True
        for width, height in [(360,800),(390,844),(768,1024),(1280,720),(1920,1080)]:
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_timeout(250)
            page.screenshot(path=output / f"settings-{width}.png")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.evaluate("Array.from(document.querySelectorAll('*')).filter(e=>e.getBoundingClientRect().right>innerWidth).slice(0,12).map(e=>[e.className,e.getBoundingClientRect().right])")

        page.set_viewport_size(options["viewport"])
        go("feeds/")
        page.get_by_label("Homepage URL").fill("https://example.org/")
        button("Discover feeds").click()
        button("Subscribe").first.click()
        card = page.locator(".feed-subscription-card")
        expect(card.locator('[data-status="DEGRADED"]')).to_be_visible()
        state = market()
        assert len(state["feedItems"]) == 200 and state["feedItems"][0]["description"].startswith("Article")
        assert not page.evaluate("!!window.untrusted")
        assert not card.locator(".feed-item-row script, .feed-item-row form, .feed-item-row svg title").count()
        assert all("Private" not in x["description"] and "Remove me" not in x["description"] for x in state["feedItems"])
        page.select_option('select[aria-label="Language"]',"zh")
        card.locator(".translation-toggle").first.click()
        expect(card.locator(".feed-item-description").first).to_have_text("测试译文")
        page.select_option('select[aria-label="语言"]',"en")
        expect(card.locator(".feed-item-description").first).to_contain_text("Article")
        report["discoverySanitizationLanguage"] = True
        button("Edit subscription").click()
        card.locator(".feed-edit-grid select").select_option("RESEARCH")
        card.locator("input[inputmode=decimal]").fill("0.123456")
        button("Save changes").click()
        wait_read(page, "market.feedSubscriptions[0].priceAtomic === '123456'")
        page.reload()
        expect(card).to_be_visible()
        assert market()["feedSubscriptions"][0]["category"] == "RESEARCH"
        report["before"] = measure()
        peer = ctx.new_page()
        peer.goto(base+"dashboard/")
        page.bring_to_front()
        # Playwright forces focus in headless tabs. Inject visibility separately from tab switching.
        page.evaluate("""() => {
            window.changes = 0;
            window.setVisibility = state => {
                Object.defineProperty(document, 'visibilityState', { configurable:true, value:state });
                document.dispatchEvent(new Event('visibilitychange'));
                window.changes++;
            };
        }""")
        for i in range(rounds):
            page.wait_for_timeout(2000)
            button("Refresh").click()
            wait_read(page, f"market.feedItems.length === {251+i}")
            if i % 3 == 0:
                page.evaluate("setVisibility('hidden')")
                peer.bring_to_front()
                page.wait_for_timeout(300)
                page.bring_to_front()
                page.evaluate("setVisibility('visible')")
                ctx.set_offline(True)
                expect(page.get_by_text(re.compile("You're offline"))).to_be_visible()
                ctx.set_offline(False)
                expect(page.get_by_text(re.compile("You're offline"))).not_to_be_visible()
        report["injectedVisibilityChanges"] = page.evaluate("changes")
        assert report["injectedVisibilityChanges"] >= 2, report
        report["offlineCycles"] = (rounds+2)//3
        report["refreshes"] = refreshes
        report["feedItems"] = len(market()["feedItems"])
        started = perf_counter()
        go("marketplace/?source=RSS&view=compact")
        expect(page.locator(".compact-row").first).to_be_visible()
        report["renderMs"] = round((perf_counter()-started)*1000)
        started = perf_counter()
        page.locator(".search-input").first.fill("Dispatch 0001")
        expect(page.locator(".compact-row")).to_have_count(1)
        report["searchMs"] = round((perf_counter()-started)*1000)
        favorite = page.locator(".compact-row button[aria-pressed]").first
        for i in range(21):
            favorite.click()
            expect(favorite).to_have_attribute("aria-pressed", "true" if i%2 == 0 else "false")
        page.locator(".compact-quick-add").click()
        wait_read(page, "market.cartProductIds.length === 1")
        go("marketplace/openai-api/")
        page.once("dialog", lambda dialog: dialog.accept())
        button("Buy now").click()
        wait_read(page,"market.orders.length === 1")
        assert len(market()["cartProductIds"]) == 1
        elapsed = []
        for n in range(rounds):
            go("")
            button("Add OpenAI API to bag").click()
            wait_read(page, "market.cartProductIds.includes('openai-api')")
            go("checkout/")
            page.get_by_role("checkbox").check()
            started = perf_counter()
            page.get_by_role("button",name=re.compile("^Pay")).click()
            expect(page.locator(".purchase-success")).to_be_visible()
            elapsed.append(round((perf_counter()-started)*1000))
            peer.get_by_role("button",name="Reload",exact=True).click()
            expect(peer.locator(".order-record")).to_have_count(n+2)
            wait_read(peer, f"market.orders.length === {n+2}")
            if n == 0:
                assert len(market()["orders"][0]["items"]) == 2
        report["checkoutMs"] = elapsed
        peer.locator(".order-record summary").first.click()
        with peer.expect_download() as receipt:
            peer.locator(".order-record").first.get_by_role("button").click()
        assert "480" in receipt.value.path().read_text(encoding="utf8")
        report["receipt"] = True
        peer.close()
        assert len(market()["orders"]) == rounds+1
        assert int(market()["wallet"]["balanceAtomic"]) == 20000000000-(rounds+1)*480000000-123456
        go("library/")
        collected = page.locator(".collected-pass").filter(has_text="Dispatch 0001")
        collected.locator(".collected-actions a").first.click()
        expect(page.locator("h1")).to_have_text("Dispatch 0001")
        assert "/marketplace/view/" in page.url and "slug=" in page.url
        page.reload()
        expect(page.locator("h1")).to_have_text("Dispatch 0001")
        go("library/")
        expect(collected).to_be_visible()
        page.keyboard.press("Control+k")
        page.locator(".command-input").fill("Dispatch 0001")
        page.locator(".command-item").filter(has_text="Dispatch 0001").click()
        expect(page.locator("h1")).to_have_text("Dispatch 0001")
        assert "/marketplace/view/" in page.url and "slug=" in page.url
        report["feedNavigation"] = ["library","reload","command palette"]
        go("dashboard/")
        ctx.grant_permissions(["clipboard-read","clipboard-write"])
        button("Show exact balance").click()
        button("Copy exact amount").click()
        expect(button("Copied")).to_be_visible()
        copied = page.evaluate("navigator.clipboard.readText()")
        # A prefetched dashboard can retain a hidden, unhydrated wallet.
        balance = page.locator(".wallet-card:visible .wallet-value")
        expect(balance).to_have_count(1)
        expect(balance).to_be_visible()
        assert copied == balance.inner_text() and ".876544" in copied
        expect(balance).to_have_attribute("aria-label", copied)
        report["copied"] = copied
        go("settings/")
        with page.expect_download() as download:
            button("Export marketplace data").click()
        backup = output / "roundtrip.json"
        download.value.save_as(backup)
        snapshot = json.loads(backup.read_text(encoding="utf8"))["state"]
        assert snapshot == {k:v for k,v in market().items() if k != "revision"}
        report["after"] = measure()
        ctx.close()
        ctx = pw.chromium.launch_persistent_context(profile, **options)
        page = configure(ctx)
        go("settings/")
        expect(page.get_by_label("Minimum USD")).to_have_value("20000")
        assert snapshot == {k:v for k,v in market().items() if k != "revision"}
        ctx.close()
        browser = pw.chromium.launch()
        ctx = browser.new_context(locale="en-US")
        page = configure(ctx)
        go("settings/")
        expect(page.locator(".settings-version")).to_be_visible()
        expect(button("Export marketplace data")).to_be_visible()
        baseline = market()
        upload = page.locator('input[type="file"]')
        upload.set_input_files({"name":"bad.json","mimeType":"application/json","buffer":b'{"credits":-5}'})
        expect(page.locator(".settings-message-error")).to_be_visible()
        assert market() == baseline
        page.once("dialog",lambda dialog:dialog.accept())
        upload.set_input_files(backup)
        wait_read(page,f"market.orders.length === {rounds+1}")
        assert snapshot == {k:v for k,v in market().items() if k != "revision"}
        report.update(restart=True, restore=True, orders=rounds+1, favoriteToggles=21)
        browser.close()
    assert not errors and not unexpected, (errors,unexpected)
    report["seconds"] = round(perf_counter()-start,2)
    print(json.dumps(report,indent=2))
    (output/"report.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path, default=Path("out"), nargs="?")
    parser.add_argument("--subpath",default="")
    parser.add_argument("--rounds",type=int,default=12)
    args = parser.parse_args()
    args.subpath = args.subpath.strip("/")
    if args.subpath:
        args.subpath += "/"
    directory = Path("work/assurance/ui")
    directory.mkdir(parents=True,exist_ok=True)
    with http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Handler,directory=str(args.directory))) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as playwright:
                run(playwright, f"http://127.0.0.1:{server.server_port}/{args.subpath}", directory, args.rounds)
        finally:
            server.shutdown()
