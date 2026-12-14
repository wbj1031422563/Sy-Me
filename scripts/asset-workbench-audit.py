from pathlib import Path
import sys

from playwright.sync_api import sync_playwright


BASE_URL = "http://127.0.0.1:4173"
SCREENSHOT = Path.home() / "AppData" / "Local" / "Temp" / "asset-workbench-audit.png"
sys.stdout.reconfigure(encoding="utf-8")


with sync_playwright() as playwright:
    print("launching browser", flush=True)
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 960}, device_scale_factor=1)
    page.set_default_timeout(5000)
    console_errors = []
    page_errors = []
    page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: page_errors.append(str(error)))

    page.goto(f"{BASE_URL}/tools/asset-workbench", wait_until="domcontentloaded", timeout=10000)
    page.evaluate("localStorage.clear()")
    page.reload(wait_until="domcontentloaded", timeout=10000)
    print("opening workbench", flush=True)
    print("document loaded", flush=True)
    page.wait_for_selector(".asset-workbench", state="attached", timeout=10000)
    page.wait_for_timeout(2500)
    try:
        page.wait_for_load_state("networkidle", timeout=10000)
    except Exception:
        # The workbench intentionally keeps model/resource probes alive while it initializes.
        # Continue after a bounded settle period so the audit cannot hang on a large asset.
        page.wait_for_timeout(3000)
    page.screenshot(path=str(SCREENSHOT), full_page=True)

    print(f"title: {page.title()}")
    print(f"heading: {page.locator('.asset-workbench-title-copy > span').first.text_content()}")
    buttons = [text.strip() for text in page.locator('button').all_text_contents() if text.strip()]
    print(f"buttons ({len(buttons)}): {buttons[:24]}")
    print(f"links: {[text.strip() for text in page.locator('a').all_text_contents() if text.strip()]}")
    print(f"file inputs: {page.locator('input[type=file]').count()}")
    print(f"details: {page.locator('details').count()} total / {page.locator('details[open]').count()} open")
    for selector in (".scene-viewer-dock", ".scene-viewer-models", ".scene-viewer-node-panel", ".scene-viewer-performance", ".scene-viewer-machine-panel"):
        print(f"{selector}: {page.locator(selector).count()}")

    panel = page.locator(".asset-workbench-panel")
    panel.get_by_role("button", name="收起工作台控制面板").click()
    assert panel.evaluate("(node) => node.classList.contains('is-collapsed')")
    panel.get_by_role("button", name="展开工作台控制面板").click()
    assert not panel.evaluate("(node) => node.classList.contains('is-collapsed')")
    print("panel focus mode: ok")

    page.get_by_role("button", name="播放整车").click()
    page.wait_for_timeout(350)
    assert page.get_by_role("button", name="暂停整车").is_visible()
    page.get_by_role("button", name="暂停整车").click()
    assert page.get_by_role("button", name="播放整车").is_visible()
    print("vehicle motion controls: ok")

    hierarchy = page.locator(".asset-model-hierarchy")
    collapsed_rows = hierarchy.locator(".asset-node-tree-row").count()
    hierarchy.locator(".asset-node-tree-toolbar button").filter(has_text="展开").click()
    expanded_rows = hierarchy.locator(".asset-node-tree-row").count()
    assert expanded_rows >= collapsed_rows
    assert expanded_rows < 80
    hierarchy.locator(".asset-node-tree-toolbar button").filter(has_text="收起").click()
    assert hierarchy.locator(".asset-node-tree-row").count() <= expanded_rows

    page.get_by_role("button", name="动作检查").click()
    assert page.locator("#asset-tool-motion").evaluate("(node) => node.open")
    assert not page.locator("#asset-tool-workflow").evaluate("(node) => node.open")
    page.get_by_role("button", name="工作流").click()
    assert page.locator("#asset-tool-workflow").evaluate("(node) => node.open")
    assert not page.locator("#asset-tool-motion").evaluate("(node) => node.open")

    sample_model = Path(__file__).resolve().parents[1] / "public" / "model" / "天坛.glb"
    batch_input = page.locator('input[type="file"][accept=".glb,.gltf"][multiple]')
    batch_input.set_input_files([str(sample_model)] * 4)
    page.wait_for_timeout(120)
    progress = page.locator(".asset-load-progress")
    if progress.is_visible():
        try:
            progress.get_by_role("button", name="取消").click()
        except Exception:
            # 小文件可能在点击前已完成；这同样验证了加载状态能正常收束。
            page.wait_for_timeout(500)
        assert not progress.is_visible()
        print("cancel loading: ok")

    mobile = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
    mobile.goto(f"{BASE_URL}/tools/asset-workbench", wait_until="domcontentloaded", timeout=10000)
    mobile.wait_for_selector(".asset-workbench", state="attached", timeout=10000)
    mobile.wait_for_timeout(1500)
    mobile_panel = mobile.locator(".asset-workbench-panel").bounding_box()
    assert mobile_panel and mobile_panel["width"] < 390 and mobile_panel["x"] >= 0
    print(f"mobile panel: x={mobile_panel['x']:.0f}, width={mobile_panel['width']:.0f}, height={mobile_panel['height']:.0f}")
    mobile.close()
    print(f"screenshot: {SCREENSHOT}")
    print(f"console errors: {console_errors}")
    print(f"page errors: {page_errors}")

    browser.close()
