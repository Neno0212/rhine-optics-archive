import assert from "node:assert/strict";
import test from "node:test";
import {
  fitPhoto,
  PHOTO_WINDOW,
  printHeight,
  printWidth,
} from "../src/photo-window.ts";

const near = (a, b) => Math.abs(a - b) < 1e-8;

test("the physical print sits between the optical core and the front slab", () => {
  assert.ok(PHOTO_WINDOW.z > 0 && PHOTO_WINDOW.z < 0.174);
  assert.ok(PHOTO_WINDOW.y + PHOTO_WINDOW.height / 2 < 2.95);
  assert.ok(
    near(printWidth / PHOTO_WINDOW.width, printHeight / PHOTO_WINDOW.height),
  );
});

test("photo mats preserve the full image and leave the caption clear", () => {
  for (const [w, h] of [
    [1, 1],
    [1920, 1080],
    [800, 1600],
    [1, 97],
    [8192, 512],
  ]) {
    const fit = fitPhoto(w, h);
    assert.ok(near(fit.width / fit.height, w / h));
    assert.ok(near(fit.x * 2 + fit.width, printWidth));
    assert.ok(near(fit.y * 2 + fit.height + 44, printHeight));
    assert.ok(fit.x >= 64 - 1e-8 && fit.y >= 64 - 1e-8);
    assert.ok(fit.y + fit.height <= printHeight - 108 + 1e-8);
    assert.ok(near(fit.x, 64) || near(fit.y, 64));
  }
});
