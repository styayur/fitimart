"""U07 keyboard & accessibility verification for the static export.

Runs against a preview server (default http://localhost:4173). Every check
measures real DOM/computed-style state in Chromium; nothing is claimed from
source styles alone. Optional screenshots go to $A11Y_SHOT_DIR when set.

Sections:
  A  keyboard traversal + visible focus indicator on every tab stop
  B  command palette: open keys, results, Enter activation, Escape, focus restore
  C  mobile menu: disclosure state, Escape close, focus return
  D  accessible names for every interactive control on key pages
  E  WCAG contrast audit of rendered text (AA: 4.5 normal / 3.0 large)
  F  live-region feedback (toast announcement plumbing)
  G  touch targets (WCAG 2.5.8 AA minimum 24px; <44px reported as findings)
  H  responsive reflow at 320/390/768/1280 (no sideways scroll, no clipped controls)
  I  heading sanity (>=1 h1 per page)
"""

import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("FITIMART_A11Y_BASE", "http://localhost:4173")
SHOT_DIR = os.environ.get("A11Y_SHOT_DIR")

PAGES = ["/", "/marketplace", "/marketplace/openai-api", "/future", "/feeds",
         "/settings", "/search", "/library", "/cart", "/dashboard", "/worlds", "/lab"]
CONTRAST_PAGES = ["/", "/marketplace", "/settings", "/feeds", "/dashboard", "/library", "/worlds", "/lab"]

failures = []
findings = []


def check(section, ok, detail):
    status = "PASS" if ok else "FAIL"
    print(f"[{section}] {status}: {detail}")
    if not ok:
        failures.append(f"{section}: {detail}")


def shot(page, name):
    if SHOT_DIR:
        os.makedirs(SHOT_DIR, exist_ok=True)
        page.screenshot(path=os.path.join(SHOT_DIR, name), full_page=True)


ACTIVE_INFO_JS = """
() => {
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: 'BODY' };
  const cs = getComputedStyle(el);
  return {
    tag: el.tagName,
    cls: String(el.className || ''),
    label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
    indicator: {
      outlineVisible: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
      shadowVisible: cs.boxShadow !== 'none' && cs.boxShadow !== '',
    },
  };
}
"""

INTERACTIVE_SCAN_JS = """
() => {
  const out = [];
  for (const el of document.querySelectorAll('button, a[href], select, input, textarea, [role=button]')) {
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const visible = rect.width > 0 && rect.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    if (!visible) continue;
    const label = (el.getAttribute('aria-label') || el.getAttribute('title') ||
      (el.labels && el.labels.length ? el.labels[0].textContent : '') || el.textContent || '').trim();
    const labelledBy = el.getAttribute('aria-labelledby');
    const imgAlt = el.querySelector('img[alt]');
    out.push({
      tag: el.tagName,
      cls: String(el.className || ''),
      label,
      named: Boolean(label || labelledBy || imgAlt),
      rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
    });
  }
  return out;
}
"""

# Single-pass contrast audit: samples every visible element with direct text,
# composites translucent background layers up to the first opaque ancestor.
# Gradient backgrounds are reported separately as approximations.
CONTRAST_AUDIT_JS = """
() => {
  const toRgb = (str) => {
    const m = str.match(/rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/);
    return m ? [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])] : null;
  };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const effBg = (el) => {
    const layers = [];
    let node = el;
    let gradient = false;
    let opaque = false;
    while (node) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && cs.backgroundImage.includes('gradient')) gradient = true;
      const bg = cs.backgroundColor;
      if (bg && bg !== 'transparent') {
        const parts = bg.replace(/rgba?\\(|\\)|\\s/g, '').split(',');
        const a = parts.length > 3 ? parseFloat(parts[3]) : 1;
        if (a > 0) {
          layers.push([parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2]), a]);
          if (a >= 1) { opaque = true; break; }
        }
      }
      node = node.parentElement;
    }
    if (!opaque) layers.push([255, 255, 255, 1]);
    let out = layers[layers.length - 1].slice(0, 3);
    for (let i = layers.length - 2; i >= 0; i--) {
      const [r, g, b, a] = layers[i];
      out = [r * a + out[0] * (1 - a), g * a + out[1] * (1 - a), b * a + out[2] * (1 - a)];
    }
    return { rgb: out, gradient };
  };
  const failures = [];
  const approx = [];
  const all = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) continue;
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.5) continue;
    // sr-only spans are clipped to 1x1 and never seen; contrast rules do not apply
    if (rect.width <= 2 && rect.height <= 2) continue;
    const direct = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (!direct) continue;
    const fg = toRgb(cs.color);
    if (!fg) continue;
    const bg = effBg(el);
    let la = lum(fg);
    let lb = lum(bg.rgb);
    if (la < lb) { const t = la; la = lb; lb = t; }
    const ratio = (la + 0.05) / (lb + 0.05);
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const entry = {
      ratio: Math.round(ratio * 100) / 100,
      need: large ? 3.0 : 4.5,
      size, weight,
      text: direct.slice(0, 40),
      cls: String(el.className || '').slice(0, 40),
      color: cs.color,
      bg: 'rgb(' + bg.rgb.map((c) => Math.round(c)).join(', ') + ')',
    };
    all.push(entry);
    if (bg.gradient) approx.push(entry);
    else if (ratio < entry.need) failures.push(entry);
  }
  all.sort((x, y) => x.ratio - y.ratio);
  return { failures, approx, lowest: all.slice(0, 5), total: all.length };
}
"""


