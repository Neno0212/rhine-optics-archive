import type { ColorTone, PhotoRecord } from "./album-types";

export interface ColorToneOption {
  id: ColorTone | "all";
  label: string;
  swatch: string;
}

export const COLOR_TONES: ColorToneOption[] = [
  {
    id: "all",
    label: "全部色系",
    swatch:
      "conic-gradient(#c85a53,#d5a348,#5b8c67,#4b7ea8,#8b6ab8,#c85a53)",
  },
  { id: "red", label: "红粉", swatch: "#c85a53" },
  { id: "amber", label: "琥珀暖", swatch: "#d5a348" },
  { id: "green", label: "生态绿", swatch: "#5b8c67" },
  { id: "blue", label: "深空蓝", swatch: "#4b7ea8" },
  { id: "purple", label: "蓝紫", swatch: "#8b6ab8" },
  { id: "neutral", label: "黑白纸", swatch: "#8b8980" },
];

export interface LocalOpticalAnalysis {
  dhash: string;
  palette: string[];
  colorTone: ColorTone;
  visionDataUrl: string;
}

const NIBBLE_POPCOUNT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

function toHex2(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  else if (max === gn) h = ((bn - rn) / d + 2) * 60;
  else h = ((rn - gn) / d + 4) * 60;
  return { h, s, l };
}

function classifyHue(r: number, g: number, b: number): ColorTone {
  const { h, s } = rgbToHsl(r, g, b);
  if (s < 0.14) return "neutral";
  if (h < 22 || h >= 335) return "red";
  if (h < 68) return "amber";
  if (h < 165) return "green";
  if (h < 252) return "blue";
  return "purple";
}

export function computeDHash(img: HTMLImageElement): string {
  const w = 9;
  const h = 8;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const luma: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    luma.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }
  let hex = "";
  for (let y = 0; y < h; y++) {
    let byteVal = 0;
    for (let x = 0; x < 8; x++) {
      const left = luma[y * w + x];
      const right = luma[y * w + x + 1];
      byteVal = (byteVal << 1) | (left > right ? 1 : 0);
    }
    hex += byteVal.toString(16).padStart(2, "0");
  }
  return hex;
}

export function hammingDistanceHex(a: string, b: string): number {
  if (
    a.length !== 16 ||
    b.length !== 16 ||
    !/^[0-9a-f]{16}$/i.test(a) ||
    !/^[0-9a-f]{16}$/i.test(b)
  ) {
    return 64;
  }
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const na = parseInt(a[i], 16);
    const nb = parseInt(b[i], 16);
    dist += NIBBLE_POPCOUNT[na ^ nb];
  }
  return dist;
}

export function findDuplicateRecord(
  dhash: string,
  list: PhotoRecord[],
  maxDistance = 5,
): PhotoRecord | null {
  if (!dhash) return null;
  for (const r of list) {
    if (r.isDemo || !r.dhash) continue;
    if (hammingDistanceHex(dhash, r.dhash) <= maxDistance) {
      return r;
    }
  }
  for (const r of list) {
    if (!r.dhash) continue;
    if (hammingDistanceHex(dhash, r.dhash) <= maxDistance) {
      return r;
    }
  }
  return null;
}

export function extractPalette(img: HTMLImageElement): {
  palette: string[];
  colorTone: ColorTone;
} {
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { palette: ["#E8E5E1", "#222A25", "#D5A348"], colorTone: "neutral" };
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  interface Bucket {
    r: number;
    g: number;
    b: number;
    count: number;
  }
  const buckets = new Map<number, Bucket>();
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.count += 1;
    } else {
      buckets.set(key, { r, g, b, count: 1 });
    }
  }

  const ranked = Array.from(buckets.values())
    .map((bk) => {
      const r = bk.r / bk.count;
      const g = bk.g / bk.count;
      const b = bk.b / bk.count;
      const { s } = rgbToHsl(r, g, b);
      return { r, g, b, count: bk.count, s, score: bk.count * (1 + s * 0.7) };
    })
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return { palette: ["#E8E5E1", "#222A25", "#D5A348"], colorTone: "neutral" };
  }

  const chosen: typeof ranked = [];
  for (const item of ranked) {
    if (chosen.length >= 3) break;
    const farEnough = chosen.every((c) => {
      const dr = item.r - c.r;
      const dg = item.g - c.g;
      const db = item.b - c.b;
      return Math.sqrt(dr * dr + dg * dg + db * db) >= 52;
    });
    if (farEnough) chosen.push(item);
  }
  if (chosen.length < 3) {
    for (const item of ranked) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(item)) chosen.push(item);
    }
  }

  const palette = chosen.map((c) => rgbToHex(c.r, c.g, c.b));
  const bestChromatic =
    chosen.filter((c) => c.s >= 0.14).sort((a, b) => b.score - a.score)[0] ??
    chosen[0];
  const colorTone = classifyHue(bestChromatic.r, bestChromatic.g, bestChromatic.b);
  return { palette, colorTone };
}

export function makeVisionDataUrl(img: HTMLImageElement, maxEdge = 768): string {
  const nw = img.naturalWidth || img.width || 800;
  const nh = img.naturalHeight || img.height || 600;
  const scale = Math.min(1, maxEdge / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", 0.78);
}

export function analyzeImageElement(img: HTMLImageElement): LocalOpticalAnalysis {
  const dhash = computeDHash(img);
  const { palette, colorTone } = extractPalette(img);
  const visionDataUrl = makeVisionDataUrl(img, 768);
  return { dhash, palette, colorTone, visionDataUrl };
}

export async function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  if (!url.startsWith("data:") && !url.startsWith("blob:")) {
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
  }
  img.src = url;
  if (typeof img.decode === "function") {
    try {
      await img.decode();
      return img;
    } catch {
      // fall back to onload listener for SVG data URLs on some WebKit builds
    }
  }
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("无法解码图像"));
  });
  return img;
}
