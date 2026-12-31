import * as THREE from "three";

// Narrow paper insert on the left face of the carrier. Its texture is local
// to one record, so a returning file can keep its ID while the next rises.
export function spineLabel(anisotropy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 176;
  canvas.height = 656;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.238, 0.887),
    new THREE.MeshBasicMaterial({
      map: texture,
      toneMapped: false,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.position.set(-2.495, 3.125, 0.024);
  mesh.rotation.y = -Math.PI / 2;
  mesh.userData.surface = "Spine_Label";
  mesh.userData.assemblyPart = "carrier";
  return { mesh, texture, draw: (id: string) => printSpine(texture, id) };
}

function printSpine(texture: THREE.CanvasTexture, id: string) {
  const canvas = texture.image as HTMLCanvasElement;
  const c = canvas.getContext("2d")!;
  c.save();
  c.fillStyle = "#eae6d9";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#303a35";
  c.fillRect(0, 0, canvas.width, 15);
  c.fillRect(24, 570, 128, 4);
  c.fillRect(24, 594, 26, 26);
  c.translate(88, 294);
  c.rotate(Math.PI / 2);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "bold 106px MiSans, sans-serif";
  c.fillText(id, 0, 0, 476);
  c.restore();
  texture.needsUpdate = true;
}
