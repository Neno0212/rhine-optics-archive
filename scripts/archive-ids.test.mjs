import assert from "node:assert/strict";
import test from "node:test";
import {
  carryFavorites,
  idAllocator,
  printedNumber,
  repairDuplicateIds,
} from "../src/archive-ids.ts";

test("keep first occurrence, reserve later IDs and carry favorites once", () => {
  const rows = ["X-022", "X-022", "X-023", "X-022", "X-023"].map((id) => ({
    id,
  }));
  const repairs = repairDuplicateIds(rows);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["X-022", "X-024", "X-023", "X-025", "X-026"],
  );
  const saved = new Set(["X-022"]);
  carryFavorites(saved, repairs);
  assert.deepEqual([...saved], ["X-022", "X-024", "X-025"]);
  saved.delete("X-024");
  carryFavorites(saved, repairDuplicateIds(rows));
  assert.equal(saved.has("X-024"), false);
  assert.equal(idAllocator(rows)(), "X-027");
});

test("preserve nonstandard IDs and do not wrap at three digits", () => {
  const rows = [{ id: "custom" }, { id: "custom" }, { id: "X-999" }];
  assert.deepEqual(repairDuplicateIds(rows), [["custom", "X-1000"]]);
  assert.deepEqual(repairDuplicateIds(rows), []);
});

test("physical labels follow file IDs even in a reordered album", () => {
  assert.deepEqual(
    ["X-1001", "X-017", "legacy-03", "X-7", "X-001"].map(printedNumber),
    ["NO.1001", "NO.017", "legacy-03", "X-7", "NO.001"],
  );
});
