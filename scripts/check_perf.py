"""Measure static-export weight and cold-load timings for one out/ directory.

Usage: python scripts/check_perf.py [out-dir] [label]
Serves the directory on 127.0.0.1, reports artifact bytes (total, first-load JS/CSS
per page) and median browser timings over five cold loads per page. Output: JSON.
"""
import functools
import http.server
import json
import statistics
import sys
import threading
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

PAGES = ["/", "/marketplace/", "/feeds/"]
RUNS = 5

TIMINGS = """
async () => {
  const nav = performance.getEntriesByType('navigation')[0];
  const fcp = performance.getEntriesByName('first-contentful-paint')[0];
  const lcp = performance.getEntriesByType('largest-contentful-paint').slice(-1)[0];
  return {
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
    load: Math.round(nav.loadEventEnd - nav.startTime),
    fcp: fcp ? Math.round(fcp.startTime) : null,
    lcp: lcp ? Math.round(lcp.startTime) : null,
    transfer: nav.transferSize,
  };
}
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def first_load_bytes(out_dir: Path, page: str, prefix: str = ""):
    html_path = out_dir / (page.strip("/") or "index") / "index.html"
    if not html_path.exists():
        html_path = out_dir / "index.html"
    html = html_path.read_text(encoding="utf-8", errors="ignore")
    js = css = 0
    import re
    for match in re.finditer(r'(?:src|href)="(/[^"]+\.(?:js|css))"', html):
        asset = out_dir / match.group(1).removeprefix(prefix).lstrip("/")
        assert asset.is_file(), asset
        if asset.exists():
            size = asset.stat().st_size
            if match.group(1).endswith(".js"):
                js += size
            else:
                css += size
    return {"js": js, "css": css}


def main():
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("out")
    label = sys.argv[2] if len(sys.argv) > 2 else "current"
    if not out_dir.is_dir():
        sys.stderr.write(f"missing directory: {out_dir}\n")
        sys.exit(2)
    total = sum(f.stat().st_size for f in out_dir.rglob("*") if f.is_file())
    result = {"label": label, "outDir": str(out_dir), "totalBytes": total, "pages": {}}
    prefix = "/fitimart" if "/fitimart/_next/" in (out_dir / "index.html").read_text(encoding="utf8") else ""
    root = out_dir.parent if prefix else out_dir
    if prefix and out_dir.name != "fitimart":
        raise ValueError("Mount a Pages build inside a directory named fitimart.")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for page in PAGES:
            samples = []
            for _ in range(RUNS):
                context = browser.new_context(viewport={"width": 1440, "height": 1000})

                def route(route):
                    hostname = urlparse(route.request.url).hostname
                    if hostname in ("127.0.0.1", "localhost", None):
                        route.continue_()
                    else:
                        route.abort()

                context.route("**/*", route)
                measured = context.new_page()
                measured.goto(origin + prefix + page, wait_until="load")
                measured.locator("h1").first.wait_for()
                measured.wait_for_timeout(1200)
                samples.append(measured.evaluate(TIMINGS))
                context.close()
            medians = {}
            for key in ("domContentLoaded", "load", "fcp", "lcp"):
                values = [s[key] for s in samples if s[key] is not None]
                medians[key] = statistics.median(values) if values else None
            result["pages"][page] = {
                "firstLoad": first_load_bytes(out_dir, page, prefix),
                "medianMs": medians,
                "samples": samples,
            }
        browser.close()
    server.shutdown()
    sys.stdout.write(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    main()
