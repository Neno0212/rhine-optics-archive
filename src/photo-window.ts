// The photo sits under the clear cover and in front of the optical core.
// Keep the physical print and the cover's projected footprint in sync.
export const PHOTO_WINDOW = {
  x: 0.06,
  y: 1.57,
  z: 0.16,
  width: 4.06,
  height: 2.64,
} as const;

// Radius of the 5 × 3.7 × 0.46 cassette. Keep the air between the lens
// and the farthest corner clear, including when the user rotates the box.
export const CASSETTE_RADIUS = Math.hypot(2.5, 1.85, 0.23);

// Equal pixel density in both axes keeps a circle round in model space.
export const printWidth = Math.round(PHOTO_WINDOW.width * 400);
export const printHeight = Math.round(PHOTO_WINDOW.height * 400);

export function fitPhoto(width: number, height: number) {
  const frameWidth = printWidth - 128;
  const frameHeight = printHeight - 64 - 108;
  const scale = Math.min(frameWidth / width, frameHeight / height);
  const w = width * scale;
  const h = height * scale;
  return {
    x: (printWidth - w) / 2,
    y: 64 + (frameHeight - h) / 2,
    width: w,
    height: h,
  };
}
