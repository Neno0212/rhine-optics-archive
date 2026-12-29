// Run only against the isolated UI test build on a fresh, disposable Windows runner.
// The WebView2 debugging endpoint is enabled for these child processes only.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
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
// Populate enough rows to measure the visible grid at every zoom level.
const base = [...samples];
for (let i = base.length; i < 42; i++) {
  const source = base[(i * 7 + Math.floor(i / 10)) % base.length];
  samples.push({
    ...source,
    id: "X-" + String(i + 1).padStart(3, "0"),
    colorTone: "neutral",
    title: source.title + " · " + (i + 1),
  });
}
// Two blue records share a legacy ID. Reserve all later valid IDs first.
const legacy = JSON.stringify(
  samples.map((r, i) => (i === 3 ? { ...r, id: samples[1].id } : r)),
);
const repairedId = "X-" + String(samples.length + 1).padStart(3, "0");
samples[3].id = repairedId;
writeFileSync(join(vault, "album.json"), legacy, { flag: "wx" });
const image = resolve("src-tauri/icons/128x128.png");
const importedId = "X-" + String(samples.length + 2).padStart(3, "0");

// WebView2 can render normally even when CDP Page.captureScreenshot stalls.
// Use Windows' own window capture for both the installer and the test executable.
function captureWindow(pid, name) {
  const file = resolve("windows-ui", name + ".png");
  const result = spawnSync(
    "pwsh",
    ["-NoProfile", "-File", "scripts/windows-window.ps1", String(pid), file],
    { stdio: "inherit", timeout: 90000 },
  );
  if (result.status !== 0 || !existsSync(file)) {
    console.warn(
      "::warning::Window capture unavailable: " + name,
      result.error?.message ?? result.status,
    );
    return;
  }
  console.log("Captured", name);
}

// WebView2 can outlive its desktop host. Wait for the previous listener to
// disappear before reusing the same profile and debugging port.
const hosts = ["127.0.0.1", "::1"];
function listening(host, port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const finish = (active) => {
      socket.destroy();
      resolve(active);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.setTimeout(1000, () => finish(true));
  });
}

async function waitForShutdown(port) {
  const deadline = Date.now() + 60000;
  do {
    const active = await Promise.all(
      hosts.map((host) => listening(host, port)),
    );
    if (!active.some(Boolean)) return;
    await delay(500);
  } while (Date.now() < deadline);
  throw new Error("Previous WebView2 listener did not exit");
}

async function connectWebView(child, port) {
  const deadline = Date.now() + 120000;
  let cause;
  do {
    assert.equal(child.exitCode, null, "Desktop app exited during startup");
    for (const host of hosts) {
      const url = "http://" + (host === "::1" ? "[::1]" : host) + ":" + port;
      try {
        // Retry the handshake itself, since a successful HTTP probe does not
        // guarantee that the WebSocket is accepting connections yet.
        return await chromium.connectOverCDP(url, { timeout: 15000 });
      } catch (error) {
        cause = error;
      }
    }
    await delay(500);
  } while (Date.now() < deadline);
  throw new Error("WebView2 test endpoint unavailable", { cause });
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
    browser = await connectWebView(child, port);
    console.log(
      "WebView2 profile created:",
      existsSync(profile),
      "database:",
      existsSync(join(vault, "archive.sqlite")),
    );
    const context = browser.contexts()[0];
    page = context.pages()[0] ?? (await context.waitForEvent("page"));
    page.on("pageerror", (e) => console.error("WebView2:", e.message));
    page.setDefaultTimeout(120000);
    const waitForStartup = async () => {
      await page.waitForFunction(
        () =>
          (window.rhine?.stats().ready &&
            !document.querySelector("#loading")) ||
          document.querySelector(".error-state"),
        null,
        { polling: 250 },
      );
      assert.equal(
        await page.locator(".error-state").count(),
        0,
        await page
          .locator("body")
          .innerText()
          .then((s) => s.slice(-350)),
      );
    };
    await waitForStartup();
    // The installer runs at default quality. Keep the interaction pass affordable
    // on the runner's software renderer using the app's own performance preset.
    const reload = await page.evaluate(() => {
      const prefs = JSON.parse(localStorage.getItem("rhine-settings") || "{}");
      if (prefs.superPerformance) return false;
      localStorage.setItem(
        "rhine-settings",
        JSON.stringify({
          superPerformance: true,
          reduced: true,
          sound: false,
          music: false,
        }),
      );
      return true;
    });
    if (reload) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await waitForStartup();
    }
    await page.waitForFunction(() => window.rhine.stats().triangles > 0, null, {
      polling: 250,
    });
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
    await test(page, async (name) => {
      await page.waitForFunction(
        () =>
          !document.querySelector(".modal-backdrop[data-transition=opening]"),
      );
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve(true)),
            ),
          ),
      );
      await delay(800); // Let the modal paint and background rendering pause.
      captureWindow(child.pid, name);
    });
  } catch (error) {
    try {
      captureWindow(child.pid, "failure-" + port);
    } catch (e) {
      console.error(e.message);
    }
    throw error;
  } finally {
    if (browser)
      await Promise.race([browser.close().catch(() => {}), delay(5000)]);
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await exited;
    }
  }
}
const action = (page, name) =>
  page
    .locator('[data-action="' + name + '"]')
    .first()
    .evaluate((button) => button.click());