def active_info(page):
    return page.evaluate(ACTIVE_INFO_JS)


def section_a(page):
    page.goto(BASE + "/", wait_until="networkidle")
    page.evaluate("document.activeElement && document.activeElement.blur()")
    stops = []
    for _ in range(14):
        page.keyboard.press("Tab")
        stops.append(active_info(page))
    names = [s.get("label", "") for s in stops]
    expected = ["Fitimart home", "Market", "Collection", "Search all items", "Submit search",
                "Search market", "Favorites", "Wallet", "Shopping bag", "Toggle navigation"]
    missing = [e for e in expected if not any(e.lower() in n.lower() for n in names)]
    check("A.tab-order", not missing,
          f"tab sequence reaches key controls; visited={names}; missing={missing}")
    no_indicator = [s for s in stops if s.get("tag") != "BODY" and
                    not (s["indicator"]["outlineVisible"] or s["indicator"]["shadowVisible"])]
    check("A.visible-focus", not no_indicator,
          f"all {len(stops)} tab stops show a focus indicator; offenders={no_indicator}")
    shot(page, "a11y-focus-ring.png")


def section_b(page):
    page.goto(BASE + "/", wait_until="networkidle")
    page.keyboard.press("/")
    dialog = page.locator("[role=dialog][aria-modal=true]")
    check("B.slash-opens", dialog.count() == 1, "pressing '/' opens the command palette dialog")
    focused_input = page.evaluate(
        "() => document.activeElement && document.activeElement.classList.contains('command-input')")
    check("B.autofocus", focused_input, "palette input receives focus on open")

    page.keyboard.type("openai")
    page.wait_for_timeout(200)
    results = page.locator(".command-item")
    count = results.count()
    first_label = results.first.inner_text() if count else ""
    check("B.results", count > 0 and "OpenAI" in first_label,
          f"query 'openai' yields {count} result(s), first='{first_label[:40]}'")
    shot(page, "a11y-palette-results.png")

    page.keyboard.press("Tab")
    focused = active_info(page)
    check("B.result-tabbable", focused.get("tag") == "BUTTON",
          f"Tab moves focus into results (focused tag={focused.get('tag')} cls={focused.get('cls')})")
    page.keyboard.press("Enter")
    page.wait_for_timeout(600)
    navigated = page.url.rstrip("/") != BASE.rstrip("/")
    check("B.enter-activates", navigated, f"Enter on a result navigates (url={page.url})")
    check("B.enter-closes", dialog.count() == 0, "palette closes after activation")

    page.goto(BASE + "/", wait_until="networkidle")
    search_btn = page.get_by_role("button", name="Search market", exact=True)
    search_btn.focus()
    page.keyboard.press("Control+k")
    check("B.ctrlk-opens", dialog.count() == 1, "Ctrl+K opens the palette")
    page.keyboard.press("Escape")
    check("B.escape-closes", dialog.count() == 0, "Escape closes the palette")
    restored = page.evaluate(
        "() => document.activeElement && document.activeElement.getAttribute('aria-label')")
    check("B.focus-restore", restored == "Search market",
          f"focus returns to trigger after close (activeElement aria-label={restored!r})")

    page.goto(BASE + "/", wait_until="networkidle")
    page.keyboard.press("/")
    page.keyboard.press("Escape")
    check("B.slash-escape", dialog.count() == 0, "'/' then Escape closes without error")


