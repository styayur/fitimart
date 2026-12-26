"""Systematic visual acceptance for the static export: screenshots and mechanical layout checks.

Serves out/ on 127.0.0.1 with every remote request aborted, walks each page at each
viewport, writes full-page screenshots to work/dependency-browser/visual/, and fails on
broken images, horizontal overflow, unloaded webfonts, missing key landmarks, or
collapsed interactive regions. Deterministic and offline; no golden-pixel comparison.
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "work" / "dependency-browser" / "visual"
VIEWPORTS = [(1440, 1000), (768, 900), (390, 844)]
PAGES = [
    ("home", "/"),
    ("marketplace", "/marketplace/"),
    ("marketplace-compact", "/marketplace/?view=compact"),
    ("product", "/marketplace/openai-api"),
    ("future", "/future/"),
    ("feeds", "/feeds/"),
    ("library", "/library/"),
    ("worlds","/worlds/"),
    ("lab","/lab/"),
    ("search", "/search/"),
    ("settings", "/settings/"),
    ("dashboard", "/dashboard/"),
    ("cart", "/cart/"),
]
LANDMARKS = {
    "home": [".feature-print", ".site-shell", ".shop-product", ".global-find"],
    "marketplace": [".grid-products", ".market-view-toggle"],
    "marketplace-compact": [".grid-products-compact"],
    "product": ["h1"],
    "future": ["h1"],
    "feeds": [".feed-add-card", ".feed-discovery-card"],
    "library": ["h1"],
    "worlds":["h1"],
    "lab":["h1"],
    "search": ["h1"],
    "settings": ["h1"],
    "dashboard": [".wallet-layout"],
    "cart": ["h1"],
}
PROBE_RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Visual Feed</title><link>https://example.com/</link><description>Seeded feed for visual states.</description>
<item><title>Visual entry with a fairly long title to test wrapping</title><link>https://example.com/entry</link><guid>visual-1</guid>
<pubDate>Tue, 10 Dec 2026 10:00:00 GMT</pubDate><description>Visual body.</description></item></channel></rss>"""

MEASURE = """
() => {
  const brokenImages = [...document.images].filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src);
  const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const tinyTargets = [...document.querySelectorAll('main button, main a[href]')]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.width < 12 || r.height < 12); })
    .map((el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
  const emptyMain = !document.querySelector('main')?.textContent?.trim();
  return { brokenImages, overflow, tinyTargets, emptyMain,
           fontsReady: document.fonts.status === 'loaded' || document.fonts.size === 0 };
}
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT / "out")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    report = {"ok": False, "screenshots": [], "checks": [], "failures": []}

    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="en-US")

        def route_request(route):
            hostname = urlparse(route.request.url).hostname
            if hostname in ("127.0.0.1", "localhost", None):
                route.continue_()
            elif hostname == "example.com":
                route.fulfill(status=200, headers={"Content-Type": "application/rss+xml"}, body=PROBE_RSS)
            else:
                route.abort()

        context.route("**/*", route_request)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        for name, path in PAGES:
            page.goto(origin + path, wait_until="networkidle")
            if name in ("marketplace", "marketplace-compact"):
                expect(page.locator(".grid-products, .grid-products-compact").first).to_be_visible()
            if name == "feeds":
                page.locator(".feed-add-card input[type=url]").fill("https://example.com/feed.xml")
                page.locator(".feed-add-card input:not([type=url]):not([type=number])").first.fill("Visual Feed")
                page.locator(".feed-add-card button[type=submit]").click()
                expect(page.locator(".feed-subscription-card")).to_have_count(1)
                expect(page.locator('.badge[data-status="READY"]')).to_be_visible(timeout=20_000)
            if name == "library":
                page.evaluate("() => localStorage.setItem('fitimart-read-status-v1', JSON.stringify({'openai-api': true}))")
                page.reload(wait_until="networkidle")
            for width, height in VIEWPORTS:
                page.set_viewport_size({"width": width, "height": height})
                page.wait_for_timeout(250)
                slug = f"{name}-{width}"
                if width == 390:
                    expect(page.locator(".site-shell")).to_be_visible()
                measurement = page.evaluate(MEASURE)
                for selector in LANDMARKS[name]:
                    found = page.locator(selector).count()
                    report["checks"].append({"page": slug, "landmark": selector, "count": found})
                    if found == 0:
                        report["failures"].append(f"{slug}: missing landmark {selector}")
                if measurement["brokenImages"]:
                    report["failures"].append(f"{slug}: broken images {measurement['brokenImages'][:3]}")
                if measurement["overflow"] > 0:
                    report["failures"].append(f"{slug}: horizontal overflow {measurement['overflow']}px")
                if measurement["emptyMain"]:
                    report["failures"].append(f"{slug}: main region rendered empty")
                if not measurement["fontsReady"]:
                    report["failures"].append(f"{slug}: webfonts not settled")
                if measurement["tinyTargets"]:
                    report["failures"].append(f"{slug}: collapsed interactive targets {measurement['tinyTargets'][:3]}")
                page.screenshot(path=str(OUT_DIR / f"{slug}.png"), full_page=True)
                report["screenshots"].append(f"{slug}.png")

        context.close()
        browser.close()

    if errors:
        report["failures"].append(f"pageerrors: {errors}")
    report["ok"] = not report["failures"]
    (OUT_DIR / "report-visual.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    if report["ok"]:
        sys.stdout.write(f"VISUAL OK: {len(report['screenshots'])} screenshots, {len(report['checks'])} landmark checks\n")
    else:
        sys.stdout.write("VISUAL FAILURES:\n" + "\n".join(" - " + f for f in report["failures"]) + "\n")
    sys.exit(0 if report["ok"] else 1)


if __name__ == "__main__":
    main()
