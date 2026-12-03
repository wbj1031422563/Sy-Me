import re

from playwright.sync_api import sync_playwright


BASE_URL = "http://127.0.0.1:4177"
STORAGE_KEY = "sy-me.showcase-library.v1"
ENTRY = {
    "id": "roundtrip-test",
    "title": "回接测试方案",
    "kind": "showcase",
    "status": "本地方案",
    "detail": "工作台导出 · 回接测试",
    "to": "/viewer/roundtrip-test",
    "scene": {
        "id": "roundtrip-test",
        "title": "回接测试方案",
        "kind": "showcase",
        "models": [{
            "id": "local-test-model",
            "label": "刷新后待重新选择",
            "url": "blob:expired-local-model",
            "assetSource": "local",
            "visible": True,
        }],
        "shots": [{
            "id": "hero",
            "label": "主视觉",
            "position": [8, 4, 8],
            "target": [0, 1, 0],
        }],
        "camera": {"defaultShot": "hero"},
    },
}


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 960})
    errors = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))

    page.goto(f"{BASE_URL}/studio/scenes")
    page.evaluate(
        "([key, value]) => localStorage.setItem(key, JSON.stringify([value]))",
        [STORAGE_KEY, ENTRY],
    )
    page.reload()
    page.wait_for_load_state("networkidle")
    assert page.get_by_role("heading", name="回接测试方案").is_visible()
    assert page.get_by_role("link", name="继续编辑").is_visible()

    page.goto(f"{BASE_URL}/viewer/roundtrip-test")
    page.wait_for_load_state("networkidle")
    assert page.get_by_role("heading", name="本地模型需要重新选择").is_visible()

    page.goto(f"{BASE_URL}/studio/scenes")
    page.wait_for_load_state("networkidle")

    page.get_by_role("link", name="继续编辑").click()
    page.wait_for_url("**/tools/asset-workbench?showcaseId=roundtrip-test")
    page.wait_for_selector(".asset-workbench-panel")
    assert page.get_by_text(re.compile("已载入本地展厅方案“回接测试方案”")).is_visible()
    assert page.get_by_text("需要重新选择文件").is_visible()

    if errors:
        raise AssertionError("console errors: " + " | ".join(errors))

    browser.close()
    print("showcase_roundtrip_smoke: ok")

