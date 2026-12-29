#!/usr/bin/env python3
"""Offline Playwright visual & interaction verification for Work Deck Dev Utils."""

from pathlib import Path
import sys
import tempfile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "dist"
SCREENSHOTS = ROOT / "assets" / "screenshots"


def build_offline_html() -> str:
    styles = (DIST / "styles.css").read_text(encoding="utf-8")
    icons = (DIST / "icons.svg").read_text(encoding="utf-8")
    script_uri = (DIST / "webview.js").resolve().as_uri()
    return f"""<!DOCTYPE html>
<html lang="en" data-initial-tool="hub">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Work Deck Dev Utils (Test)</title>
  <style>{styles}</style>
</head>
<body>
  <div id="svg-sprite" hidden>{icons}</div>
  <div id="app" class="app-shell"></div>
  <script src="{script_uri}"></script>
</body>
</html>"""


def assert_no_overflow(page, label: str) -> None:
    overflow = page.evaluate(
        "() => document.documentElement.scrollWidth > document.documentElement.clientWidth"
    )
    assert not overflow, f"Horizontal overflow detected at {label}"


def main() -> int:
    SCREENSHOTS.mkdir(parents=True, exist_ok=True)
    console_errors: list[str] = []
    page_errors: list[str] = []

    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as tmp:
        tmp.write(build_offline_html())
        html_path = Path(tmp.name)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            context = browser.new_context(viewport={"width": 1280, "height": 800})
            page = context.new_page()
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            page.goto(html_path.as_uri(), wait_until="networkidle")

            # Verify Hub in Dark & Light themes at 1280px and 640px
            assert_no_overflow(page, "hub-dark-1280")
            page.screenshot(path=str(SCREENSHOTS / "hub-dark.png"))

            page.get_by_test_id("theme-toggle").click()
            assert page.get_attribute("html", "data-theme") == "light"
            assert_no_overflow(page, "hub-light-1280")
            page.screenshot(path=str(SCREENSHOTS / "hub-light.png"))

            page.set_viewport_size({"width": 640, "height": 800})
            assert_no_overflow(page, "hub-light-640")
            page.set_viewport_size({"width": 1280, "height": 800})
            page.get_by_test_id("theme-toggle").click()  # back to dark

            # 1. Converter
            page.locator('[data-tool="converter"]').click()
            page.get_by_test_id("converter-input").fill('[{"name":"dev-deck","ok":true}]')
            page.wait_for_timeout(300)
            assert "dev-deck" in page.get_by_test_id("converter-output").inner_text()
            page.screenshot(path=str(SCREENSHOTS / "converter-dark.png"))
            page.get_by_test_id("clear-btn").click()
            assert page.get_by_test_id("converter-input").input_value() == ""

            # 2. cURL Builder
            page.locator('[data-tool="curl"]').click()
            page.get_by_test_id("curl-url").fill("https://api.example.com/v1/users?role=admin")
            assert "curl" in page.get_by_test_id("curl-bash").inner_text()
            assert "curl.exe" in page.get_by_test_id("curl-ps").inner_text()
            page.screenshot(path=str(SCREENSHOTS / "curl-dark.png"))
            page.get_by_test_id("clear-btn").click()
            assert page.get_by_test_id("curl-bash").inner_text() == ""

            # 3. String Tools
            page.locator('[data-tool="string"]').click()
            page.get_by_test_id("string-input").fill("work_deck_dev_utils")
            assert "workDeckDevUtils" in page.locator("table").inner_text()

            # 4. JWT Decoder
            page.locator('[data-tool="jwt"]').click()
            sample_jwt = (
                "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
                "eyJzdWIiOiJ1c2VyXzEiLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTk5OTk5OTk5OX0."
                "signature"
            )
            page.get_by_test_id("jwt-input").fill(sample_jwt)
            assert "user_1" in page.get_by_test_id("jwt-payload").inner_text()
            page.screenshot(path=str(SCREENSHOTS / "jwt-dark.png"))

            # 5. Codec
            page.locator('[data-tool="codec"]').click()
            page.get_by_test_id("codec-input").fill("hello world")
            assert page.get_by_test_id("codec-output").inner_text() == "aGVsbG8gd29ybGQ="

            # 6. Diff
            page.locator('[data-tool="diff"]').click()
            page.get_by_test_id("diff-left").fill('{"a":1}')
            page.get_by_test_id("diff-right").fill('{"a":2}')
            page.wait_for_timeout(300)
            assert "+1 added" in page.locator("main").inner_text()

            # 7. Epoch
            page.locator('[data-tool="epoch"]').click()
            page.get_by_test_id("epoch-input").fill("1700000000")
            assert "2023-11-14T22:13:20.000Z" in page.locator("main").inner_text()

            # 8. Regex
            page.locator('[data-tool="regex"]').click()
            page.get_by_test_id("regex-pattern").fill("(\\w+)=(\\d+)")
            page.get_by_test_id("regex-input").fill("a=1 b=2")
            page.wait_for_timeout(300)
            assert "2 matches" in page.locator("main").inner_text()

            # 9. Cron
            page.locator('[data-tool="cron"]').click()
            assert "Every 15 minutes" in page.get_by_test_id("cron-desc").inner_text()

            # 10. Query Params
            page.locator('[data-tool="query"]').click()
            page.get_by_test_id("query-url").fill("https://example.com?x=1&y=2")
            assert '"x": "1"' in page.get_by_test_id("query-json").input_value()

            # 11. UUID & Hash
            page.locator('[data-tool="hash"]').click()
            assert len(page.get_by_test_id("uuid-output").inner_text().splitlines()) == 5
            page.get_by_test_id("hash-input").fill("abc")
            page.wait_for_timeout(200)
            assert "ba7816bf8f01cfea" in page.locator("main").inner_text()

            # Responsive 640px check on a dense tool
            page.set_viewport_size({"width": 640, "height": 800})
            assert_no_overflow(page, "hash-dark-640")

            browser.close()
    finally:
        html_path.unlink(missing_ok=True)

    assert not console_errors, f"Console errors: {console_errors}"
    assert not page_errors, f"Page errors: {page_errors}"

    # Optional carousel GIF if Pillow is installed
    try:
        from PIL import Image

        frames = [
            Image.open(SCREENSHOTS / name).convert("P", palette=Image.ADAPTIVE)
            for name in ["hub-dark.png", "converter-dark.png", "curl-dark.png", "jwt-dark.png", "hub-light.png"]
        ]
        frames[0].save(
            SCREENSHOTS / "demo.gif",
            save_all=True,
            append_images=frames[1:],
            duration=1400,
            loop=0,
        )
    except Exception:
        pass

    print("Playwright visual & interaction checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
