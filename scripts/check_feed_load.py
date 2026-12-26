"""Run against out, or specify the parent of an extracted fitimart/ directory."""

import functools
import http.server
import json
import re
import sys
import threading
from pathlib import Path
from time import perf_counter
from check_browser import Handler, READ, wait_read
from playwright.sync_api import sync_playwright, expect

directory = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
out = Path("work/assurance/load")
out.mkdir(parents=True, exist_ok=True)
count = [0] * 3
held = []
report = {"requests": count, "pages": {}, "errors": []}


def answer(route, n):
    count[n] += 1
    start = 200 * (count[n] - 1)
    body = "".join(
        f"<item><guid>row-{n}-{i}</guid><title>Item {n} {i:04d} {'Z' * 254 if i % 100 == 0 else '公开信息'} </title><description>Text {i}</description></item>"
        for i in range(start, start + 200)
    )
    route.fulfill(
        body=f"<rss><channel><title>Source {n}</title>{body}</channel></rss>",
        content_type="application/rss+xml",
        headers={"Access-Control-Allow-Origin": "*"},
    )


def route(r):
    if r.request.url.startswith(base):
        return r.continue_()
    m = re.match("https://example.org/feed([0-2]).xml", r.request.url)
    if not m:
        raise ValueError(r.request.url)
    n = int(m[1])
    # Hold all three manual refreshes, then deliver them in reverse order.
    # A concurrent loser must report a conflict without replacing the winner.
    if count[n] == 1:
        held.append((r, n))
        if len(held) == 3:
            for request, index in reversed(held):
                answer(request, index)
    else:
        answer(r, n)


with (
    http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Handler, directory=directory)
    ) as server,
    sync_playwright() as pw,
):
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/" + (
        "fitimart/" if (directory / "fitimart/index.html").is_file() else ""
    )
    browser = pw.chromium.launch()
    ctx = browser.new_context(
        locale="en-US", viewport={"width": 1280, "height": 720}, reduced_motion="reduce"
    )
    ctx.route("**/*", route)
    page = ctx.new_page()
    page.on("pageerror", lambda e: report["errors"].append(str(e)))
    page.goto(base + "feeds/", wait_until="networkidle")
    for n in range(3):
        page.get_by_placeholder("https://example.com/feed.xml").fill(f"https://example.org/feed{n}.xml")
        page.get_by_role("button", name="Add feed", exact=True).click()
        wait_read(page, f"market.feedItems.length==={(n + 1) * 200}")
        expect(page.locator(".feed-subscription-card")).to_have_count(n + 1)
    cards = page.locator(".feed-subscription-card")
    expect(cards).to_have_count(3)
    page.evaluate(
        """() => {for(const c of document.querySelectorAll('.feed-subscription-card')) c.querySelector('.feed-subscription-actions button').click()}"""
    )
    wait_read(page, "market.feedItems.length >= 800")
    expect(cards.get_by_role("button", name="Refresh", exact=True)).to_have_count(3)
    state = page.evaluate(READ)
    report["afterConcurrent"] = len(state["feedItems"])
    assert len(held) == 3 and 800 <= len(state["feedItems"]) <= 1200 and not state["orders"]
    report["conflictNotice"] = bool(page.get_by_text(re.compile("Market changed|Retry refresh")).count())
    assert report["afterConcurrent"] == 1200 or report["conflictNotice"]
    page.locator(".feed-select-all input").check()
    page.locator(".feed-bulk-bar").get_by_role("button", name="Refresh", exact=True).click()
    wait_read(page, f"market.feedItems.length==={len(state['feedItems']) + 600}")
    rows = page.evaluate(READ)["feedItems"]
    assert len({r["productId"] for r in rows}) == len(rows)
    report["final"] = len(rows)
    assert len(rows) == report["afterConcurrent"] + 600 and count == [3, 3, 3]
    for path in ["feeds/", "marketplace/?source=RSS&view=compact", "library/"]:
        start = perf_counter()
        page.goto(base + path, wait_until="domcontentloaded")
        if path.startswith("marketplace"):
            expect(page.locator(".compact-row").first).to_be_visible()
            report["renderMs"] = round((perf_counter() - start) * 1000)
            start = perf_counter()
            page.locator(".search-input").first.fill("Item 2 0501")
            expect(page.locator(".compact-row")).to_have_count(1)
            report["searchMs"] = round((perf_counter() - start) * 1000)
            page.locator(".search-input").first.fill("Item 2 0500")
        if path == "library/":
            page.locator(".library-tab").filter(has_text="Archive").click()
            page.get_by_label("Search collection").fill("Item 2 0500")
        if path == "feeds/":
            expect(cards).to_have_count(3)
            expect(cards.get_by_text(re.compile("Z{200}")).first).to_be_visible()
        else:
            expect(page.get_by_text(re.compile("Item 2 0500 Z{200}")).first).to_be_visible()
        measures = []
        for w, h in [(360, 800), (390, 844), (768, 1024), (1280, 720), (1920, 1080)]:
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(320)
            measures.append(page.evaluate("document.documentElement.scrollWidth-innerWidth"))
            if w == 360:
                page.screenshot(path=out / (path.split("/")[0] + ".png"))
        report["pages"][path] = measures
    browser.close()
    server.shutdown()
    print(json.dumps(report))
    (out / "load.json").write_text(json.dumps(report, indent=2) + "\n")
    assert not any(any(v) for v in report["pages"].values()) and not report["errors"]
