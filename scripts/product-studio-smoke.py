import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def skip_workspace_probe(route):
    if route.request.method == "HEAD":
        route.fulfill(status=200, content_type="text/html")
    else:
        route.continue_()


base_url = os.environ.get("SY_ME_TEST_BASE_URL", "http://127.0.0.1:5173/")
model_path = Path(__file__).resolve().parents[1] / "public" / "model" / "汽车.glb"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1440, "height": 960})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.route("**/model/**", skip_workspace_probe)
    try:
        page.goto(f"{base_url.rstrip('/')}/viewer/harvester")
        page.wait_for_load_state("networkidle")
        page.locator('input[accept=".glb,.gltf"]').set_input_files(model_path)
        load_status = page.locator(".harvester-showroom-load-status")
        expect(load_status).to_have_text("已加载 1/1", timeout=45000)
        drawer = page.locator(".harvester-showroom-drawer-toggle")
        expect(drawer).to_have_attribute("aria-expanded", "false")
        drawer.click()
        studio = page.get_by_role("button", name="产品影棚", exact=True)
        amber = page.get_by_role("button", name="麦田金馆", exact=True)
        expect(studio).to_have_attribute("aria-pressed", "true")
        expect(page.get_by_text("汽车.glb", exact=True)).to_be_visible()
        expect(page.get_by_role("group", name="部件讲解")).to_have_count(0)

        amber.click()
        expect(amber).to_have_attribute("aria-pressed", "true")
        expect(page.get_by_text("汽车.glb", exact=True)).to_be_visible()
        expect(load_status).to_have_text("已加载 1/1")
        studio.click()
        expect(studio).to_have_attribute("aria-pressed", "true")
        expect(page.get_by_text("汽车.glb", exact=True)).to_be_visible()
        expect(load_status).to_have_text("已加载 1/1")
        expect(page.get_by_label("地台", exact=True)).to_have_count(0)

        tour = page.get_by_role("button", name="开始巡演", exact=True)
        views = page.get_by_role("group", name="模型视角")
        expect(views.get_by_role("button", name="主视觉", exact=True)).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="下一个视角", exact=True).click()
        expect(views.get_by_role("button", name="正前", exact=True)).to_have_attribute("aria-pressed", "true")
        tour.click()
        expect(page.get_by_role("button", name="暂停巡演", exact=True)).to_be_visible()
        page.mouse.move(540, 400)
        page.mouse.down()
        page.mouse.move(605, 425, steps=4)
        page.mouse.up()
        expect(tour).to_be_visible()
        page.get_by_role("button", name="适配模型", exact=True).click()
        expect(tour).to_be_visible()

        drawer.click()
        screenshot = os.environ.get("SY_ME_STUDIO_SCREENSHOT")
        if screenshot:
            page.screenshot(path=screenshot, animations="disabled", timeout=30000)
        page.set_viewport_size({"width": 390, "height": 844})
        drawer.click()
        expect(page.locator(".harvester-showroom-rail-toggle")).to_have_attribute("aria-expanded", "false")
        page.locator(".harvester-showroom-rail-toggle").click()
        expect(drawer).to_have_attribute("aria-expanded", "false")
        expect(views).to_be_visible()
        assert not errors, errors
        print("product_studio_smoke: ok")
    finally:
        browser.close()
