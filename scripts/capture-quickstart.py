#!/usr/bin/env python3
"""Regenerate the product tour and share card (maintainer-only).

Requires Node.js 22.18+, Python 3, Playwright for Python with Chromium/Chrome,
and Pillow. No recording tools or extra dependencies are needed to use the app.
From the checkout: python3 scripts/capture-quickstart.py
Set CHROMIUM_EXECUTABLE to use an installed Chrome/Chromium instead of the
Playwright browser. Port 8318 must be free. No existing service, browser profile, provider configuration or key is used.
"""
from __future__ import annotations

import io
import json
import os
import secrets
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path
from queue import Empty, Queue

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "docs" / "images"
STAGE_W, VIEW_H, BANNER_H = 1080, 592, 72
MESSAGE = "Hello from my writing app!"
DURATIONS = [2300, 2550, 2500, 2200, 1800, 3650]
GATEWAY = """
import { createGateway } from './src/http/server.ts';
import { AgentRegistry, createDemoAdapters, createDiscoveryAdapters } from './src/core/index.ts';
const app = createGateway({
  key: process.env.CAPTURE_KEY, port: 8318,
  registry: new AgentRegistry([...createDemoAdapters(), ...createDiscoveryAdapters({path: null})])
});
process.on('SIGTERM', async () => { await app.close(); process.exit(0); });
console.log(JSON.stringify({port: await app.start()}));
"""


