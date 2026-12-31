import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Texture,
} from "three";
import { CardAppearance } from "../src/appearance.ts";
import { glassRevealAtHeight } from "../src/glass-reveal.ts";

test("the reveal travels down the cover with no residual haze", () => {
  for (const height of [0, 0.25, 0.5, 0.75, 1]) {
    assert.equal(glassRevealAtHeight(0, height), 0);
    assert.equal(glassRevealAtHeight(1, height), 1);
    let previous = 0;
    for (let i = 1; i <= 100; i++) {
      const clear = glassRevealAtHeight(i / 100, height);
      assert.ok(clear >= previous && clear <= 1);
      previous = clear;
    }
  }
  assert.equal(glassRevealAtHeight(0.5, 0.75), 1);
  assert.equal(glassRevealAtHeight(0.5, 0.25), 0);
});

test("returning photos stay opaque under the cover and release their own texture", () => {
  const appearance = new CardAppearance();
  const group = new Group();
  const map = new Texture();
  let disposed = 0;
  map.addEventListener("dispose", () => disposed++);
  const photo = new Mesh(undefined, new MeshBasicMaterial({ map }));
  photo.userData = { surface: "Photo_Plate", snapshot: true };
  group.add(photo);
  appearance.prepare(group);
  for (const amount of [1, 0.5, 0]) {
    appearance.apply(group, amount);
    assert.equal(photo.visible, amount > 0);
    assert.equal(photo.material.opacity, 1);
    assert.equal(photo.material.transparent, false);
    assert.equal(disposed, 0);
  }
  appearance.dispose(group);
  assert.equal(disposed, 1);
  photo.geometry.dispose();
});

test("reduced transmission resolves the current print after a handoff", () => {
  const appearance = new CardAppearance();
  const group = new Group();
  const cover = new Mesh();
  cover.userData.surface = "Frosted_Polymer";
  const first = new Texture();
  const next = new Texture();
  const plate = new Mesh(undefined, new MeshBasicMaterial({ map: first }));
  plate.userData.surface = "Photo_Plate";
  group.add(cover, plate);
  appearance.stock = { hero: { shellMaterial() {} } };
  appearance.register("Frosted_Polymer", new MeshPhysicalMaterial());
  cover.material.dispose();
  appearance.prepare(group);
  // The assembly viewer moves these parts into separate groups before drawing.
  group.remove(plate);
  const renderer = { transmissionResolutionScale: 0.25 };
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" };
  cover.material.onBeforeCompile(shader, renderer);
  assert.equal(shader.uniforms.resolvePrint.value, true);
  assert.equal(shader.uniforms.archivePrint.value, first);
  plate.material.map = next;
  assert.equal(shader.uniforms.archivePrint.value, next);
  renderer.transmissionResolutionScale = 1;
  assert.equal(shader.uniforms.resolvePrint.value, false);
  appearance.dispose(group);
  appearance.disposeSources();
  cover.geometry.dispose();
  plate.geometry.dispose();
  plate.material.dispose();
  first.dispose();
  next.dispose();
});
