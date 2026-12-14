from playwright.sync_api import sync_playwright
from urllib.parse import unquote


BASE_URL = "http://127.0.0.1:4178"


def collect_runtime_errors(page):
    errors = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    return errors


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 960})

    def route_models(route):
        if unquote(route.request.url).endswith("/model/汽车.glb"):
            route.continue_()
            return
        route.fulfill(status=404, content_type="text/plain", body="audit route block")

    page.route("**/model/**", route_models)
    errors = collect_runtime_errors(page)

    page.goto(f"{BASE_URL}/viewer/harvester")
    page.wait_for_load_state("networkidle")
    assert page.get_by_role("button", name="打开示例展台").is_visible()

    page.get_by_role("button", name="打开示例展台").click()
    page.wait_for_selector(".harvester-showcase-page")
    drawer = page.locator(".harvester-showroom-side")
    toggle = page.locator(".harvester-showroom-drawer-toggle")
    assert toggle.is_visible()
    assert not drawer.evaluate("(node) => node.classList.contains('is-open')")
    toggle.click()
    assert drawer.evaluate("(node) => node.classList.contains('is-open')")
    assert page.get_by_text("展厅皮肤").is_visible()
    toggle.click()
    assert not drawer.evaluate("(node) => node.classList.contains('is-open')")

    page.goto(f"{BASE_URL}/")
    page.wait_for_load_state("networkidle")
    assert page.locator("h1.home-brand-title").is_visible()

    unexpected_errors = [error for error in errors if "Failed to load resource" not in error]
    if unexpected_errors:
        raise AssertionError("runtime errors: " + " | ".join(unexpected_errors))

    browser.close()
    print("showroom_audit_smoke: ok")
