import json
import os
import re
import struct

from playwright.sync_api import expect, sync_playwright


def make_triangle_glb():
    positions = struct.pack("<9f", -1, 0, 0, 1, 0, 0, 0, 2, 0)
    document = {
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}], "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "buffers": [{"byteLength": len(positions)}],
        "bufferViews": [{"buffer": 0, "byteLength": len(positions)}],
        "accessors": [{
            "bufferView": 0, "componentType": 5126, "count": 3,
            "type": "VEC3", "min": [-1, 0, 0], "max": [1, 2, 0],
        }],
    }
    metadata = json.dumps(document).encode()
    metadata += b" " * (-len(metadata) % 4)
    chunks = (struct.pack("<I4s", len(metadata), b"JSON") + metadata
              + struct.pack("<I4s", len(positions), b"BIN\0") + positions)
    return struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks


def serve_assembly_fixture(route):
    # 用最小 GLB 覆盖请求与状态切换，避免软件 WebGL 的模型复杂度影响测试。
    if route.request.method == "HEAD":
        route.fulfill(status=200, content_type="model/gltf-binary")
    else:
        route.fulfill(body=make_triangle_glb(), content_type="model/gltf-binary")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    requests = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(request.url) if request.method == "GET" else None)
    base_url = os.environ.get("SY_ME_TEST_BASE_URL", "http://127.0.0.1:5173/")
    if os.environ.get("SY_ME_GUIDE_FIXTURE") == "1":
        page.route(re.compile(r"/model/harvester-(parts|web(?:-l2)?)/"), serve_assembly_fixture)

    page.goto(f"{base_url.rstrip('/')}/viewer/harvester")
    page.wait_for_selector(".harvester-showroom-chrome, button.harvester-showcase-secondary", timeout=30000)
    if page.locator("button.harvester-showcase-secondary").count():
        page.get_by_role("button", name="打开示例展台", exact=True).click(force=True)
    try:
        page.wait_for_selector(".harvester-showroom-chrome", timeout=90000)
        page.wait_for_selector(".harvester-showroom-load-status", timeout=90000)
    except Exception:
        print(f"url: {page.url}")
        print(f"console_errors: {errors}")
        print(page.locator("body").inner_text().encode("ascii", "backslashreplace").decode()[:2000])
        raise
    guide = page.get_by_role("complementary", name="展品导览", exact=True)
    expect(guide.get_by_role("button", name="主视觉", exact=True)).to_be_enabled(timeout=45000)
    assembly = page.get_by_role("button", name="精简整机", exact=True, include_hidden=True)
    screenshot = os.environ.get("SY_ME_ASSEMBLY_GUIDE_SCREENSHOT")
    if assembly.count():
        part_requests = [url for url in requests if re.search(r"/model/harvester-(parts|web)/", url)]
        assert len(part_requests) >= 2
        assert {url.rsplit("/", 1)[-1][:3] for url in part_requests[:2]} == {"018", "021"}, part_requests[:2]
        assert not any("/model/harvester-web-l2/" in url for url in requests)
        if screenshot and os.environ.get("SY_ME_CAPTURE_STARTUP") == "1":
            page.wait_for_function(
                """() => {
                    const status = document.querySelector('.harvester-showroom-load-status');
                    const loaded = Number(status?.textContent.match(/(\\d+)\\//)?.[1] || 0);
                    return loaded >= 4;
                }""",
                timeout=60000,
            )
            page.screenshot(path=screenshot, animations="disabled", timeout=30000)
            assert not errors, errors
            assert not any("/model/harvester-web-l2/" in url for url in requests)
            print("showcase_startup: ok", page.locator(".harvester-showroom-load-status").inner_text().encode("ascii", "backslashreplace").decode())
            browser.close()
            raise SystemExit(0)
        details = guide.get_by_role("group", name="部件讲解", exact=True)
        cab = details.get_by_role("button", name="驾驶室", exact=True)
        expect(cab).to_be_enabled(timeout=60000)
        cab.click()
        expect(cab).to_have_attribute("aria-pressed", "true")
        expect(guide.locator(".harvester-guide-current")).to_contain_text("人机工程操控台")
        page.locator(".harvester-showroom-rail-toggle").click()
        page.locator('.viewer-hotspot-dot[aria-label="驾驶室"]').evaluate("(button) => button.click()")
        expect(guide).to_be_visible()
        expect(cab).to_have_attribute("aria-pressed", "true")
        expect(page.get_by_text(re.compile(r"^Loading \d"))).to_have_count(0)
        if screenshot:
            guide.get_by_role("button", name="主视觉", exact=True).click(no_wait_after=True)
            page.screenshot(path=screenshot, animations="disabled", timeout=30000)
        if os.environ.get("SY_ME_GUIDE_FIXTURE") == "1":
            page.locator(".harvester-showroom-drawer-toggle").click()
            page.get_by_text("性能档", exact=True).click()
            light = page.get_by_role("button", name="轻量网格", exact=True)
            standard = page.get_by_role("button", name="标准网格", exact=True)
            expect(standard).to_have_attribute("aria-pressed", "true")
            light.click()
            expect(light).to_have_attribute("aria-pressed", "true")
            expect(page.locator(".harvester-showroom-load-status")).to_have_text("已加载 23/23", timeout=45000)
            expect(cab).to_have_attribute("aria-pressed", "true")
            assert any("/model/harvester-web-l2/" in url for url in requests)
            standard.click()
            expect(standard).to_have_attribute("aria-pressed", "true")
            expect(page.locator(".harvester-showroom-load-status")).to_have_text("已加载 23/23", timeout=45000)
            expect(cab).to_have_attribute("aria-pressed", "true")
            page.locator(".harvester-showroom-drawer-toggle").click()
        page.locator(".harvester-showroom-drawer-toggle").click(no_wait_after=True)
        assembly.click(no_wait_after=True)
        expect(details.get_by_role("button", name=re.compile("^割台"))).to_have_count(0)
        performance_section = page.locator("details").filter(has_text="性能档")
        if performance_section.get_attribute("open") is None:
            performance_section.locator("summary").click()
        page.get_by_role("button", name="外观优先", exact=True).click()
        expect(details.get_by_role("button", name=re.compile("^行走轮.*已隐藏"))).to_be_disabled()
    assert not errors, errors
    print("showcase_guide_smoke: ok")
    browser.close()
