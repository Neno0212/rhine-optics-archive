import * as THREE from "three";
import type { PhotoRecord } from "./album-types";
import { resolveRenderableImageUrl } from "./album-bridge";

/**
 * Renders the currently selected PhotoRecord as an archival optical plate
 * mounted inside the 3D acrylic cassette behind Frosted_Polymer.
 * Because the plate is opaque, Three.js's screen-space transmission naturally
 * blurs and refracts the photo through the physical frosted glass lid!
 */
export class PhotoPlate {
  readonly canvas = document.createElement("canvas");
  readonly texture: THREE.CanvasTexture;
  readonly mesh: THREE.Mesh;
  private renderToken = 0;

  constructor(maxAnisotropy: number) {
    this.canvas.width = 1600;
    this.canvas.height = 1120;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(8, maxAnisotropy);

    // Recessed archival photo window seated at z=0.214 (just beneath the z=0.22 NO.001 paper label)
    // Leaves the physical 3D acrylic bezel, corner titanium fasteners, and top-left label completely unobstructed.
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      toneMapped: false,
      transparent: true,
      opacity: 0.96,
      depthWrite: true,
    });
    const geom = new THREE.PlaneGeometry(4.06, 2.74);
    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.position.set(0.06, 1.62, 0.214);
    this.mesh.userData.surface = "Photo_Plate";
    this.mesh.userData.assemblyPart = "optical-core";
    this.mesh.renderOrder = 30;
    this.drawPlaceholder("RHINE OPTICS", "LOADING SPECIMEN");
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
    c.font = '22px monospace';
    c.fillText(sub, 76, H - 84);
    this.texture.needsUpdate = true;
  }

  async update(record: PhotoRecord) {
    const token = ++this.renderToken;
    const renderUrl = await resolveRenderableImageUrl(record.source).catch(() => "");
    if (token !== this.renderToken) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    const loaded = await new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = renderUrl;
    });
    if (token !== this.renderToken) return;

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

    // Photo window: leaves generous top-left clearance for the physical NO.001 label
    const padL = 72;
    const padT = 82;
    const padR = 72;
    const padB = 110;
    const boxW = W - padL - padR;
    const boxH = H - padT - padB;

    c.save();
    c.beginPath();
    c.rect(padL, padT, boxW, boxH);
    c.clip();

    if (loaded && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const ir = img.naturalWidth / img.naturalHeight;
      const br = boxW / boxH;
      let dw = boxW;
      let dh = boxH;
      let dx = padL;
      let dy = padT;
      if (ir > br) {
        dh = boxH;
        dw = dh * ir;
        dx = padL - (dw - boxW) / 2;
      } else {
        dw = boxW;
        dh = dw / ir;
        dy = padT - (dh - boxH) / 2;
      }
      c.drawImage(img, dx, dy, dw, dh);
    } else {
      c.fillStyle = "#DDD9CE";
      c.fillRect(padL, padT, boxW, boxH);
      c.fillStyle = "#626B60";
      c.font = "28px monospace";
      c.fillText("IMAGE UNAVAILABLE", padL + 40, padT + boxH / 2);
    }
    c.restore();

    // Crisp hairline border around photo print
    c.strokeStyle = "rgba(34, 42, 37, 0.22)";
    c.lineWidth = 2;
    c.strokeRect(padL, padT, boxW, boxH);

    // Bottom archival caption strip (Rhine Lab precision typography)
    c.fillStyle = "#D5A348";
    c.fillRect(padL, H - 72, 10, 26);

    c.fillStyle = "#222A25";
    c.font = '600 28px "MiSans", -apple-system, sans-serif';
    c.fillText(record.title.slice(0, 32), padL + 24, H - 50);

    c.fillStyle = "#626B60";
    c.font = '22px ui-monospace, SFMono-Regular, monospace';
    const meta = `${record.id} · ${record.width}×${record.height} · ${record.format}`;
    const tw = c.measureText(meta).width;
    c.fillText(meta, W - padR - tw, H - 51);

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

  createAssemblyClone(maxAnisotropy: number): {
    mesh: THREE.Mesh;
    dispose: () => void;
  } {
    const cloneCanvas = document.createElement("canvas");
    cloneCanvas.width = this.canvas.width;
    cloneCanvas.height = this.canvas.height;
    cloneCanvas.getContext("2d")!.drawImage(this.canvas, 0, 0);
    const tex = new THREE.CanvasTexture(cloneCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      toneMapped: false,
      transparent: true,
      opacity: 0.96,
      depthWrite: true,
    });
    const geom = new THREE.PlaneGeometry(4.06, 2.74);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(0.06, 1.62, 0.214);
    mesh.userData.surface = "Photo_Plate";
    mesh.userData.assemblyPart = "optical-core";
    mesh.renderOrder = 30;
    return {
      mesh,
      dispose: () => {
        geom.dispose();
        mat.dispose();
        tex.dispose();
      },
    };
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}