def section_c(browser):
    ctx = browser.new_context(locale="en-US",viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="networkidle")
    toggle = page.locator(".mobile-menu-button")
    toggle.click()
    menu = page.locator("nav.mobile-menu")
    expanded = toggle.get_attribute("aria-expanded")
    check("C.mobile-menu-opens", menu.count() == 1 and expanded == "true",
          f"toggle opens menu (aria-expanded={expanded})")
    for href in ["/worlds", "/lab", "/feeds", "/settings", "/future", "/library", "/marketplace"]:
        check("C.link"+href, menu.locator(f'a[href="{href}"],a[href="{href}/"]').is_visible(), "Menu destination "+href)
    shot(page, "a11y-mobile-menu.png")
    page.keyboard.press("Escape")
    check("C.escape-closes-menu", menu.count() == 0, "Escape closes the mobile menu")
    expanded = toggle.get_attribute("aria-expanded")
    focus_back = page.evaluate(
        "() => document.activeElement && document.activeElement.classList.contains('mobile-menu-button')")
    check("C.menu-focus-return", expanded == "false" and focus_back,
          f"aria-expanded={expanded}, focus returned to toggle={focus_back}")
    ctx.close()


def section_d(page):
    for path in PAGES:
        page.goto(BASE + path, wait_until="networkidle")
        controls = page.evaluate(INTERACTIVE_SCAN_JS)
        unnamed = [c for c in controls if not c["named"]]
        check(f"D.names[{path}]", not unnamed,
              f"{len(controls)} interactive controls scanned; unnamed={unnamed[:5]}")


def section_e(page):
    for path in CONTRAST_PAGES:
        page.goto(BASE + path, wait_until="networkidle")
        audit = page.evaluate(CONTRAST_AUDIT_JS)
        grouped = {}
        for f in audit["failures"]:
            key = (f["color"], f["bg"])
            g = grouped.setdefault(key, {"count": 0, "worst": f["ratio"], "sample": f["text"][:30]})
            g["count"] += 1
            g["worst"] = min(g["worst"], f["ratio"])
        check(f"E.contrast[{path}]", not audit["failures"],
              f"{audit['total']} text samples; lowest={[(e['ratio'], e['text'][:20]) for e in audit['lowest'][:3]]}")
        for (color, bg), g in sorted(grouped.items(), key=(lambda kv: kv[1]["worst"])):
            print(f"    [E] fail {color} on {bg}: x{g['count']} worst={g['worst']} e.g. '{g['sample']}'")
        if audit["approx"]:
            findings.append(
                f"E.gradient-approx[{path}]: {[(e['ratio'], e['text'][:20]) for e in audit['approx'][:5]]}")
            print(f"[E] note: {len(audit['approx'])} sample(s) on gradient backgrounds approximated (see findings)")


def section_f(page):
    page.goto(BASE + "/", wait_until="networkidle")
    region = page.locator(".toast-region[aria-live=polite]")
    check("F.live-region-presence", region.count() == 1,
          "toast live region exists before any action (announces proactively)")
    page.goto(BASE + "/marketplace/openai-api", wait_until="networkidle")
    page.get_by_role("button", name="Add to bag", exact=True).click()
    toast = page.locator(".toast-region .toast[role=status]")
    toast.first.wait_for(state="visible", timeout=5000)
    text = toast.first.inner_text()
    check("F.toast-announced", len(text.strip()) > 0,
          f"add-to-bag produces role=status toast in live region: '{text[:50]}'")


