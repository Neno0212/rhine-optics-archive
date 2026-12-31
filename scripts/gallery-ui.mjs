// After npm run build, run with playwright-core (as in windows-preview.yml).
// Set CHROMIUM_PATH for a system browser. Only the bundled demo album is used.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { preview } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
const screenshots = process.env.RHINE_SCREENSHOTS;
let server;
try {
  server = await preview({
    build: { outDir: process.argv[2] || "dist" },
    preview: { host: "127.0.0.1", port: 0, open: false },
  });
  const page = await browser.newPage({
    viewport: { width: 960, height: 640 },
    serviceWorkers: "block",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (process.env.RHINE_LAYOUT_ONLY) {
    // For software-only runners, keep scene loading and DOM layout but skip GPU draws.
    await page.addInitScript(() => {
      for (const name of [
        "drawArrays",
        "drawElements",
        "drawArraysInstanced",
        "drawElementsInstanced",
      ]) {
        WebGL2RenderingContext.prototype[name] = () => {};
      }
    });
  }
  await page.addInitScript(() => {
    localStorage.setItem(
      "rhine-settings",
      JSON.stringify({
        superPerformance: true,
        sound: false,
        music: false,
        motion: { preset: "reduced", surfaceTransitions: true },
      }),
    );
    // Hold a button for exactly one poll, independent of render speed.
    const pad = {
      connected: true,
      index: 0,
      mapping: "standard",
      id: "DualSense",
      axes: [],
    };
    let key;
    window.pressPad = (button, id) => {
      if (id) pad.id = id;
      key = button;
    };
    Object.defineProperty(navigator, "getGamepads", {
      value() {
        const buttons = [];
        if (key !== undefined) buttons[key] = { pressed: true };
        key = undefined;
        return [{ ...pad, buttons }];
      },
    });
  });
  page.setDefaultTimeout(90000);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(
    () => window.rhine?.stats().ready && !document.querySelector("#loading"),
  );
  // Under reduced motion the archive can settle before WebView2 reads its
  // first frame. A cached frame must retain the displayed scene's counts.
  const idleFrame = await page.waitForFunction(() => {
    const { reusedFrames, renderedFrames, drawCalls, triangles } =
      window.rhine.stats();
    return reusedFrames > 0 && { renderedFrames, drawCalls, triangles };
  });
  const idle = await idleFrame.jsonValue();
  assert.ok(
    idle.renderedFrames > 0 && idle.drawCalls > 0 && idle.triangles > 0,
    `Empty render stats on a cached frame: ${JSON.stringify(idle)}`,
  );
  await idleFrame.dispose();
  async function press(button, id) {
    await page.evaluate(
      async ([key, name]) => {
        window.pressPad(key, name);
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      },
      [button, id],
    );
  }
  async function capture(name) {
    await page.locator('.modal-backdrop[data-transition="open"]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const bounds = await page.locator(".terminal-modal").boundingBox();
    const viewport = page.viewportSize();
    assert.ok(
      bounds.x >= -1 &&
        bounds.y >= -1 &&
        bounds.x + bounds.width <= viewport.width + 1 &&
        bounds.y + bounds.height <= viewport.height + 1,
      `${name}: panel outside viewport ${JSON.stringify(bounds)}`,
    );
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".gallery-modal, .page-heading, .catalog-nav, .catalog-filter[open] .catalog-popover, .gallery-bulk-bar, .gallery-grid, .modal-bottom",
        ),
      ]
        .filter(
          (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1,
        )
        .map((el) => [el.className, el.scrollWidth - el.clientWidth]),
    );
    assert.deepEqual(overflow, [], name + ": horizontal overflow");
    console.log("Checking", name);
    await screenshot(name);
  }
  async function screenshot(name) {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, name + ".png") });
  }
  async function close() {
    await press(1);
    await page.locator(".terminal-modal").waitFor({ state: "detached" });
  }

  // The toolbar glyphs should stay lighter than their touch targets.
  for (const action of ["upload", "settings"]) {
    const button = page.locator(`.system-nav [data-action="${action}"]`);
    const hit = await button.boundingBox();
    const icon = await button.locator("svg").boundingBox();
    assert.ok(hit.width >= 44 && hit.height >= 44);
    assert.ok(icon.width <= 20 && icon.height <= 20);
  }
  const activeTick = page.locator('#file-ticks [aria-pressed="true"]');
  const start = await activeTick.getAttribute("data-select");
  await page.locator('.archive-navigation [data-action="next"]').press("Enter");
  assert.notEqual(await activeTick.getAttribute("data-select"), start);
  await page.locator('.archive-navigation [data-action="prev"]').press("Space");
  assert.equal(await activeTick.getAttribute("data-select"), start);
  assert.equal(
    await page.locator("#stage").getAttribute("data-mode"),
    "archive",
  );

  await press(3);
  await capture("empty-ps");
  const glyph = page.locator(".favorite-pad svg");
  assert.equal(await glyph.getAttribute("aria-label"), "三角");
  await press(13, "Xbox Wireless Controller");
  assert.equal(await glyph.getAttribute("aria-label"), "Y");
  await press(12);
  await close();
  await press(2, "DualSense");
  await press(3);
  await close();
  await press(3);
  await press(5);
  await press(5);
  await capture("empty-category");
  assert.equal(
    await page.locator(".empty-results strong").innerText(),
    "此分类暂无收藏",
  );
  await press(0);
  assert.equal(
    await page.locator(".gallery-modal").getAttribute("aria-label"),
    "收藏图像",
  );
  assert.equal(await page.locator(".gallery-card").count(), 1);
  await page.locator("#archive-search").fill("no-such-photo-999");
  assert.equal(
    await page.locator(".empty-results strong").innerText(),
    "没有匹配的图像档案",
  );
  await page.locator(".empty-results button").click();
  assert.equal(await page.locator(".gallery-card").count(), 1);
  await close();

  await press(2);
  await press(7);
  const last = page.locator(".gallery-card:last-child .catalog-photo");
  for (
    let i = 0;
    i < 10 && !(await last.evaluate((el) => el.matches(":focus")));
    i++
  )
    await press(13);
  // Resizing with the last card focused must keep the caption in view
  // immediately, without needing a second press at maximum zoom.
  const zoom = page.locator(".gallery-zoom input");
  await press(6);
  assert.equal(await page.locator(".zoom-name").innerText(), "标准");
  assert.equal(await zoom.isVisible(), false);
  await press(7);
  assert.equal(await page.locator(".zoom-name").innerText(), "大图");
  await capture("last");
  assert.ok(
    await last.evaluate((el) => {
      const grid = el.closest(".gallery-grid").getBoundingClientRect();
      const card = el.closest(".gallery-card").getBoundingClientRect();
      return (
        el.matches(":focus") &&
        card.top >= grid.top - 1 &&
        card.bottom <= grid.bottom + 1
      );
    }),
    "Focused card and caption must both fit in the grid",
  );
  await press(6);
  for (const width of [1099, 1100, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await page.waitForFunction(
      () =>
        Math.abs(
          document.querySelector("#stage").getBoundingClientRect().width -
            innerWidth,
        ) < 1,
    );
    await capture(String(width));
    const sizes = await page.evaluate(() => {
      const stage = document.querySelector("#stage");
      const scale = stage.getBoundingClientRect().width / stage.offsetWidth;
      const size = (q) =>
        parseFloat(getComputedStyle(document.querySelector(q)).fontSize) *
        scale;
      return [
        size(".gallery-card-meta strong"),
        size(".gallery-card-meta span"),
        document.querySelector(".page-back").getBoundingClientRect().height,
      ];
    });
    console.log(width, sizes);
    assert.ok(sizes[0] >= 13 && sizes[1] >= 11 && sizes[2] >= 38);
    assert.ok(
      await page
        .locator(".gallery-card:hover .gallery-thumb-wrap")
        .evaluateAll((thumbs) =>
          thumbs.every((el) => getComputedStyle(el).outlineStyle === "none"),
        ),
      "A parked mouse must not create a second controller focus",
    );
  }
  await close();
  await press(9);
  await page.locator("#pref-interface").click();
  const palettes = await page.evaluate(async () => {
    const samples = new Set();
    const style = getComputedStyle(document.documentElement);
    const pair = () =>
      ["--theme-ink", "--theme-panel"]
        .map((key) => style.getPropertyValue(key))
        .join("/");
    const start = performance.now();
    document.querySelector('[data-color-theme="dark"]').click();
    do {
      samples.add(pair());
      await new Promise(requestAnimationFrame);
    } while (performance.now() - start < 1100);
    samples.add(pair());
    return [...samples];
  });
  assert.equal(palettes.length, 2, "Ink and panel must change together");
  assert.equal(
    await page.locator("html").getAttribute("data-dark-surface"),
    "true",
  );
  await close();
  await press(2, "Xbox Wireless Controller");
  await capture("dark-xbox");
  await press(2);
  await press(13);
  await press(15);
  await press(13);
  const blue = page.locator('[data-color-filter="blue"]');
  assert.ok(await blue.evaluate((el) => el.matches(":focus")));
  await press(0);
  assert.equal(await blue.getAttribute("aria-pressed"), "true");
  await capture("filter-dark");
  await press(1);
  assert.equal(
    await page.locator("[data-pad-current]").getAttribute("aria-label"),
    "查看 深空星云 · 望远镜视窗",
  );
  await page.locator(".catalog-filter summary").click();
  await page.locator("#catalog-tag").selectOption("星空");
  assert.equal(await page.locator("#filter-count").innerText(), "2");
  assert.equal(await page.locator(".gallery-card").count(), 1);
  await page.locator('[data-action="clear-facets"]').click();
  assert.equal(await page.locator(".gallery-card").count(), 10);
  await page.keyboard.press("Escape");
  await page.locator("#bulk-toggle-btn").click();
  const target = page.locator("#bulk-target-cat");
  await target.selectOption("日常切片");
  const first = page.locator(".catalog-photo").first();
  await first.focus();
  await page.keyboard.press("Space");
  assert.equal(await first.getAttribute("aria-pressed"), "true");
  assert.ok(await first.evaluate((el) => el === document.activeElement));
  await page.locator(".catalog-photo").nth(3).click();
  assert.equal(await target.inputValue(), "日常切片");
  await page.mouse.move(0, 0);
  await capture("bulk-dark");
  await page.locator("#archive-search").fill("X-001");
  assert.match(await page.locator(".bulk-count").innerText(), /含筛选外 1 项/);
  await page.locator(".catalog-manage").click();
  await page.keyboard.press("Escape");
  assert.equal(await target.inputValue(), "日常切片");
  await page.locator('[data-bulk-action="clear"]').click();
  await page.locator("#archive-search").fill("");
  assert.equal(await page.locator(".bulk-selected").count(), 0);
  await page.locator('[data-bulk-action="select-all"]').click();
  assert.equal(await page.locator(".bulk-selected").count(), 10);
  await page.locator("#bulk-toggle-btn").click();
  await close();
  await press(9);
  await page.locator("#pref-interface").click();
  await page.locator('[data-color-theme="light"]').click();
  await page.waitForSelector('html[data-dark-surface="false"]');
  await close();
  await page.locator('.system-nav [data-action="search"]').click();
  await page.mouse.move(0, 0);
  await capture("catalog");
  assert.ok(
    await page.locator(".gallery-modal").evaluate((el) => el.matches(":focus")),
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForFunction(
    () => document.querySelector("#stage").dataset.layout === "portrait",
  );
  assert.ok(
    await page
      .locator("#result-count")
      .evaluate(
        (el) => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1,
      ),
    "The photo count must fit beside the zoom controls on a narrow screen",
  );
  assert.equal(await zoom.isVisible(), true);
  await zoom.press("Home");
  for (const [index, label] of ["总览", "紧凑", "标准", "大图"].entries()) {
    if (index) await zoom.press("ArrowRight");
    assert.equal(await zoom.getAttribute("aria-valuetext"), label);
    assert.equal(
      await page.locator(".gallery-grid").getAttribute("data-zoom"),
      String(index),
    );
    assert.equal(
      await page.locator("[data-zoom-out]").isDisabled(),
      index === 0,
    );
    assert.equal(
      await page.locator("[data-zoom-in]").isDisabled(),
      index === 3,
    );
  }
  await page.locator("[data-zoom-out]").click();
  assert.equal(await zoom.inputValue(), "2");
  await page.keyboard.press("/");
  assert.ok(
    await page
      .locator("#archive-search")
      .evaluate((el) => el.matches(":focus")),
  );
  await page.locator(".catalog-filter summary").click();
  for (const [width, height] of [
    [390, 844],
    [960, 640],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
      () =>
        Math.abs(
          document.querySelector("#stage").getBoundingClientRect().width -
            innerWidth,
        ) < 1,
    );
    const popover = await page.locator(".catalog-popover").boundingBox();
    assert.ok(
      popover.x >= 0 &&
        popover.x + popover.width <= width &&
        popover.y + popover.height <= height,
    );
    await capture("filter-" + width);
  }
  await page.keyboard.press("Escape");
  await first.click();
  await page
    .locator("#stage[data-mode=detail] .spectrum-swatch")
    .first()
    .waitFor();
  await page.locator(".terminal-modal").waitFor({ state: "detached" });
  await page.waitForFunction(
    () =>
      document.querySelector('#detail-ui[data-transition="open"]') &&
      getComputedStyle(document.querySelector("#archive-ui")).opacity === "0" &&
      Number(
        getComputedStyle(document.querySelector("#detail-content")).opacity,
      ) >= 0.99,
  );
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [1100, 640],
    [960, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
      () =>
        Math.abs(
          document.querySelector("#stage").getBoundingClientRect().width -
            innerWidth,
        ) < 1,
    );
    const positions = await page.evaluate(() => {
      const bounds = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const content = document.querySelector("#detail-content");
      return {
        backGap: bounds(".back-button").top - bounds(".library-brand").bottom,
        headerGap: bounds("#detail-content").top - bounds(".system-nav").bottom,
        footerGap:
          bounds(".system-footer").top - bounds("#detail-content").bottom,
        actionHeightDiff: Math.abs(
          bounds(".solid-button").height - bounds(".export-button").height,
        ),
        overflow: content.scrollWidth - content.clientWidth,
      };
    });
    console.log("Detail", width, positions);
    assert.ok(
      positions.backGap >= 0 &&
        positions.headerGap >= 0 &&
        positions.footerGap >= 0 &&
        positions.actionHeightDiff < 1 &&
        positions.overflow <= 1,
    );
    if (width === 1280 || width === 1440) await screenshot("detail-" + width);
  }
  await page.locator(".detail-spectrum").scrollIntoViewIfNeeded();
  await screenshot("detail");
  const swatches = page.locator(".spectrum-swatch");
  assert.equal(await swatches.count(), 3);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.copied = value;
        },
      },
    });
  });
  for (const swatch of await swatches.all()) {
    await swatch.click();
    assert.equal(
      await page.evaluate(() => window.copied),
      await swatch.getAttribute("data-copy-hex"),
    );
  }
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await swatches.first().click();
  assert.match(await page.locator("#toast").innerText(), /复制失败/);
  await page.keyboard.press("Escape");
  await page.locator(".gallery-modal").waitFor();
  assert.equal(await page.locator(".gallery-card").count(), 10);
  assert.deepEqual(errors, []);
  console.log("Gallery checks passed");
} finally {
  await server?.close();
  await browser.close();
}
