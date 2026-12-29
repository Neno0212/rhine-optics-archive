// Run only against the isolated UI test build on a fresh, disposable Windows runner.
// The WebView2 debugging endpoint is enabled for these child processes only.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { DEMO_RECORDS } from "../src/demo-artworks.ts";

const { APPDATA, GITHUB_ACTIONS, RHINE_TEST_EXE, RHINE_TEST_RUNNER } =
  process.env;
assert.equal(process.platform, "win32");
assert.equal(GITHUB_ACTIONS, "true");
assert.equal(RHINE_TEST_RUNNER, "github-hosted");
assert.ok(RHINE_TEST_EXE && existsSync(RHINE_TEST_EXE));
const vault = join(APPDATA, "com.rhineoptics.ci");
assert.ok(!existsSync(vault), "Expected a fresh application profile");
mkdirSync(vault);
mkdirSync("windows-ui", { recursive: true });

// Treat the bundled illustrations as user records in a legacy album fixture.
const samples = DEMO_RECORDS.map((r, i) => ({
  ...r,
  isDemo: false,
  date: new Date(Date.now() - i * 86400000).toISOString().slice(0, 10),
  department: "本机 · 测试档案",
  tags: r.tags.filter((t) => t !== "示例"),
}));
const legacy = JSON.stringify(samples);
writeFileSync(join(vault, "album.json"), legacy, { flag: "wx" });
const image = resolve("src-tauri/icons/128x128.png");
const importedId = "X-" + String(samples.length + 1).padStart(3, "0");

async function capture(page, name) {
  await page.waitForFunction(
    () => !document.querySelector(".modal-backdrop[data-transition=opening]"),
  );
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({
    path: "windows-ui/" + name + ".png",
    timeout: 20000,
  });
}

async function withApp(port, test) {
  const profile = join(process.env.RUNNER_TEMP, "Rhine-WebView2");
  const child = spawn(RHINE_TEST_EXE, [], {
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: profile,
    },
  });
  let browser, page;
  try {
    const hosts = ["127.0.0.1", "[::1]"];
    let endpoint;
    for (let i = 0; i < 60 && !endpoint; i++) {
      assert.equal(child.exitCode, null, "Desktop app exited during startup");
      for (const host of hosts) {
        const url = "http://" + host + ":" + port;
        if (
          await fetch(url + "/json/version").then(
            (r) => r.ok,
            () => false,
          )
        ) {
          endpoint = url;
          break;
        }
      }
      if (!endpoint) await delay(500);
    }
    console.log(
      "WebView2 profile created:",
      existsSync(profile),
      "database:",
      existsSync(join(vault, "archive.sqlite")),
    );
    assert.ok(endpoint, "WebView2 test endpoint unavailable");
    browser = await chromium.connectOverCDP(endpoint, { timeout: 15000 });
    const context = browser.contexts()[0];
    page = context.pages()[0] ?? (await context.waitForEvent("page"));
    page.on("pageerror", (e) => console.error("WebView2:", e.message));
    page.setDefaultTimeout(30000);
    await page.waitForFunction(
      () =>
        (document.querySelector("#stage:not([inert])") &&
          window.rhine?.stats().ready) ||
        document.querySelector(".error-state"),
      null,
      { timeout: 90000 },
    );
    assert.equal(
      await page.locator(".error-state").count(),
      0,
      await page
        .locator("body")
        .innerText()
        .then((s) => s.slice(-350)),
    );
    await page.waitForFunction(
      () =>
        window.rhine.stats().renderedFrames >= 3 &&
        !document.querySelector("#loading"),
    );
    const stats = await page.evaluate(() => {
      const { loaded, triangles, selected, mode } = window.rhine.stats();
      const gl = document
        .querySelector("#three-scene canvas")
        .getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return {
        loaded,
        triangles,
        selected,
        mode,
        webgl: !!gl,
        renderer: info
          ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
          : "unknown",
      };
    });
    console.log("Windows WebView2", stats);
    assert.ok(stats.webgl && stats.loaded && stats.triangles > 0);
    await test(page);
  } catch (error) {
    spawnSync(
      "pwsh",
      [
        "-NoProfile",
        "-File",
        "scripts/windows-window.ps1",
        String(child.pid),
        resolve("windows-ui/window-" + port + ".png"),
      ],
      { stdio: "inherit", timeout: 20000 },
    );
    if (page)
      await page
        .screenshot({
          path: "windows-ui/error-" + port + ".png",
          timeout: 10000,
        })
        .catch(() => {});
    throw error;
  } finally {
    await browser?.close().catch(() => {});
    if (child.exitCode === null) {
      child.kill();
      await new Promise((resolve) => child.once("exit", resolve));
    }
  }
}
const action = (page, name) =>
  page
    .locator('[data-action="' + name + '"]')
    .first()
    .click();
const close = async (page) => {
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
};
await withApp(9223, async (page) => {
  assert.equal(readFileSync(join(vault, "album.json"), "utf8"), legacy);
  assert.ok(existsSync(join(vault, "archive.sqlite")));
  await page.locator(".read-file").waitFor();
  await page.waitForFunction(() => window.rhine.stats().renderedFrames >= 8);
  await capture(page, "01-archive");
  await action(page, "observatory");
  const count = await page.locator(".obs-stats strong").first().innerText();
  assert.equal(Number(count), samples.length);
  await capture(page, "02-observatory");
  await page.locator('.obs-tones [data-obs-tone="blue"]').click();
  const blue = samples.filter((r) => r.colorTone === "blue").map((r) => r.id);
  await page.locator(".gallery-card").first().waitFor();
  assert.deepEqual(
    await page
      .locator(".gallery-card")
      .evaluateAll((cards) => cards.map((c) => c.dataset.recordId)),
    blue,
  );
  console.log("Blue filter matched", blue);
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".gallery-card img")].every(
      (i) => i.naturalWidth > 0,
    ),
  );
  await capture(page, "03-gallery");
  await close(page);
  await page.locator("#album-file-input").setInputFiles(image);
  await page.waitForFunction(
    (id) =>
      window.rhine.stats().selected === id &&
      window.rhine.stats().mode === "detail",
    importedId,
  );
  await page.locator("#detail-content .solid-button").click();
  await page.waitForFunction(
    (id) => window.rhine.stats().saved.includes(id),
    importedId,
  );
  await page.waitForFunction(
    () => window.rhine.stats().decryption.clarity > 0.95,
  );
  await capture(page, "04-import");
  console.log("Imported and favorited", importedId);
});
await delay(2000);
await withApp(9223, async (page) => {
  await action(page, "saved");
  const card = page.locator('[data-record-id="' + importedId + '"]');
  await card.waitFor();
  await page.waitForFunction(
    () => document.querySelector(".gallery-card img")?.naturalWidth > 0,
  );
  const source = await card.locator("img").getAttribute("data-photo-src");
  assert.match(source, /^vault:[0-9a-f]{64}$/);
  const key = source.slice(6);
  assert.deepEqual(
    readFileSync(join(vault, "originals", key)),
    readFileSync(image),
  );
  assert.ok(existsSync(join(vault, "thumbnails", key)));
  await capture(page, "05-restart");
  console.log("Restart verified: favorite, thumbnail, exact original bytes");
});
