import type {
  BiliAccount,
  BiliQrGenerateResult,
  BiliQrPollResult,
  PhotoRecord,
  UploadResult,
} from "./album-types";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

async function tauriInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

// ================= IndexedDB Fallback for Web Preview =================
const DB_NAME = "rhine-optics-vault";
const STORE_NAME = "album";
const ALBUM_KEY = "records-v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadPersistedAlbum(): Promise<PhotoRecord[] | null> {
  if (isTauriDesktop()) {
    try {
      const records = await tauriInvoke<PhotoRecord[]>("album_load");
      return Array.isArray(records) && records.length > 0 ? records : null;
    } catch {
      return null;
    }
  }
  try {
    const db = await openDb();
    return await new Promise<PhotoRecord[] | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(ALBUM_KEY);
      req.onsuccess = () => {
        const val = req.result as PhotoRecord[] | undefined;
        resolve(Array.isArray(val) && val.length > 0 ? val : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function savePersistedAlbum(records: PhotoRecord[]): Promise<void> {
  if (isTauriDesktop()) {
    await tauriInvoke("album_save", { records });
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(records, ALBUM_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage quota failure in preview mode
  }
}

// ================= Image Compression & Conversion =================
export async function prepareImageForUpload(
  file: File,
  convertWebp: boolean,
): Promise<{
  bytes: Uint8Array;
  dataUrl: string;
  mime: string;
  format: string;
  width: number;
  height: number;
  filename: string;
}> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  const img = new Image();
  img.src = rawDataUrl;
  await img.decode();
  const width = img.naturalWidth || 1200;
  const height = img.naturalHeight || 800;

  const isGif = file.type === "image/gif" || /\.gif$/i.test(file.name);
  if (!convertWebp || isGif) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const format = (file.name.split(".").pop() || "PNG").toUpperCase();
    return {
      bytes: buf,
      dataUrl: rawDataUrl,
      mime: file.type || "image/png",
      format,
      width,
      height,
      filename: file.name,
    };
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) {
    const buf = new Uint8Array(await file.arrayBuffer());
    return {
      bytes: buf,
      dataUrl: rawDataUrl,
      mime: file.type || "image/png",
      format: "PNG",
      width,
      height,
      filename: file.name,
    };
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const dataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return {
    bytes,
    dataUrl,
    mime: "image/webp",
    format: "WEBP",
    width,
    height,
    filename: `${base}.webp`,
  };
}

// ================= Bilibili Auth & Upload Bridge =================
export async function getBiliAccount(): Promise<BiliAccount> {
  if (!isTauriDesktop()) {
    return { loggedIn: false };
  }
  try {
    return await tauriInvoke<BiliAccount>("bili_get_account");
  } catch {
    return { loggedIn: false };
  }
}

export async function generateBiliQr(): Promise<BiliQrGenerateResult> {
  if (!isTauriDesktop()) {
    throw new Error("当前为浏览器预览模式，请在 macOS 桌面客户端中使用 B 站扫码登录");
  }
  return tauriInvoke<BiliQrGenerateResult>("bili_qrcode_generate");
}

export async function pollBiliQr(qrcodeKey: string): Promise<BiliQrPollResult> {
  if (!isTauriDesktop()) {
    return { status: "error", message: "仅 macOS 桌面客户端支持轮询 B 站扫码" };
  }
  return tauriInvoke<BiliQrPollResult>("bili_qrcode_poll", { qrcodeKey });
}

export async function saveBiliCookie(
  sessdata: string,
  biliJct: string,
): Promise<BiliAccount> {
  if (!isTauriDesktop()) {
    throw new Error("请在 macOS 桌面客户端中保存 B 站登录凭证");
  }
  return tauriInvoke<BiliAccount>("bili_save_cookie", {
    sessdata: sessdata.trim(),
    biliJct: biliJct.trim(),
  });
}

export async function logoutBili(): Promise<void> {
  if (isTauriDesktop()) {
    await tauriInvoke("bili_logout");
  }
}

export async function uploadImageAsset(
  file: File,
  convertWebp: boolean,
): Promise<UploadResult> {
  const prepared = await prepareImageForUpload(file, convertWebp);
  if (isTauriDesktop()) {
    const account = await getBiliAccount();
    if (account.loggedIn) {
      const res = await tauriInvoke<{
        url: string;
        width: number;
        height: number;
      }>("bili_upload_image", {
        bytes: Array.from(prepared.bytes),
        filename: prepared.filename,
        mime: prepared.mime,
      });
      return {
        url: res.url,
        width: res.width || prepared.width,
        height: res.height || prepared.height,
        sizeBytes: prepared.bytes.byteLength,
        format: prepared.format,
        provider: "bilibili",
      };
    }
  }
  // Offline / preview mode fallback: store locally as Data URL
  return {
    url: prepared.dataUrl,
    width: prepared.width,
    height: prepared.height,
    sizeBytes: prepared.bytes.byteLength,
    format: prepared.format,
    provider: "local",
  };
}

export async function openLocalDataDir(): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  return tauriInvoke<string>("open_data_dir");
}

export async function deleteCachedImages(urls: string[]): Promise<void> {
  const clean = urls.filter((u) => Boolean(u) && !u.startsWith("data:"));
  for (const u of clean) {
    imageDataCache.delete(u);
    pendingImageFetches.delete(u);
  }
  if (clean.length === 0 || !isTauriDesktop()) return;
  try {
    await tauriInvoke<number>("cache_delete_images", { urls: clean });
  } catch {
    // non-fatal
  }
}

// ================= Anti-403 Image Loader for In-App Preview =================
const imageDataCache = new Map<string, string>();
const pendingImageFetches = new Map<string, Promise<string>>();

export async function resolveRenderableImageUrl(url: string): Promise<string> {
  if (!url || url.startsWith("data:") || url.startsWith("blob:")) return url;
  const cached = imageDataCache.get(url);
  if (cached) return cached;
  if (isTauriDesktop() && /hdslb\.com/i.test(url)) {
    const inflight = pendingImageFetches.get(url);
    if (inflight) return inflight;
    const req = tauriInvoke<string>("proxy_fetch_image", { url })
      .then((dataUrl) => {
        imageDataCache.set(url, dataUrl);
        return dataUrl;
      })
      .catch(() => url)
      .finally(() => {
        pendingImageFetches.delete(url);
      });
    pendingImageFetches.set(url, req);
    return req;
  }
  return url;
}
