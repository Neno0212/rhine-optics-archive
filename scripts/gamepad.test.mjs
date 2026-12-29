import { test } from "node:test";
import { glyphsFor } from "../src/pad-glyphs.ts";
import assert from "node:assert/strict";
import { family, gridStep, PadReader } from "../src/pad-input.ts";

const sample = (indices = [], axes = []) => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({
    pressed: indices.includes(i),
  })),
  axes,
});

test("Xbox and PlayStation IDs select the expected legends", () => {
  for (const id of ["Xbox Wireless Controller", "XInput STANDARD GAMEPAD"])
    assert.equal(family(id), "xbox");
  for (const id of [
    "DualSense Wireless Controller",
    "DualShock 4",
    "Wireless Controller (Vendor: 054c Product: 09cc)",
    "Sony Interactive Entertainment",
  ])
    assert.equal(family(id), "ps");
});
test("standard button positions agree for both controller families", () => {
  const reader = new PadReader();
  const mapping = [
    "accept",
    "back",
    "west",
    "north",
    "prev",
    "next",
    "out",
    "in",
    "view",
    "menu",
    undefined,
    undefined,
    "up",
    "down",
    "left",
    "right",
  ];
  mapping.forEach((action, index) => {
    assert.equal(reader.sample(sample([index]), 0), action);
    reader.sample(sample(), 1);
  });
});
test("no accidental confirmation on hold, chord release or refocus", () => {
  const r = new PadReader();
  assert.equal(r.sample(sample([0, 1]), 0), "back");
  assert.equal(r.sample(sample([0]), 70), undefined);
  r.reset();
  assert.equal(r.sample(sample([0]), 500), undefined);
  r.sample(sample(), 600);
  assert.equal(r.sample(sample([0]), 800), "accept");
  assert.equal(r.sample(sample([0]), 1500), undefined);
});
test("stick ignores drift, locks the dominant axis and repeats after a pause", () => {
  const r = new PadReader();
  assert.equal(r.sample(sample([], [0.2, -0.3]), 0), undefined);
  assert.equal(r.sample(sample([], [0.7, -0.9]), 100), "up");
  assert.equal(r.sample(sample([], [0, -0.41]), 400), undefined);
  assert.equal(r.sample(sample([], [0, -0.45]), 480), "up");
  assert.equal(r.sample(sample([], [0, -0.45]), 500), undefined);
  assert.equal(r.sample(sample([], [0, 0, -0.9, 0]), 600), "orbitLeft");
});
test("navigation follows actual columns including a short final row", () => {
  for (const columns of [2, 3, 4, 5, 6, 7, 8]) {
    const size = columns * 3 + 1;
    assert.equal(gridStep(columns - 1, size, columns, "right"), columns - 1);
    assert.equal(gridStep(columns, size, columns, "left"), columns);
    assert.equal(gridStep(columns - 1, size, columns, "down"), 2 * columns - 1);
    assert.equal(gridStep(size - 2, size, columns, "down"), size - 1);
    assert.equal(gridStep(size - 1, size, columns, "down"), size);
    assert.equal(gridStep(0, size, columns, "up"), -1);
  }
});

test("controller glyphs use scalable paths with a shared vertical center", () => {
  for (const family of ["ps", "xbox"]) {
    const glyphs = glyphsFor(family);
    for (const [name, svg] of Object.entries(glyphs)) {
      const shoulder = ["prev", "next", "in", "out"].includes(name);
      assert.ok(svg.includes(`viewBox="0 0 ${shoulder ? 34 : 24} 24"`));
      assert.match(svg, /aria-label="[^"]+"/);
      assert.doesNotMatch(svg, /<text|<foreignObject|<circle|<ellipse|\srx=/);
      if (shoulder) {
        assert.match(
          svg,
          /<rect x="1" y="2" width="32" height="20" fill="currentColor" stroke="none"/,
        );
        assert.match(svg, /stroke="var\(--theme-panel\)"/);
      }
      if (["accept", "back", "north", "west"].includes(name)) {
        assert.doesNotMatch(svg, /<rect|<polygon|--theme-field/);
        assert.match(svg, /<path class="pad-letter" d="M/);
        assert.equal(svg.match(/<path /g)?.length, 1);
      }
    }
  }
});
