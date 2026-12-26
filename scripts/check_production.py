"""Run from the release checkout with its exact version to exercise live Pages in two fresh contexts."""

import hashlib
import json
from pathlib import Path
import re
import runpy
import sys
import uuid
from datetime import datetime, timezone

from playwright.sync_api import expect, sync_playwright

live = runpy.run_path("tests/live-feeds.spec.py")
READ = live["READ"]
root = "https://styayur.github.io/fitimart/"
expected = sys.argv[1]
package = Path(sys.argv[2]) / "fitimart"
if expected != json.loads(Path("package.json").read_text(encoding="utf8"))["version"]:
    raise ValueError("Run from the expected release checkout")
out = Path("work/assurance") / ("pages-" + expected)
out.mkdir(exist_ok=True, parents=True)
report = {
    "base": root,
    "expected": expected,
    "utc": datetime.now(timezone.utc).isoformat(),
    "pageErrors": [],
    "consoleErrors": [],
    "broken": [],
    "feed": {},
}
assets = set()


def run(browser):
    def setup():
        ctx = browser.new_context(
            locale="en-US", viewport={"width": 1280, "height": 720}, reduced_motion="reduce"
        )
        page = ctx.new_page()
        page.set_default_timeout(20000)
        page.on("pageerror", lambda error: report["pageErrors"].append(str(error)[:160]))
        page.on(
            "console",
            lambda msg: report["consoleErrors"].append(msg.text[:180]) if msg.type == "error" else None,
        )
        page.on("response", observe)
        page.add_init_script("""(() => {
          const nativeFetch = window.fetch.bind(window);
          window.observedBodies = new Map();
          window.fetch = async (...args) => {
            const response = await nativeFetch(...args);
            if (response.ok && response.type === 'cors') {
              window.observedBodies.set(response.url, response.clone().text());
            }
            return response;
          };
        })()""")
        return ctx, page

    def observe(response):
        if response.url.startswith("https://styayur.github.io/"):
            if response.status >= 400 or not response.url.startswith(root):
                report["broken"].append([response.url, response.status])
            if response.ok and "/_next/static/" in response.url:
                assets.add(response.url.split("?")[0][len(root) :])

    def go(path):
        r = page.goto(root + path, wait_until="networkidle")
        assert r.ok and page.url.startswith(root) and page.evaluate("isSecureContext"), path
        return r

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def market():
        return page.evaluate("async()=>JSON.parse(JSON.stringify(await (" + READ + ")()))")

    def wait(cond):
        for _ in range(200):
            if page.evaluate("async()=>{let m=await (" + READ + ")();return " + cond + "}"):
                return
            page.wait_for_timeout(50)
        raise AssertionError(cond)

    ctx, page = setup()
    response = go("settings/")
    report["version"] = page.locator(".settings-version").inner_text()
    assert report["version"] == "Version " + expected, report["version"]
    report["tls"] = response.security_details()["protocol"]
    report["settingsSha256"] = hashlib.sha256(response.body()).hexdigest()
    expect(button("Export marketplace data")).to_be_visible()
    wait("m.wallet?.initialized && typeof m.revision==='string'")
    archived = (package / "settings/index.html").read_bytes()
    report["archiveSettingsSha256"] = hashlib.sha256(archived).hexdigest()
    # Next assigns a separate build ID to each static export. Compare every other byte.
    marker = b'\\"b\\":\\"'
    def build_id(html):
        assert html.count(marker) == 1
        value = html.split(marker)[1][:21]
        assert re.fullmatch(rb"[a-zA-Z0-9_-]{21}", value)
        return value

    public_id, archive_id = build_id(response.body()), build_id(archived)
    assert response.body().replace(marker + public_id, marker + archive_id, 1) == archived
    report["buildIds"] = [public_id.decode(), archive_id.decode()]
    report["settingsEqualExceptBuildId"] = True
    initial = market()
    atomic = int(initial["wallet"]["balanceAtomic"])
    assert 10**12 <= atomic <= 10**18 and not atomic % 10**6 and not initial["orders"]
    assert initial["economy"]["initialWealthMode"] == "random"
    report["randomWallet"] = True
    go("")
    for w, h in [(360, 800), (390, 844), (768, 1024), (1280, 720), (1920, 1080)]:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(280)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), w
        if w in (390, 1280):
            page.screenshot(path=out / f"home-{w}.png")
    page.set_viewport_size({"width": 390, "height": 844})
    page.select_option('select[aria-label="Language"]', "zh")
    expect(page.locator('select[aria-label="语言"]')).to_be_visible()
    page.screenshot(path=out / "home-zh.png")
    page.select_option('select[aria-label="语言"]', "en")
    wait("m.languagePreference==='en'")
    page.set_viewport_size({"width": 1280, "height": 720})
    report["mobileBilingual"] = True
    go("feeds/")
    item = live["import_live"](page, *live["FEEDS"][4], report["feed"])
    report["feed"]["source"] = live["FEEDS"][4][0]
    go("marketplace/?source=RSS&view=compact")
    search = page.locator(".search-input").first
    expect(page.locator(".compact-row").first).to_be_visible()
    search.fill(uuid.uuid4().hex)
    expect(page.locator(".compact-row")).to_have_count(0)
    search.fill(item["title"][:18])
    expect(search).to_have_value(item["title"][:18])
    row = page.locator(".compact-row").filter(has_text=item["title"]).first
    expect(row).to_be_visible()
    report["search"] = True
    row.locator("button[aria-pressed]").first.click()
    wait("m.favoriteProductIds.length===1")
    row.locator(".compact-quick-add").click()
    wait("m.cartProductIds.length===1")
    assert market()["cartProductIds"] == [item["productId"]]
    go("checkout/")
    page.get_by_role("checkbox").check()
    page.get_by_role("button", name=re.compile("^Pay")).click()
    expect(page.locator(".purchase-success")).to_be_visible()
    with page.expect_download() as receipt:
        button("Save receipt").click()
    page.reload(wait_until="networkidle")
    paid = market()
    (order,) = paid["orders"]
    assert order["items"][0]["productId"] == item["productId"] in paid["libraryProductIds"]
    assert item["productId"] in paid["favoriteProductIds"]
    text = receipt.value.path().read_text(encoding="utf8")
    assert order["id"] in text and "Simulation only." in text
    assert item["title"] + " x 1 @" in text
    for label, field in [("Total", "totalAtomic"), ("Wallet after purchase", "balanceAfterAtomic")]:
        dollars, fraction = divmod(int(order[field]), 1_000_000)
        assert fraction == 0 and f"{label}: {dollars:,}.00 USD" in text
    assert order["balanceAfterAtomic"] == paid["wallet"]["balanceAtomic"]
    assert atomic - int(paid["wallet"]["balanceAtomic"]) == int(order["totalAtomic"]) > 0
    report.update(debit=order["totalAtomic"], receipt=True, favorite=True, persistent=True)
    go("library/")
    expect(page.get_by_role("heading", name=item["title"], exact=True)).to_be_visible()
    page.locator(".collected-pass .collected-actions a").first.click()
    expect(page.locator("h1")).to_have_text(item["title"])
    page.reload(wait_until="networkidle")
    expect(page.locator("h1")).to_have_text(item["title"])
    assert "/marketplace/view/" in page.url
    report["feedNavigation"] = True
    go("library/")
    button("Mark read").click()
    expect(button("Mark unread")).to_be_visible()
    page.locator(".library-tab").filter(has_text="Archive").click()
    page.get_by_label("Search collection").fill(item["title"][:18])
    page.get_by_label("Filter by read status").select_option("READ")
    page.get_by_label("Filter by ownership").select_option("OWNED")
    expect(page.locator(".library-row")).to_have_count(1)
    report["archiveFilter"] = True
    go("settings/")
    with page.expect_download() as download:
        button("Export marketplace data").click()
    data = download.value.path().read_bytes()
    state = json.loads(data)["state"]
    assert state == {k: v for k, v in market().items() if k != "revision"}
    ctx.close()
    ctx, page = setup()
    go("settings/")
    expect(button("Export marketplace data")).to_be_visible()
    before_invalid = market()
    upload = page.locator("input[type=file]")
    upload.set_input_files({"name": "broken.json", "mimeType": "application/json", "buffer": b"{"})
    expect(page.locator(".settings-message-error")).to_be_visible()
    assert market() == before_invalid and not before_invalid["orders"]
    page.once("dialog", lambda d: d.accept())
    upload.set_input_files({"name": "market.json", "mimeType": "application/json", "buffer": data})
    wait("m.orders.length===1")
    page.reload(wait_until="networkidle")
    expect(button("Export marketplace data")).to_be_visible()
    assert state == {k: v for k, v in market().items() if k != "revision"}
    ctx.set_offline(True)
    banner = page.get_by_text(re.compile("You're offline"))
    expect(banner).to_be_visible()
    ctx.set_offline(False)
    expect(banner).not_to_be_visible()
    report.update(invalidBackupRejected=True, restore=True, offlineRecovery=True)
    report["assetDigests"] = {}
    for path in sorted(assets):
        assert path.startswith("_next/static/") and ".." not in path
        response = ctx.request.get(root + path)
        assert response.ok and response.body() == (package / path).read_bytes(), path
        report["assetDigests"][path] = hashlib.sha256(response.body()).hexdigest()
    ctx.close()
    assert assets and not any(report[k] for k in ["broken", "pageErrors", "consoleErrors"]), report
    report["ok"] = True


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    report["engine"] = browser.version
    try:
        run(browser)
    finally:
        browser.close()
        report["assets"] = sorted(assets)
        (out / "post.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
        print(json.dumps(report, ensure_ascii=False))
