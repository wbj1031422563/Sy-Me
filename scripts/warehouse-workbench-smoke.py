import os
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
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    try:
        page.goto(f"{base_url.rstrip('/')}/tools/asset-workbench")
        page.wait_for_load_state("networkidle")
        page.wait_for_selector(".asset-workbench-panel", timeout=30000)
        page.get_by_role("button", name="载入仓库模板", exact=True).click()
        expect(page.get_by_role("heading", name="仓库资产配置", exact=True)).to_be_visible()
        expect(page.locator(".asset-model-slot-select").get_by_text("仓库结构（待加载）", exact=True)).to_be_visible()

        model_input = page.locator('input[type="file"][accept=".glb,.gltf,.fbx,.obj,.stl,.ply,.dae"]')
        model_input.set_input_files({
            "name": "workbench-warehouse-structure.glb",
            "mimeType": "model/gltf-binary",
            "buffer": make_minimal_glb(),
        })
        expect(page.locator(".asset-model-slot-select").get_by_text("workbench-warehouse-structure", exact=True)).to_be_visible(timeout=30000)
        expect(page.locator(".asset-warehouse-summary").get_by_text("真实结构模型", exact=False)).to_be_visible(timeout=30000)
        expect(page.get_by_role("button", name="显示结构", exact=True)).to_be_visible(timeout=30000)

        page.get_by_role("combobox", name="仓库资产角色", exact=True).select_option("machine")
        page.get_by_role("combobox", name="仓库所属分区", exact=True).select_option("service")
        expect(page.get_by_text("已更新仓库资产", exact=False)).to_be_visible()
        page.get_by_role("button", name="重新载入仓库模板", exact=True).click()
        expect(page.locator(".asset-model-slot-select").get_by_text("仓库结构（待加载）", exact=True)).to_be_visible()
        assert not errors, errors
        print("warehouse_workbench_smoke: ok")
    finally:
        browser.close()
