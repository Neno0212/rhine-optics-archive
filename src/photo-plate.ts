import * as THREE from "three";
import type { PhotoRecord } from "./album-types";
import { resolveRenderableImageUrl } from "./album-bridge";
import {
  fitPhoto,
  PHOTO_WINDOW,
  printHeight,
  printWidth,
} from "./photo-window";

// Three's refraction pass samples the opaque queue only. The paper must be
// behind the front slab (z = .174–.206), not a transparent overlay.
function mountPhoto(texture: THREE.CanvasTexture) {
  const { x, y, z, width, height } = PHOTO_WINDOW;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  mesh.position.set(x, y, z);
  mesh.userData.surface = "Photo_Plate";
  mesh.userData.assemblyPart = "optical-core";
  mesh.renderOrder = 30;
  return mesh;
}

// A canvas stays mutable while the user browses. Copies must retain
// the print from their own selection, including the label and spine.
export function snapshotPrint(original: THREE.CanvasTexture) {
  const source = original.image as HTMLCanvasElement;
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext("2d")!.drawImage(source, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = original.colorSpace;
  texture.anisotropy = original.anisotropy;
  return texture;
}

function blankPrint(anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = printWidth;
  canvas.height = printHeight;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export class PhotoPlate {
  readonly mesh: ReturnType<typeof mountPhoto>;
  private renderToken = 0;
  private currentSource?: string;
  private ready?: Promise<void>;

  constructor(maxAnisotropy: number) {
    this.mesh = mountPhoto(blankPrint(Math.min(8, maxAnisotropy)));
    this.drawPlaceholder("RHINE OPTICS", "LOADING SPECIMEN");
  }

  get texture() {
    return this.mesh.material.map as THREE.CanvasTexture;
  }

  get canvas() {
    return this.texture.image as HTMLCanvasElement;
  }

  // Hand the existing GPU texture to the returning box. Only the new file
  // needs a fresh canvas, avoiding a full-size copy and re-upload per step.
  takePrint() {
    const texture = this.texture;
    this.cancelPending();
    this.mesh.material.map = blankPrint(texture.anisotropy);
    this.currentSource = undefined;
    return texture;
  }

  private drawPlaceholder(title: string, sub: string) {
    const c = this.canvas.getContext("2d")!;
    const W = this.canvas.width;
    const H = this.canvas.height;
    c.fillStyle = "#EAE7DE";
    c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(34, 42, 37, 0.14)";
    c.lineWidth = 2;
    c.strokeRect(44, 44, W - 88, H - 88);
    c.fillStyle = "#222A25";
    c.font = '600 34px "MiSans", -apple-system, sans-serif';
    c.fillText(title, 76, H - 128);
    c.fillStyle = "#626B60";
    c.font = "22px monospace";
    c.fillText(sub, 76, H - 84);
    this.texture.needsUpdate = true;
  }

  update(record: PhotoRecord) {
    this.ready = this.render(record);
    return this.ready;
  }

  private async render(record: PhotoRecord) {
    const token = ++this.renderToken;
    if (record.source !== this.currentSource) {
      this.currentSource = record.source;
      // Never show another record's image under the newly selected ID.
      this.drawPlaceholder(record.id, "LOADING IMAGE");
    }
    const renderUrl = await resolveRenderableImageUrl(record.source).catch(
      () => "",
    );
    if (token !== this.renderToken) return;

    if (!renderUrl) {
      this.drawPlaceholder(record.id, "IMAGE UNAVAILABLE");
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    const loaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = renderUrl;
    });
    if (token !== this.renderToken) return;
    if (!loaded || !img.naturalWidth || !img.naturalHeight) {
      this.drawPlaceholder(record.id, "IMAGE UNAVAILABLE");
      return;
    }

    const c = this.canvas.getContext("2d")!;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Warm archival paper backing inside the acrylic case
    c.fillStyle = "#EFECE3";
    c.fillRect(0, 0, W, H);

    // Subtle hairline optical frame
    c.strokeStyle = "rgba(34, 42, 37, 0.16)";
    c.lineWidth = 2;
    c.strokeRect(32, 32, W - 64, H - 64);

    // Leave a paper mat around the complete image, including portrait
    // prints. The cassette and its physical label stay in the same place.
    const fit = fitPhoto(img.naturalWidth, img.naturalHeight);
    c.drawImage(img, fit.x, fit.y, fit.width, fit.height);
    c.strokeStyle = "rgba(34, 42, 37, 0.22)";
    c.lineWidth = 2;
    c.strokeRect(fit.x, fit.y, fit.width, fit.height);

    const padL = 64;
    const padR = 64;
    // Bottom archival caption strip (Rhine Lab precision typography)
    c.fillStyle = "#D5A348";
    c.fillRect(padL, H - 72, 10, 26);

    c.fillStyle = "#626B60";
    c.font = "22px ui-monospace, SFMono-Regular, monospace";
    const meta = `${record.id} · ${record.width}×${record.height} · ${record.format}`;
    const tw = Math.min(c.measureText(meta).width, W * 0.44);
    c.fillText(meta, W - padR - tw, H - 51, tw);
    c.fillStyle = "#222A25";
    c.font = '600 28px "MiSans", -apple-system, sans-serif';
    c.fillText(
      Array.from(record.title).slice(0, 32).join(""),
      padL + 24,
      H - 50,
      W - padL - padR - tw - 56,
    );

    // Tiny corner registration crosses
    c.strokeStyle = "rgba(34, 42, 37, 0.36)";
    c.lineWidth = 1.5;
    for (const [cx, cy] of [
      [W - 50, 52],
      [W - 50, H - 52],
      [50, H - 52],
    ]) {
      c.beginPath();
      c.moveTo(cx - 8, cy);
      c.lineTo(cx + 8, cy);
      c.moveTo(cx, cy - 8);
      c.lineTo(cx, cy + 8);
      c.stroke();
    }

    this.texture.needsUpdate = true;
  }

  createAssemblyClone() {
    const texture = snapshotPrint(this.texture);
    const mesh = mountPhoto(texture);
    // Opening 360° while a large file decodes should not freeze its placeholder.
    const token = this.renderToken;
    const version = this.texture.version;
    let active = true;
    this.ready?.then(() => {
      if (
        !active ||
        token !== this.renderToken ||
        version === this.texture.version
      )
        return;
      const canvas = texture.image as HTMLCanvasElement;
      canvas.getContext("2d")!.drawImage(this.canvas, 0, 0);
      texture.needsUpdate = true;
    });
    return {
      mesh,
      dispose: () => {
        active = false;
        mesh.geometry.dispose();
        mesh.material.dispose();
        texture.dispose();
      },
    };
  }

  // The owning scene disposes the mesh and its texture with the other parts.
  cancelPending() {
    ++this.renderToken;
    this.ready = undefined;
  }
}
