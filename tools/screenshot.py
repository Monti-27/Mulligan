"""Screenshot a page with the system Chrome.

Usage: python3 tools/screenshot.py <url> <out.png> [width] [height] [wait_ms] [full]
Example: python3 tools/screenshot.py http://localhost:3100/trade/SOL /tmp/trade.png 1440 900 2500
Add "full" as the 6th arg for a full-page capture. Optional env CLICK="css selector" clicks
an element before the capture (repeat with ';' between selectors).
"""
import os
import sys

from playwright.sync_api import sync_playwright


def main() -> None:
    url, out = sys.argv[1], sys.argv[2]
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 1440
    height = int(sys.argv[4]) if len(sys.argv) > 4 else 900
    wait_ms = int(sys.argv[5]) if len(sys.argv) > 5 else 2500
    full = len(sys.argv) > 6 and sys.argv[6] == "full"
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url, wait_until="networkidle", timeout=60_000)
        page.wait_for_timeout(wait_ms)
        for selector in filter(None, os.environ.get("CLICK", "").split(";")):
            page.click(selector.strip())
            page.wait_for_timeout(1200)
        page.screenshot(path=out, full_page=full)
        browser.close()
    print(f"saved {out}")
    for e in errors:
        print(f"console error: {e}")


if __name__ == "__main__":
    main()