const close = async (page) => {
  await action(page, "close-modal");
  await page.locator(".modal-backdrop").waitFor({ state: "detached" });
};
await withApp(9223, async (page, capture) => {
  assert.equal(readFileSync(join(vault, "album.json"), "utf8"), legacy);
  assert.ok(existsSync(join(vault, "archive.sqlite")));
  await page.locator(".read-file").waitFor();
  console.log("Legacy album loaded. Checking observatory.");
  await action(page, "observatory");
  const count = await page.locator(".obs-stats strong").first().innerText();
  assert.equal(Number(count), samples.length);
  await capture("02-observatory");
  await page
    .locator('.obs-tones [data-obs-tone="blue"]')
    .evaluate((button) => button.click());
  const blue = samples.filter((r) => r.colorTone === "blue").map((r) => r.id);
  await page.locator(".gallery-card").first().waitFor();
  assert.deepEqual(
    await page
      .locator(".gallery-card")
      .evaluateAll((cards) => cards.map((c) => c.dataset.recordId)),
    blue,
  );
  console.log("Blue filter matched", blue);
  await page.waitForFunction(() => document.activeElement.matches(".gallery-modal"));
  await page.keyboard.press("/");
  assert.ok(await page.locator("#archive-search").evaluate(el => el === document.activeElement));
  assert.equal(await page.locator(".gallery-card").count(), blue.length);
  await page.locator(".gallery-modal").focus();
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".gallery-card img")].every(
      (i) => i.naturalWidth > 0,
    ),
  );
  assert.match(
    await page.locator(".catalog-upload").getAttribute("title"),
    /Ctrl\+V/,
  );
  await capture("03-gallery");
  const click = (selector) =>
    page.locator(selector).evaluate((el) => el.click());
  await click(".catalog-filter summary");
  assert.equal(
    await page.locator('[data-color-filter="blue"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.locator(".tone-sample").count(), 7);
  await capture("10-spectrum");
  await click('[data-action="clear-facets"]');
  await click(".catalog-filter summary");
  assert.equal(await page.locator(".gallery-card").count(), samples.length);
  assert.equal(await page.locator(".catalog-tools[open]").count(), 0);
  assert.ok(
    await page.locator(".gallery-modal").evaluate((el) => {
      const grid = el.querySelector(".gallery-grid");
      return (
        grid.clientHeight > el.clientHeight / 2 &&
        el.scrollWidth <= el.clientWidth + 1
      );
    }),
    "Catalog must prioritize the photo grid",
  );
  const layout = async (name) => {
    await page.waitForFunction(() => {
      const area = document
        .querySelector(".gallery-grid")
        .getBoundingClientRect();
      return [...document.querySelectorAll(".gallery-card img")].every(
        (img) => {
          const rect = img.getBoundingClientRect();
          return (
            rect.top >= area.bottom ||
            rect.bottom <= area.top ||
            img.naturalWidth > 0
          );
        },
      );
    });
    const report = await page.locator(".gallery-grid").evaluate((grid) => {
      const bounds = grid.getBoundingClientRect();
      return {
        level: grid.dataset.zoom,
        columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        visible: [...grid.querySelectorAll(".gallery-card")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1;
        }).length,
        overflow: grid.scrollWidth - grid.clientWidth,
      };
    });
    console.log(name, report);
    assert.equal(report.overflow, 0);
    await capture(name);
    return report;
  };
  await click(".catalog-manage");
  assert.ok(
    await page
      .locator("#pane-library [data-bili-action=export-backup]")
      .isVisible(),
  );
  await capture("09-library");
  const draft = page.locator("[data-col-input]").first();
  await draft.fill("临时分类");
  await click("#pref-analysis");
  assert.ok(await page.locator("#ai-select-provider").isVisible());
  await click("#pref-library");
  assert.equal(await draft.inputValue(), "临时分类");
  await action(page, "close-modal");
  assert.ok(await page.locator(".gallery-grid").isVisible());
  assert.equal(await page.locator(".gallery-card").count(), samples.length);
  const standard = await layout("04-catalog");
  assert.equal(standard.level, "2");
  await click("[data-zoom-in]");
  const large = await layout("06-large");
  await page.locator(".gallery-zoom input").evaluate((input) => {
    input.value = "1";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const compact = await layout("07-compact");
  await click("[data-zoom-out]");
  const overview = await layout("08-overview");
  assert.ok(
    overview.columns > compact.columns &&
      compact.columns > standard.columns &&
      standard.columns > large.columns,
  );
  assert.ok(
    overview.visible > standard.visible && standard.visible > large.visible,
  );
  await click("#bulk-toggle-btn");
  const destination = page.locator("#bulk-target-cat");
  await destination.selectOption({ index: 2 });
  await click(`[data-record-id="${repairedId}"] .catalog-photo`);
  assert.equal(await page.locator(".gallery-card.bulk-selected").count(), 1);
  assert.equal(await destination.evaluate((el) => el.selectedIndex), 2);
  assert.equal(
    await page.locator(".bulk-selected .catalog-photo").getAttribute("aria-pressed"),
    "true",
  );
  await capture("11-selection");
  await click("[data-zoom-in]");
  assert.equal(await page.locator(".gallery-card.bulk-selected").count(), 1);
  await click(".catalog-manage");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".gallery-card.bulk-selected").count(), 1);
  assert.equal(await destination.evaluate((el) => el.selectedIndex), 2);
  assert.equal(
    await page.locator(".gallery-grid").getAttribute("data-zoom"),
    "1",
  );
  await click("#bulk-toggle-btn");
  assert.equal(await page.locator(".gallery-card.bulk-selected").count(), 0);
  assert.equal(readFileSync(join(vault, "album.json"), "utf8"), legacy);
  console.log(
    "Duplicate preserved as",
    repairedId,
    "original JSON intact, grid and selection verified",
  );
  await close(page);
  // Supply the same PNG bytes through the normal file input change handler.
  await page.locator("#album-file-input").evaluate(
    (input, base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([bytes], "Rhine-Icon.png", { type: "image/png" }),
      );
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    readFileSync(image, "base64"),
  );
  await page.waitForFunction(
    (id) =>
      window.rhine.stats().selected === id &&
      window.rhine.stats().mode === "detail",
    importedId,
  );
  console.log("Import opened in detail view", importedId);
  await action(page, "bookmark");
  await page.waitForFunction(
    (id) => window.rhine.stats().saved.includes(id),
    importedId,
  );

  await delay(1500); // Give WebView2 time to flush the favorite before a process restart.
  console.log("Imported and favorited", importedId);
});
await waitForShutdown(9223);
await delay(2000);
await withApp(9223, async (page, capture) => {
  await action(page, "saved");
  const card = page.locator('[data-record-id="' + importedId + '"]');
  await card.waitFor();
  assert.equal(
    await page.locator(".gallery-grid").getAttribute("data-zoom"),
    "1",
  );
  console.log("Zoom retained across restart and in favorites");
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
  await capture("05-restart");
  console.log("Restart verified: favorite, thumbnail, exact original bytes");
});
