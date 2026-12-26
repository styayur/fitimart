"""Live-service acceptance for public RSS, Atom, JSON Feed, public CORS proxies, and translation."""
from __future__ import annotations

from datetime import datetime, timezone
import html
import re
import xml.etree.ElementTree as ET
import functools
import http.server
import json
import os
from pathlib import Path
import sys
import threading

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "work" / "live-feeds"
OUT.mkdir(parents=True, exist_ok=True)

FEEDS = [
    ("https://hnrss.org/frontpage", "Hacker News RSS", "RSS"),
    ("https://github.blog/feed/", "GitHub Blog RSS", "RSS"),
    ("https://daringfireball.net/feeds/json", "Daring Fireball JSON Feed", "JSON_FEED"),
    ("https://github.com/atom/atom/releases.atom", "Atom Releases Feed", "ATOM"),
    ("https://sspai.com/feed", "少数派", "RSS"),
    ("https://blog.rust-lang.org/feed.xml", "Rust Blog", "ATOM"),
    ("https://www.jsonfeed.org/feed.json", "JSON Feed", "JSON_FEED"),
]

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


def source_titles(body, fmt):
    if fmt == "JSON_FEED":
        titles = [item.get("title", "") for item in json.loads(body)["items"]]
    else:
        assert not re.search(r"<!DOCTYPE|<!ENTITY", body, re.I)
        root = ET.fromstring(body)
        nodes = root.findall(".//{*}entry" if fmt == "ATOM" else ".//{*}item")
        titles = ["".join(node.itertext()) for entry in nodes for node in entry.findall("{*}title")]
    return {" ".join(html.unescape(re.sub("<[^>]*>", "", title)).split())[:300] for title in titles}


