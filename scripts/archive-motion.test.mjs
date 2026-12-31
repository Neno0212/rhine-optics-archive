import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RIPPLE_DURATION,
  fileRipple,
  mixRipples,
  returnStep,
  track,
} from "../src/motion.ts";

const pulse = (time, relay = false) => ({
  row: 12,
  lane: 2,
  time,
  relay,
  weight: 1,
});

test("a signed crest travels out from a stable file, then dies away", () => {
  const wave = [pulse(0)];
  const heights = [];
  for (let frame = 0; frame <= 90; frame++) {
    const age = frame / 100;
    mixRipples(wave, age);
    const sample = (row) => (wave[0]?.weight ?? 0) * fileRipple(row, age);
    assert.equal(Math.abs(sample(0)), 0);
    heights.push(sample(3));
  }
  assert.ok(heights[16] > 0.1);
  assert.ok(heights[48] < 0);
  assert.ok(Math.abs(heights[89]) < 0.001);
  assert.equal(wave.length, 0);
  assert.ok(fileRipple(6, 0.42) > fileRipple(6, 0.16));
});

test("rapid retargeting blends the previous wave without stacking amplitudes", () => {
  const waves = [];
  for (let i = 0; i < 70; i++) {
    const now = i / 120;
    waves.push(pulse(now));
    mixRipples(waves, now);
    assert.equal(waves.at(-1).weight, 0);
    const weight = waves.reduce((sum, p) => sum + p.weight, 0);
    assert.ok(weight >= 0 && weight <= 1 + 1e-12);
  }
  const last = waves.at(-1);
  mixRipples(waves, last.time + 0.16);
  assert.deepEqual(waves, [last]);
  assert.equal(last.weight, 1);
  const relay = pulse(last.time, true);
  waves.push(relay);
  mixRipples(waves, last.time + RIPPLE_DURATION + 0.01);
  assert.deepEqual(waves, [relay]);
  mixRipples(waves, last.time + 3.21);
  assert.equal(waves.length, 0);
});

test("retargeting a rail preserves progress without crossing a stop", () => {
  function sample(hz) {
    const rail = { value: 0, velocity: 0 };
    for (const stop of [5.2, 1, 0, -5.2, 0]) {
      for (let i = 0; i < hz / 10; i++) {
        const before = rail.value;
        track(rail, stop, 9.5, 1 / hz, true);
        assert.ok(rail.value >= Math.min(before, stop));
        assert.ok(rail.value <= Math.max(before, stop));
      }
    }
    return rail.value;
  }
  assert.ok(Math.abs(sample(30) - sample(120)) < 1e-10);
});

test("disabling transitions lands immediately, including a turned file", () => {
  const lift = { value: 2.44, velocity: 6 };
  track(lift, 0.4, 7, 1 / 120, false);
  assert.deepEqual(lift, { value: 0.4, velocity: 0 });
  assert.equal(returnStep(-0.8, 1 / 120, true), 0);
});