def font(size, bold=False):
    names = (("Arial Bold.ttf" if bold else "Arial.ttf"),
             ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"))
    for name in names:
        for path in (name, "/System/Library/Fonts/Supplemental/" + name,
                     "/usr/share/fonts/truetype/dejavu/" + name):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default(size=size)


def compose(raw, index, caption):
    frame = Image.new("RGB", (STAGE_W, VIEW_H + BANNER_H), "#15372e")
    surface = Image.open(io.BytesIO(raw)).convert("RGB")
    frame.paste(surface.resize((STAGE_W, VIEW_H), Image.Resampling.LANCZOS), (0, BANNER_H))
    d = ImageDraw.Draw(frame)
    d.rounded_rectangle((18, 16, 56, 53), radius=8, fill="#c4f39f")
    d.text((26, 23), f"{index:02d}", font=font(17, True), fill="#133626")
    d.text((70, 9), "LOCALAGENTKIT   /   PRODUCT TOUR", font=font(12, True), fill="#b2d4c1")
    d.text((69, 28), caption, font=font(24, True), fill="#f0faf4")
    d.rounded_rectangle((898, 21, 1059, 49), radius=14, fill="#2c5241")
    d.text((914, 27), "SIMULATED DEMO", font=font(14, True), fill="#d7f4c4")
    d.rectangle((0, BANNER_H - 3, STAGE_W * index // len(DURATIONS), BANNER_H - 1), fill="#b7ed95")
    return frame


def main():
    node = shutil.which("node")
    if not node:
        raise SystemExit("Node.js 22.18+ is required.")
    key = secrets.token_urlsafe(36)
    # The service receives no real PATH, home, config, login, or vendor variables.
    env = {"CAPTURE_KEY": key, "PATH": "", "NODE_NO_WARNINGS": "1"}
    if os.name == "nt" and "SystemRoot" in os.environ:
        env["SystemRoot"] = os.environ["SystemRoot"]
    with tempfile.TemporaryDirectory(prefix="lak-tour-") as sandbox, subprocess.Popen(
        [node, "--input-type=module", "-e", GATEWAY], cwd=ROOT,
        env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True
    ) as gateway:
        try:
            ready = Queue()
            threading.Thread(target=lambda: ready.put(gateway.stdout.readline()), daemon=True).start()
            try:
                port = json.loads(ready.get(timeout=15))["port"]
            except (Empty, ValueError, KeyError) as error:
                raise RuntimeError("Disposable simulated gateway did not start.") from error
            origin = f"http://127.0.0.1:{int(port)}"
            allowed = {origin + p for p in ["/", "/styles.css", "/app.js", "/api/status", "/v1/chat/completions"]}
            frames = []
            denied = []
            with sync_playwright() as p:
                options = {}
                if os.getenv("CHROMIUM_EXECUTABLE"):
                    options["executable_path"] = os.environ["CHROMIUM_EXECUTABLE"]
                elif not Path(p.chromium.executable_path).exists():
                    options["channel"] = "chrome"
                with p.chromium.launch(headless=True, **options) as browser:
                    context = browser.new_context(viewport={"width": STAGE_W, "height": VIEW_H},
                                                  reduced_motion="reduce", locale="en-US",
                                                  service_workers="block", accept_downloads=False)
                    def allow(route):
                        if route.request.url in allowed:
                            route.continue_()
                        else:
                            denied.append(route.request.resource_type)
                            route.abort()
                    context.route("**/*", allow)
                    page = context.new_page()
                    page.goto(origin, wait_until="networkidle")
                    page.locator("#en").click()
                    expect(page.locator("html")).to_have_attribute("lang", "en")
                    def snap(title):
                        # Never take a frame while any credential or app-key value is on screen.
                        assert page.locator("#key").input_value() == ""
                        assert not page.locator("#client-secret").inner_text()
                        assert key not in page.locator("body").inner_text()
                        raw = page.screenshot(animations="disabled", caret="hide")
                        frames.append(compose(raw, len(frames) + 1, title))
                    def align(sel, margin=18):
                        page.locator(sel).evaluate("(el, gap) => window.scrollTo({top: scrollY + el.getBoundingClientRect().top - gap, behavior:'instant'})", margin)
                    snap("Open the local dashboard")
                    page.locator("#key").fill(key)
                    page.locator("#load").click()
                    expect(page.locator("#state-label")).to_have_text("Connected")
                    expect(page.locator("#current-model")).to_have_text("demo:echo")
                    align(".connection")
                    snap("Connect to the temporary demo gateway")
                    page.locator(".candidate-jump").click()
                    page.locator("#test-model").select_option("demo:echo")
                    align(".columns")
                    snap("Pick the simulated echo model")
                    page.set_viewport_size({"width": 780, "height": 428})
                    page.locator("#prompt").fill("Hello")
                    align("#prompt", 112)
                    snap("Write a test message")
                    page.locator("#prompt").fill(MESSAGE)
                    align("#prompt", 112)
                    snap("Send it to demo:echo")
                    # Verify the *actual* HTTP request and UI reply before recording success.
                    with page.expect_response(lambda r: r.url == origin + "/v1/chat/completions") as pending:
                        page.locator("#send").click()
                    response = pending.value
                    assert response.ok and response.request.method == "POST"
                    expected = "[Demo: demo] Echo: " + MESSAGE
                    assert response.json()["choices"][0]["message"]["content"] == expected
                    expect(page.locator("#result-text")).to_have_text(expected)
                    align("#result-text", 275)
                    snap("Read the simulated reply")
                    if denied:
                        raise RuntimeError("Unexpected resource request during capture")
                    context.close()
                    # Rasterize the repository-owned social vector in an isolated page.
                    page = browser.new_page(viewport={"width": 1280, "height": 640})
                    page.route("**/*", lambda r: r.abort())
                    svg = (IMAGES / "social-preview.svg").read_text(encoding="utf-8")
                    page.set_content('<style>html,body{margin:0}svg{display:block}</style>' + svg)
                    assert page.locator("svg").bounding_box() == {"x":0,"y":0,"width":1280,"height":640}
                    social_tmp = Path(sandbox) / "cover.png"
                    page.screenshot(path=social_tmp)
            gif_tmp = Path(sandbox) / "quickstart.gif"
            frames[0].save(gif_tmp, save_all=True, append_images=frames[1:], duration=DURATIONS,
                           loop=0, optimize=True, disposal=1)
            with Image.open(gif_tmp) as result:
                assert result.n_frames == len(frames) and result.size == (STAGE_W, VIEW_H+BANNER_H)
                duration = 0
                for i in range(result.n_frames):
                    result.seek(i)
                    duration += result.info["duration"]
                assert duration == 15000
            shutil.copyfile(gif_tmp, IMAGES / "quickstart.gif")
            shutil.copyfile(social_tmp, IMAGES / "social-preview.png")
            print("15-second simulated gateway tour verified: 6 real dashboard states, one HTTP echo reply.")
        finally:
            if gateway.poll() is None:
                gateway.terminate()
                try:
                    gateway.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    gateway.kill()


if __name__ == "__main__":
    main()
