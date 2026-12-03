import os
import re
import struct

from playwright.sync_api import expect, sync_playwright


base_url = os.environ.get("SY_ME_TEST_BASE_URL", "http://127.0.0.1:4175/")


def make_minimal_glb():
    json_bytes = b'{"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[]}],"nodes":[],"meshes":[],"materials":[]}'
    json_bytes += b" " * ((4 - len(json_bytes) % 4) % 4)
    chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    return struct.pack("<III", 0x46546C67, 2, 12 + len(chunk)) + chunk

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1440, "height": 960})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    try:
        page.goto(f"{base_url.rstrip('/')}/viewer/warehouse")
        page.wait_for_load_state("networkidle")
        page.wait_for_selector('[data-viewer-mode="showcase"]', timeout=30000)
        expect(page.locator(".warehouse-viewer-page")).to_have_count(1)
        expect(page.locator(".warehouse-viewer-panel")).to_be_visible()
        expect(page.get_by_role("heading", name="农机仓库 · 设备库展示", exact=True)).to_be_visible()
        expect(page.get_by_text("仓库总览", exact=True)).to_be_visible()
        page.locator('input[accept=".glb,.gltf"]:not([multiple])').set_input_files({
            "name": "warehouse-structure.glb",
            "mimeType": "model/gltf-binary",
            "buffer": make_minimal_glb(),
        })
        expect(page.get_by_text("真实仓库结构已接入", exact=False)).to_be_visible(timeout=30000)
        page.get_by_role("button", name="整机展示区", exact=True).click()
        page.locator('input[accept=".glb,.gltf"][multiple]').set_input_files([
            {
                "name": "warehouse-harvester.glb",
                "mimeType": "model/gltf-binary",
                "buffer": make_minimal_glb(),
            },
            {
                "name": "warehouse-tractor.glb",
                "mimeType": "model/gltf-binary",
                "buffer": make_minimal_glb(),
            },
        ])
        expect(page.get_by_text("已配置 2 个设备", exact=True)).to_be_visible(timeout=30000)
        expect(page.locator(".scene-viewer-shot-rail").get_by_role("button", name="入库区", exact=True)).to_be_visible()
        service_shot = page.locator(".scene-viewer-shot-rail").get_by_role("button", name="维修区", exact=True)
        expect(service_shot).to_be_visible()
        service_shot.click()
        expect(service_shot).to_have_class(re.compile(r"\bis-active\b"))
        tour = page.locator(".scene-viewer-shot-rail").get_by_role("button", name="▶ 巡演", exact=True)
        expect(tour).to_be_visible()
        tour.click()
        expect(page.locator(".scene-viewer-shot-rail").get_by_role("button", name="⏸ 巡演", exact=True)).to_be_visible()
        page.locator(".scene-viewer-shot-rail").get_by_role("button", name="⏸ 巡演", exact=True).click()
        page.get_by_role("button", name="恢复程序化结构", exact=True).evaluate("element => element.click()")
        expect(page.get_by_text("程序化空间预览", exact=False)).to_be_visible()
        screenshot = os.environ.get("SY_ME_WAREHOUSE_SCREENSHOT")
        if screenshot:
            page.screenshot(path=screenshot, animations="disabled")
        page.set_viewport_size({"width": 390, "height": 844})
        expect(page.locator(".warehouse-viewer-panel")).to_be_visible()
        expect(page.get_by_role("heading", name="农机仓库 · 设备库", exact=True)).to_be_visible()
        assert not errors, errors
        print("warehouse_page_smoke: ok")
    finally:
        browser.close()
