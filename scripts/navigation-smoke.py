import re

from playwright.sync_api import sync_playwright


BASE_URL = "http://127.0.0.1:4176"


def expect_path(page, path):
    page.wait_for_url(f"**{path}")
    assert page.url.endswith(path), page.url


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 960})
    console_errors = []
    page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: console_errors.append(str(error)))

    page.goto(f"{BASE_URL}/")
    page.wait_for_load_state("networkidle")
    assert page.locator("h1.home-brand-title").is_visible()
    assert page.get_by_role("link", name="统一工作区").first.is_visible()
    assert page.get_by_text("不知道从哪里开始？按这条路径进入").is_visible()

    page.get_by_role("link", name="统一工作区").first.click()
    expect_path(page, "/studio")
    page.wait_for_load_state("networkidle")
    page.wait_for_selector(".studio-shell")
    page.wait_for_selector(".studio-topbar h1")
    assert page.get_by_role("heading", name="工作区总览").is_visible()
    assert page.get_by_text("从入口到交付").is_visible()

    page.get_by_role("button", name="打开资产工作台").click()
    expect_path(page, "/tools/asset-workbench")
    page.wait_for_selector(".asset-workbench-panel")
    assert page.get_by_text("资产工作台").first.is_visible()
    assert page.get_by_role("link", name="统一工作区").last.is_visible()

    page.get_by_role("link", name="统一工作区").last.click()
    expect_path(page, "/studio")

    page.goto(f"{BASE_URL}/workspace")
    expect_path(page, "/studio")
    page.goto(f"{BASE_URL}/workbench")
    expect_path(page, "/tools/asset-workbench")
    page.wait_for_selector(".asset-workbench-panel")

    page.goto(f"{BASE_URL}/")
    page.wait_for_selector(".home-resume-action")
    assert page.get_by_role("button", name=re.compile("继续上次工作")).is_visible()

    page.goto(f"{BASE_URL}/not-a-real-page")
    page.wait_for_load_state("networkidle")
    assert page.get_by_role("heading", name="这个入口还没有接入").is_visible()
    assert page.get_by_role("link", name="进入统一工作区 →").is_visible()

    if console_errors:
        raise AssertionError("console errors: " + " | ".join(console_errors))

    browser.close()
    print("navigation_smoke: ok")