def import_live(page, url, label, fmt, evidence):
    expected = {url: "direct", "https://proxy.cors.dev/" + url: "cors-dev", "https://cors.tools/" + url: "cors-tools"}
    requests, responses = [], []

    def observe(request):
        if request.url in expected:
            requests.append(expected[request.url])

    def response_seen(response):
        if response.url in expected:
            responses.append(response)

    page.on("request", observe)
    page.on("response", response_seen)
    try:
        page.locator(".feed-add-card input[type=url]").fill(url)
        page.locator(".feed-add-card input:not([type=url]):not([type=number])").first.fill(label)
        page.locator(".feed-add-card button[type=submit]").click()
        card = page.locator(".feed-subscription-card").filter(has=page.get_by_role("heading", name=label, exact=True))
        expect(card).to_be_visible(timeout=65_000)
        market = page.evaluate(READ)
        sub = next(s for s in market["feedSubscriptions"] if s["feedUrl"] == url)
        state = market["feedRefreshStates"][sub["id"]]
        source = next(s for s in market["feedSources"] if s["id"] == sub["sourceId"])
        items = [i for i in market["feedItems"] if i["subscriptionId"] == sub["id"]]
        evidence.update(state=state, format=source["format"], count=len(items))
        assert requests and requests[0] == "direct", requests
        assert source["format"] == fmt and len(items) == state["importedCount"] > 0, state
        assert not state["usedCache"] and not state.get("notModified") and not state.get("lastFailure")
        assert state["lastSuccessAt"] and not state["truncated"]
        adapter = requests[-1]
        assert adapter in market["proxySettings"]["enabledAdapterIds"]
        if url in {"https://sspai.com/feed", "https://blog.rust-lang.org/feed.xml", "https://www.jsonfeed.org/feed.json"}:
            assert adapter == "direct", "Expected direct CORS support"
        assert state["proxyId"] == adapter
        path, status = ("direct", "READY") if adapter == "direct" else ("proxy", "DEGRADED")
        assert state["deliveryPath"] == path and state["status"] == status
        assert responses and responses[-1].status == 200 and expected[responses[-1].url] == adapter
        if path == "proxy":
            assert len(requests) > 1 and not any(r.ok and r.url == url for r in responses)
        body = page.evaluate("url => window.observedBodies.get(url)", responses[-1].url)
        assert body, "Missing observed browser response body"
        titles = source_titles(body, fmt)
        expect(card.locator(f'.badge[data-status="{status}"]')).to_be_visible()
        card.get_by_role("button", name="Health details").click()
        expect(card.locator(".feed-health-details dd").first).to_have_text(path)
        names = card.locator(".feed-item-row div:first-child > a").all_inner_texts()
        assert names and all(name in {i["title"] for i in items} for name in names), names
        assert any(name in titles for name in names), "No visible product matches the network response"
        evidence["matched"] = True
        return next(i for i in items if i["title"] in names and i["title"] in titles)
    finally:
        evidence["attempts"] = requests
        evidence["http"] = [r.status for r in responses]
        page.remove_listener("request", observe)
        page.remove_listener("response", response_seen)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    base = os.environ.get("BASE_URL", "").rstrip("/")
    server = None
    if not base:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT / "out")))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}"
    report = {"ok": False, "baseUrl": base, "feeds": [], "proxies": [], "translation": None}
    report["utc"] = datetime.now(timezone.utc).isoformat()
    failures = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 1100}, locale="en-US")
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            # CDP sometimes evicts failed-CORS request bodies. Observe the exact native response
            # consumed by the app without intercepting, fulfilling or replaying any requests.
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
            page.goto(base + "/feeds/", wait_until="networkidle")

            products = []
            for url, label, fmt in FEEDS:
                evidence = {"url": url, "title": label}
                report["feeds"].append(evidence)
                try:
                    product = import_live(page, url, label, fmt, evidence)
                    products.append(product)
                except Exception as exc:
                    evidence["error"] = str(exc)[:500] or type(exc).__name__
                    failures.append(label)
                print(json.dumps(evidence), flush=True)

            # Exercise both configured public proxy adapters from the browser origin.
            proxy_results = page.evaluate("""
                async () => {
                  const target = 'https://hnrss.org/frontpage';
                  const urls = [
                    ['cors-dev', 'https://proxy.cors.dev/' + target],
                    ['cors-tools', 'https://cors.tools/' + target],
                  ];
                  const results = [];
                  for (const [id, url] of urls) {
                    try {
                    const response = await fetch(url, {credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)});
                    const body = await response.text();
                    results.push({ id, status: response.status, contentType: response.headers.get('content-type'), ok: response.ok && body.includes('<rss') });
                    } catch (error) { results.push({id, ok:false, error:String(error)}); }
                  }
                  return results;
                }
            """)
            report["proxies"] = proxy_results
            for result in proxy_results:
                if not result["ok"]:
                    failures.append(result["id"])

            page.goto(base + "/marketplace/?source=RSS", wait_until="networkidle")
            expect(page.locator(".shop-product").first).to_be_visible()
            report["marketplaceRssProducts"] = page.locator(".shop-product").count()
            assert report["marketplaceRssProducts"] > 0
            assert products
            first = products[0]
            first_card = page.locator(".shop-product").filter(has=page.get_by_text(first["title"], exact=True)).first
            expect(first_card).to_be_visible()
            first_name = first_card.locator("h3").inner_text().strip()
            before = page.evaluate(READ)
            first_card.locator(".quick-add").click()
            for _ in range(200):
                if page.evaluate(READ)["cartProductIds"] == [first["productId"]]:
                    break
                page.wait_for_timeout(50)
            else:
                raise AssertionError("Selected live product was not committed to the bag")
            page.goto(base + "/cart/", wait_until="networkidle")
            expect(page.locator(".bag-item").first).to_contain_text(first_name)
            report["rssProductAddedToBag"] = first_name
            page.goto(base + "/checkout/", wait_until="networkidle")
            page.get_by_role("checkbox").check()
            page.get_by_role("button", name=re.compile("^Pay")).click()
            expect(page.locator(".purchase-success")).to_be_visible()
            page.reload(wait_until="networkidle")
            after = page.evaluate(READ)
            order, = after["orders"]
            assert order["items"][0]["productId"] == first["productId"] in after["libraryProductIds"]
            assert order["items"][0]["name"] == first_name and order["items"][0]["originKind"] == "RSS"
            assert int(before["wallet"]["balanceAtomic"]) - int(after["wallet"]["balanceAtomic"]) == int(order["totalAtomic"]) > 0
            assert before["feedItems"] == after["feedItems"]
            report["persistedPurchase"] = order["totalAtomic"]
            report["purchasedSource"] = next(s["feedUrl"] for s in after["feedSubscriptions"] if s["id"] == first["subscriptionId"])
            page.goto(base + "/feeds/", wait_until="networkidle")
            # A separate fault phase can only abort transport. No successful response is mocked.
            card = page.locator(".feed-subscription-card").filter(has=page.get_by_role("heading", name=FEEDS[0][1], exact=True))
            if report["feeds"][0].get("matched"):
                blocked = []
                def fail(route):
                    blocked.append(route.request.url)
                    route.abort()
                page.route("**/hnrss.org/frontpage", fail)
                refresh = card.locator(".feed-subscription-actions button").first
                refresh.click()
                expect(card.locator('.badge[data-status="STALE"]')).to_be_visible(timeout=15000)
                recovered = page.evaluate(READ)["feedRefreshStates"][first["subscriptionId"]]
                assert recovered["usedCache"] and recovered["deliveryPath"] == "cache" and recovered["cachedAt"]
                card.locator(".feed-card-controls button").last.click()
                expect(card.locator("p.form-hint")).to_contain_text(re.compile("cache", re.I))
                refresh.click()
                expect(card.locator('.badge[data-status="BACKOFF"]')).to_be_visible(timeout=15000)
                failed = page.evaluate(READ)["feedRefreshStates"][first["subscriptionId"]]
                assert failed["lastFailure"] and not failed["usedCache"] and not failed.get("deliveryPath")
                assert failed["importedCount"] == 0 and len(blocked) >= 4
                page.unroute("**/hnrss.org/frontpage", fail)
                report["injectedFailures"] = {"requestsBlocked":len(blocked), "withCache":"STALE","withoutCache":"BACKOFF"}

            # MyMemory is free and keyless. Verify one real translation, then the UI fallback behavior.
            page.select_option('select[aria-label="Language"]', "zh")
            expect(page.get_by_role("heading", level=1)).to_contain_text("把开放网络")
            toggle = page.locator(".translation-toggle").first
            expect(toggle).to_be_visible(timeout=15_000)
            original = toggle.locator("..").locator(".feed-item-description").inner_text()
            toggle.click()
            translation_error = page.locator(".translation-error")
            translated_label = page.locator(".translation-label").first
            try:
                expect(translated_label).to_be_visible(timeout=25_000)
                toggle.click()
                expect(translated_label).not_to_be_visible()
                expect(toggle.locator("..").locator(".feed-item-description")).to_have_text(original)
                report["translation"] = {"ok": True, "provider": "MyMemory", "ui": "translated text displayed"}
            except Exception:
                error_text = translation_error.first.inner_text() if translation_error.count() else "no translation label or error"
                failures.append("MyMemory")
                report["translation"] = {"ok": False, "provider": "MyMemory", "error": error_text}
                raise AssertionError(f"Live MyMemory translation failed: {error_text}")

            page.screenshot(path=str(OUT / "live-feeds.png"), full_page=True)
            assert not errors, errors
            report["pageErrors"] = errors
            assert not failures, failures
            assert {f["state"]["deliveryPath"] for f in report["feeds"]} == {"direct", "proxy"}
            report["ok"] = True
            report["limits"] = [
                "Public proxies and MyMemory are third-party best-effort services; availability and quotas are not guaranteed.",
                "Browser acceptance was performed only for the listed feeds at this run time.",
            ]
            (OUT / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
            sys.stdout.write("PASS live feeds: " + json.dumps(report, ensure_ascii=False) + "\n")
            context.close()
            browser.close()
    finally:
        report["failures"] = failures
        (OUT / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        if server:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    main()
