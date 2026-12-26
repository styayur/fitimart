"""Check native tab visibility in an extracted Pages package without forced focus emulation."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, tempfile, time, sys, json, http.server, functools, threading

with (
    tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder,
    sync_playwright() as pw,
    http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=sys.argv[1])
    ) as server,
):
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/fitimart/"
    proc = subprocess.Popen(
        [
            pw.chromium.executable_path,
            "--headless",
            "--no-first-run",
            "--disable-default-apps",
            "--disable-background-networking",
            "--remote-debugging-port=0",
            "--user-data-dir=" + folder,
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        endpoint = Path(folder) / "DevToolsActivePort"
        for i in range(80):
            if endpoint.exists():
                break
            time.sleep(0.25)
        browser = pw.chromium.connect_over_cdp(
            "http://127.0.0.1:" + endpoint.read_text().splitlines()[0], no_defaults=True
        )
        ctx = browser.contexts[0]
        p = ctx.pages[0]
        errors = []
        ctx.on("weberror", lambda error: errors.append(str(error.error)))
        assert p.goto(base + "feeds/", wait_until="networkidle").ok
        p.locator(".feed-add-card input[type=url]").wait_for(state="visible")
        p.evaluate(
            "window.states=[];document.addEventListener('visibilitychange',()=>states.push(document.visibilityState))"
        )
        q = ctx.new_page()
        assert q.goto(base + "settings/", wait_until="networkidle").ok
        q.locator(".settings-card").first.wait_for(state="visible")
        version = json.loads(Path("package.json").read_text(encoding="utf8"))["version"]
        assert q.locator(".settings-version").inner_text() in ("Version " + version, "版本 " + version)
        for i in range(5):
            q.bring_to_front()
            p.wait_for_timeout(350)
            p.bring_to_front()
            p.wait_for_timeout(350)
        result = {
            "version": q.locator(".settings-version").inner_text(),
            "events": p.evaluate("states"),
            "engine": browser.version,
            "errors": errors,
        }
        print(json.dumps(result))
        assert not errors
        assert result["events"] == ["hidden", "visible"] * 5
        ctx.close()
        browser.close()
    finally:
        proc.terminate()
        proc.wait()
        server.shutdown()