def section_g(browser):
    ctx = browser.new_context(locale="en-US",viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    for path in ["/", "/marketplace", "/marketplace/openai-api"]:
        page.goto(BASE + path, wait_until="networkidle")
        controls = page.evaluate(INTERACTIVE_SCAN_JS)
        tiny = [c for c in controls if min(c["rect"]["w"], c["rect"]["h"]) < 24]
        small = [(round(c["rect"]["w"]), round(c["rect"]["h"]),
                  c["cls"][:30] or c["tag"], c["label"][:20])
                 for c in controls if 24 <= min(c["rect"]["w"], c["rect"]["h"]) < 44]
        check(f"G.touch[{path}]", not tiny,
              f"{len(controls)} controls; sub-24px={[(round(c['rect']['w'], 1), round(c['rect']['h'], 1), c['cls'][:30] or c['tag'], c['label'][:20]) for c in tiny]}; "
              f"sub-44px={small[:6]}")
        if small:
            findings.append(f"G.sub-44[{path}]: {small}")
    ctx.close()


def section_h(page):
    # WCAG 1.4.10 Reflow: content must not require two-dimensional scrolling.
    # The scrollX probe verifies the page cannot actually scroll sideways;
    # clipped decorative overflow is recorded as a finding, interactive
    # controls extending past the viewport are failures.
    for width, height in [(320, 800), (390, 844), (768, 1024), (1280, 720)]:
        page.set_viewport_size({"width": width, "height": height})
        for path in ["/", "/marketplace", "/settings"]:
            page.goto(BASE + path, wait_until="networkidle")
            overflow = page.evaluate(
                """() => {
                  window.scrollTo(60, window.scrollY);
                  const scrollX = window.scrollX;
                  window.scrollTo(0, window.scrollY);
                  const visible = (el) => {
                    const cs = getComputedStyle(el);
                    const r = el.getBoundingClientRect();
                    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
                  };
                  // Content inside an intentional horizontal scroller (overflow-x
                  // auto/scroll) is reachable by design; reflow does not apply to it.
                  const inScroller = (el) => {
                    for (let node = el.parentElement; node; node = node.parentElement) {
                      const ox = getComputedStyle(node).overflowX;
                      if (ox === 'auto' || ox === 'scroll') return true;
                    }
                    return false;
                  };
                  const interactiveWide = [...document.querySelectorAll('button, a[href], select, input, textarea, [role=button]')]
                    .filter(visible)
                    .filter((el) => !inScroller(el))
                    .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
                    .slice(0, 5).map((el) => el.tagName + '.' + String(el.className).slice(0, 30));
                  const scrollerItems = [...document.querySelectorAll('button, a[href], select, input, textarea, [role=button]')]
                    .filter(visible)
                    .filter(inScroller)
                    .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length;
                  const decorative = [...document.querySelectorAll('body *')]
                    .filter(visible)
                    .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).length;
                  return { scrollX, interactiveWide, scrollerItems, decorative,
                           scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth };
                }""")
            ok = overflow["scrollX"] == 0 and not overflow["interactiveWide"]
            check(f"H.reflow[{width}px {path}]", ok,
                  f"scrollX={overflow['scrollX']} interactive-wide={overflow['interactiveWide']} "
                  f"scrollWidth={overflow['scroll']}/{overflow['client']} decorative-overflow={overflow['decorative']}")
            if overflow["scrollerItems"]:
                findings.append(
                    f"H.scroller-overflow[{width}px {path}]: {overflow['scrollerItems']} control(s) inside an intentional "
                    "overflow-x scroller extend past the viewport (scrollable by design)")
            if overflow["decorative"]:
                findings.append(
                    f"H.decorative-overflow[{width}px {path}]: {overflow['decorative']} element(s) past viewport, "
                    "clipped by body overflow-x hidden, no sideways scroll")


def section_i(page):
    for path in PAGES:
        page.goto(BASE + path, wait_until="networkidle")
        h1 = page.locator("h1").count()
        check(f"I.h1[{path}]", h1 >= 1, f"{h1} <h1> element(s)")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(locale="en-US",viewport={"width": 1280, "height": 720})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        section_a(page)
        section_b(page)
        section_c(browser)
        section_d(page)
        section_e(page)
        section_f(page)
        section_g(browser)
        section_h(page)
        section_i(page)

        check("Z.page-errors", not errors, f"pageerrors: {errors}")
        ctx.close()
        browser.close()

    if findings:
        print("\nFINDINGS (non-blocking):")
        for f in findings:
            print(" -", f)
    if failures:
        print(f"\nA11Y FAILED: {len(failures)} check(s)")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print("\nA11Y OK: all keyboard/accessibility checks passed")


if __name__ == "__main__":
    main()