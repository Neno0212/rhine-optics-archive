import assert from "node:assert/strict";
import test from "node:test";
import { fileTickWindow } from "../src/file-ticks.ts";

test("empty and single-photo albums disable stepping", () => {
  for (const files of [[], [72]]) {
    assert.deepEqual(fileTickWindow(files, 0), {
      start: 0,
      visible: files,
      canStep: false,
    });
  }
});

test("ticks follow the selected photo through interleaved albums and wraparound", () => {
  for (const size of [2, 4, 5, 6, 12, 13, 24, 312]) {
    const files = Array.from({ length: size }, (_, i) => i * 3 + 1);
    for (let i = -1; i <= size; i++) {
      const current = (i + size) % size;
      const { start, visible, canStep } = fileTickWindow(files, current);
      assert.ok(canStep);
      assert.equal(visible.length, Math.min(5, size));
      assert.deepEqual(visible, files.slice(start, start + 5));
      assert.equal(visible[current - start], files[current]);
      if (current >= 2 && current < size - 2) {
        assert.equal(visible[2], files[current]);
      }
    }
  }
});
