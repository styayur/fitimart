"""Exercise the export or public Pages with a disposable, isolated profile."""
import functools
import http.server
import json
import re
from pathlib import Path
import sys
import threading
from playwright.sync_api import expect, sync_playwright
from check_browser import Handler, READ, wait_read

production = len(sys.argv) > 1 and sys.argv[1] == "pages"
out = Path("work/axiology") / ("pages" if production else "root")
out.mkdir(parents=True, exist_ok=True)
report = {"errors": [], "screens": [], "checks": []}
server = None
if production:
    root = "https://styayur.github.io/fitimart/"
else:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory="out"))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    root = f"http://127.0.0.1:{server.server_port}/"
report["root"] = root


def run(browser):
    ctx = browser.new_context(locale="en-US", reduced_motion="reduce")
    page = ctx.new_page()
    page.on("pageerror", lambda e: report["errors"].append(str(e)))
    page.on("response", lambda r: report["errors"].append(r.url) if r.status >= 400 else None)
    page.set_default_timeout(12000)

    def go(path):
        response = page.goto(root + path, wait_until="networkidle")
        assert response.ok
        expect(page.locator(".wallet-button")).not_to_have_text("—")

    def btn(label):
        return page.get_by_role("button", name=label, exact=True)

    def state():
        return page.evaluate(READ)

    def wait(expression):
        wait_read(page, expression)

    def shot(name):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
        page.screenshot(path=out / (name + ".png"))
        report["screens"].append(name)

    def check(name):
        print(name, flush=True)
        report["checks"].append(name)

    go("")
    initial = state()
    for lang in ["en", "zh"]:
        page.locator(".language-toggle select, select.language-toggle").first.select_option(lang)
        wait(f"market.languagePreference === '{lang}'")
        for width in [1920,1440,1024,390]:
            page.set_viewport_size({"width":width,"height":844 if width==390 else 1000})
            expect(page.locator(".feature-print")).to_have_count(3)
            shot(f"{lang}-{width}")
    page.locator("select[aria-label='语言']").select_option("en")
    wait("market.languagePreference === 'en'")
    page.locator(".global-find input").fill("Tidal Atlas")
    page.locator(".global-find input").press("Enter")
    expect(page.locator(".shop-product")).to_have_count(1)
    btn("Gallery").click()
    expect(page.locator('[data-view="gallery"]')).to_be_visible()
    page.reload(wait_until="networkidle")
    expect(page.locator('[data-view="gallery"]')).to_be_visible()
    btn("Compact").click()
    expect(page.locator(".compact-row")).to_have_count(1)
    btn("Storefront").click()
    page.locator(".shop-product h3 a").click()
    expect(page.locator("h1")).to_have_text("Tidal Atlas")
    shot("detail-390")
    page.locator("main details summary").click()
    cover = page.locator("main input[type=file]")
    cover.set_input_files({"name":"bad.png","mimeType":"image/png","buffer":b"not an image"})
    expect(page.locator(".toast-region")).to_contain_text("valid image")
    assert "artwork" not in state()
    cover.set_input_files(out/"detail-390.png")
    wait("market.artwork?.length === 1")
    expect(page.locator(".ax-detail img")).to_be_visible()
    btn("Remove local cover").click()
    wait("market.artwork.length === 0")
    expect(page.locator(".ax-detail .print svg")).to_be_visible()
    btn("Add to bag").click()
    wait("market.cartProductIds[0] === 'tidal-atlas'")
    check("Bilingual screens, global search, layouts, detail, cart")
    go("worlds/")
    page.get_by_label("Name",exact=True).fill("Island")
    btn("Create").click()
    wait("market.world?.name === 'Island'")
    expect(btn("Island")).to_be_disabled()
    assert not state()["cartProductIds"] and not state()["orders"]
    page.get_by_role("combobox",name="Pricing",exact=True).select_option("uniform")
    page.get_by_label("Price in millionths").fill("1")
    btn("Apply prices").click()
    wait("market.world.rule.uniformAtomic === '1'")
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    shot("worlds-390")
    island = state()
    go("marketplace/tidal-atlas/")
    expect(page.locator(".detail-token-price")).to_contain_text("0.000001")
    page.once("dialog",lambda d:d.accept())
    btn("Buy now").click()
    wait("market.orders.length === 1")
    assert int(island["wallet"]["balanceAtomic"])-int(state()["wallet"]["balanceAtomic"])==1
    go("library/")
    page.once("dialog",lambda d:d.accept("Coast"))
    btn("New collection").click()
    page.get_by_label("Coast",exact=True).click()
    expect(page.get_by_label("Coast",exact=True)).to_be_checked()
    wait("market.shelves?.[0].ids[0] === 'tidal-atlas'")
    page.reload(wait_until="networkidle")
    expect(page.get_by_label("Coast",exact=True)).to_be_checked()
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    shot("collection-390")
    go("worlds/")
    page.get_by_label("Name",exact=True).fill("Fork")
    btn("Duplicate").click()
    wait("market.world.name === 'Fork'")
    assert state()["orders"][0]["totalAtomic"]=="1"
    page.once("dialog",lambda d:d.accept())
    btn("Reset current world").click()
    wait("market.orders.length === 0")
    page.once("dialog",lambda d:d.accept())
    btn("Delete current world").click()
    wait("market.world.id === 'default'")
    assert state()["wallet"]==initial["wallet"] and state()["cartProductIds"]==["tidal-atlas"]
    assert state()["parked"][0]["orders"][0]["totalAtomic"]=="1"
    with page.expect_download() as dl:
        btn("Export configuration").click()
    page.locator("input[type=file]").set_input_files(dl.value.path())
    wait("market.parked.length === 2")
    assert not state()["cartProductIds"] and state()["world"]["id"]!="default"
    btn("Island").click()
    wait("market.world.name === 'Island'")
    assert state()["shelves"][0]["ids"]==["tidal-atlas"]
    check("World create, switch, fork, reset, delete, import, micro price, collection persistence")
    page.get_by_label("Price in millionths").fill("9"*30)
    btn("Apply prices").click()
    wait("market.world.rule.uniformAtomic.length === 30")
    assert state()["orders"][0]["totalAtomic"]=="1"
    go("")
    btn("Add OpenAI API to bag").click()
    wait("market.cartProductIds.includes('openai-api')")
    go("checkout/")
    for width in [320,390,1024]:
        page.set_viewport_size({"width":width,"height":844})
        title=page.locator(".checkout-item > div > strong").first
        assert title.evaluate("el=>el.getBoundingClientRect().height<40"),width
        shot("large-price-"+str(width))
    page.get_by_role("checkbox").check()
    expect(page.get_by_role("button",name=re.compile("^Pay"))).to_be_disabled()
    check("Long price reflows, insufficient funds block payment, receipt survives repricing")
    go("lab/")
    before=state()
    btn("Start session").click()
    btn("Choose").first.click()
    expect(btn("Export JSON")).to_have_count(0)
    btn("End session").click()
    page.get_by_label("Record selections",exact=False).check()
    page.get_by_label("Hide provider",exact=False).check()
    page.get_by_role("combobox",name="Order",exact=True).select_option("random")
    btn("Start session").click()
    btn("Choose").first.click()
    expect(btn("Selected")).to_have_count(1)
    expect(page.locator(".compact-row small")).to_have_count(0)
    with page.expect_download() as dl:
        btn("Export JSON").click()
    study=json.loads(dl.value.path().read_text(encoding="utf8"))
    assert len(study["events"])==1 and study["changes"]["hideSource"]
    with page.expect_download() as table:
        btn("Export CSV").click()
    assert "price_atomic" in table.value.path().read_text(encoding="utf8")
    btn("End session").click()
    page.locator("input[type=file]").set_input_files(dl.value.path())
    expect(btn("Selected")).to_be_disabled()
    assert state()==before
    page.set_viewport_size({"width":1440,"height":960})
    shot("replay")
    check("Explicit event consent, source mask, selection, CSV, deterministic replay and unchanged wallet")
    go("marketplace/?source=RSS")
    expect(page.locator(".empty-state")).to_be_visible()
    shot("empty")
    assert not report["errors"],report
    ctx.close()


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run(browser)
        browser.close()
        report["complete"]=True
finally:
    (out/"report.json").write_text(json.dumps(report,indent=2),encoding="utf8")
    if server:
        server.shutdown()
