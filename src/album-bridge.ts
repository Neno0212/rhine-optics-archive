import { repairDuplicateIds, type IdRepair } from "./archive-ids";
import type {
  AiAnalysisResult,
  AiConfig,
  AiProviderId,
  BiliAccount,
  BiliQrGenerateResult,
  BiliQrPollResult,
  ColorTone,
  PhotoRecord,
  UploadResult,
} from "./album-types";
import { analyzeImageElement } from "./optical-analysis";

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

export function confirmArchiveChange(message: string): Promise<boolean> {
  return isTauriDesktop()
    ? tauriInvoke<boolean>("confirm_archive_change", { message })
    : Promise.resolve(window.confirm(message));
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

export async function loadPersistedAlbum(onRepair: (repairs: IdRepair[]) => void): Promise<PhotoRecord[] | null> {
  if (isTauriDesktop()) {
    const {records, repairs} = await tauriInvoke<{records: PhotoRecord[]; repairs: IdRepair[]}>("album_load");
    onRepair(repairs);
    persisted = snapshot(records);
    return records.length ? records : null;
  }
  try {
    const db = await openDb();
    const rows = await new Promise<PhotoRecord[] | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(ALBUM_KEY);
      req.onsuccess = () => {
        const val = req.result as PhotoRecord[] | undefined;
        resolve(Array.isArray(val) && val.length > 0 ? val : null);
      };
      req.onerror = () => resolve(null);
    });
    if (rows) {
      const repairs = repairDuplicateIds(rows);
      if (repairs.length) {
        await savePersistedAlbum(rows);
        onRepair(repairs);
      }
    }
    return rows;
  } catch {
    return null;
  }
}

// Serialize writes so that a slower AI update cannot overwrite a later edit.
// Capture values before awaiting IPC; records are mutated in place by the UI.
function snapshot(records: PhotoRecord[]) {
  return new Map(records.map((r) => [r.id, JSON.stringify(r)]));
}
let persisted = new Map<string, string>();
let writing = Promise.resolve();

export async function storeOriginal(file: Blob) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>(
    "vault_store",
    new Uint8Array(await file.arrayBuffer()),
  );
}

export async function savePersistedAlbum(
  records: PhotoRecord[],
): Promise<void> {
  if (isTauriDesktop()) {
    const next = snapshot(records);
    if (next.size !== records.length) throw new Error("档案编号重复");
    const task = writing.then(async () => {
      const changes = [];
      for (const [id, value] of next) {
        if (persisted.get(id) !== value) changes.push(JSON.parse(value));
      }
      const previous = [...persisted.keys()];
      const ids = [...next.keys()];
      const reorder =
        previous.length !== ids.length ||
        ids.some((id, i) => previous[i] !== id);
      if (!changes.length && !reorder) return;
      await tauriInvoke("album_save", { changes, order: reorder ? ids : null });
      persisted = next;
    });
    writing = task.catch((error) => {
      window.dispatchEvent(
        new CustomEvent("vault-error", { detail: String(error) }),
      );
    });
    return task;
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

export interface PreparedImageAsset {
  bytes: Uint8Array;
  dataUrl: string;
  mime: string;
  format: string;
  width: number;
  height: number;
  filename: string;
  dhash: string;
  palette: string[];
  colorTone: ColorTone;
  visionDataUrl: string;
}

// ================= Image Compression & Conversion =================
export async function prepareImageForUpload(
  file: File,
  convertWebp: boolean,
): Promise<PreparedImageAsset> {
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
  const optical = analyzeImageElement(img);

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
      ...optical,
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
      ...optical,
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
    ...optical,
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
    throw new Error(
      "当前为浏览器预览模式，请在桌面客户端中使用 B 站扫码登录",
    );
  }
  return tauriInvoke<BiliQrGenerateResult>("bili_qrcode_generate");
}

export async function pollBiliQr(qrcodeKey: string): Promise<BiliQrPollResult> {
  if (!isTauriDesktop()) {
    return { status: "error", message: "仅桌面客户端支持轮询 B 站扫码" };
  }
  return tauriInvoke<BiliQrPollResult>("bili_qrcode_poll", { qrcodeKey });
}

export async function saveBiliCookie(
  sessdata: string,
  biliJct: string,
): Promise<BiliAccount> {
  if (!isTauriDesktop()) {
    throw new Error("请在桌面客户端中保存 B 站登录凭证");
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
  prepared: PreparedImageAsset,
  uploadToBili: boolean,
): Promise<UploadResult> {
  if (isTauriDesktop() && uploadToBili) {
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
  // Local archives retain the exact source file, including animation and metadata.
  if (isTauriDesktop()) {
    return {
      url: await storeOriginal(file),
      width: prepared.width,
      height: prepared.height,
      sizeBytes: file.size,
      format: file.name.split(".").pop()?.toUpperCase() || prepared.format,
      provider: "local",
    };
  }
  // Browser preview remains self-contained in IndexedDB.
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
    imageDataCache.delete("small:" + u);
    pendingImageFetches.delete(u);
  }
  if (clean.length === 0 || !isTauriDesktop()) return;
  try {
    await writing;
    await tauriInvoke<number>("cache_delete_images", { urls: clean });
  } catch {
    // non-fatal
  }
}

// ================= Anti-403 Image Loader for In-App Preview =================
const imageDataCache = new Map<string, string>();
const pendingImageFetches = new Map<string, Promise<string>>();

export async function resolveRenderableImageUrl(
  url: string,
  small = false,
): Promise<string> {
  if (
    !isTauriDesktop() ||
    !(url.startsWith("vault:") || /hdslb\.com/i.test(url))
  )
    return url;
  const key = small ? "small:" + url : url;
  const cached = imageDataCache.get(key);
  if (cached) {
    imageDataCache.delete(key);
    imageDataCache.set(key, cached);
    return cached;
  }
  const inflight = pendingImageFetches.get(key);
  if (inflight) return inflight;
  const request = (async () => {
    let data: string;
    try {
      data = await tauriInvoke<string>("vault_read", { source: url, small });
    } catch (error) {
      if (url.startsWith("vault:")) throw error;
      data = await tauriInvoke<string>("proxy_fetch_image", { url }).catch(
        () => url,
      );
    }
    if (data !== url) {
      imageDataCache.set(key, data);
      let size = 0;
      for (const value of imageDataCache.values()) size += value.length;
      for (const [id, value] of imageDataCache) {
        if (size <= 48 * 1024 * 1024 && imageDataCache.size <= 256) break;
        imageDataCache.delete(id);
        size -= value.length;
      }
    }
    return data;
  })().finally(() => pendingImageFetches.delete(key));
  pendingImageFetches.set(key, request);
  return request;
}

// ================= Optical AI Engine Bridge (AMD Radeon Cloud / NVIDIA NIM / Custom) =================
export interface AiProviderPreset {
  id: AiProviderId;
  name: string;
  baseUrl: string;
  defaultModel: string;
  docsUrl: string;
  keyPlaceholder: string;
  hint: string;
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  amd_radeon_cloud: {
    id: "amd_radeon_cloud",
    name: "AMD Radeon Cloud (Token Factory)",
    baseUrl: "https://developer.amd.com.cn/radeon/api/v1",
    defaultModel: "Qwen/Qwen2.5-VL-72B-Instruct",
    docsUrl: "https://developer.amd.com.cn/radeon/tokenfactory",
    keyPlaceholder: "填入 AMD Radeon Cloud Token Factory Key",
    hint: "AMD 官方 Token Factory 接口，点击「拉取可用模型」将优先置顶支持视觉识图（VL / Vision）的模型。",
  },
  nvidia_nim: {
    id: "nvidia_nim",
    name: "NVIDIA NIM (build.nvidia.com)",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    defaultModel: "meta/llama-3.2-11b-vision-instruct",
    docsUrl: "https://build.nvidia.com/",
    keyPlaceholder: "nvapi-xxxxxxxxxxxxxxxx",
    hint: "NVIDIA NIM OpenAI 兼容接口，支持 Llama-Vision、Qwen-VL、Gemma 等多模态模型。",
  },
  custom: {
    id: "custom",
    name: "自定义 OpenAI 兼容视觉接口",
    baseUrl: "https://api.siliconflow.cn/v1",
    defaultModel: "Qwen/Qwen2.5-VL-7B-Instruct",
    docsUrl: "",
    keyPlaceholder: "sk-xxxxxxxxxxxxxxxx（本地 Ollama 可留空）",
    hint: "支持 SiliconFlow、OpenRouter、OpenAI 或本地 Ollama (http://localhost:11434/v1)。",
  },
};

export const DEFAULT_AI_CONFIG: AiConfig = {
  enabled: false,
  providerId: "amd_radeon_cloud",
  baseUrl: AI_PROVIDER_PRESETS.amd_radeon_cloud.baseUrl,
  apiKey: "",
  model: AI_PROVIDER_PRESETS.amd_radeon_cloud.defaultModel,
  autoRouteTrack: true,
  dedupEnabled: true,
  rpmLimit: 5,
  maxRetries: 3,
  fallbackBaseUrl: "",
  fallbackApiKey: "",
  fallbackModel: "",
};

export function parseApiKeys(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[\r\n,;]+/)) {
    const trimmed = part.trim();
    if (trimmed && !out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}

const AI_CONFIG_STORAGE_KEY = "rhine-optics-ai-config";

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function isLocalhostBaseUrl(baseUrl: string): boolean {
  try {
    const u = new URL(baseUrl);
    return (
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "::1"
    );
  } catch {
    return false;
  }
}

function isVisionModelId(id: string): boolean {
  return /vl|vision|omni|multimodal|gemini|gemma|gpt-4o|gpt-4\.1|claude-3|claude-4|pixtral|internvl|minicpm|glm-4v|llama-4/i.test(
    id,
  );
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {}
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  }
  throw new Error("无法从模型响应中解析合法 JSON，请重试或更换视觉模型");
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function loadAiConfig(): Promise<AiConfig> {
  if (isTauriDesktop()) {
    try {
      const cfg = await tauriInvoke<AiConfig>("ai_get_config");
      return { ...DEFAULT_AI_CONFIG, ...cfg };
    } catch {
      return { ...DEFAULT_AI_CONFIG };
    }
  }
  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (raw) {
      return {
        ...DEFAULT_AI_CONFIG,
        ...(JSON.parse(raw) as Partial<AiConfig>),
      };
    }
  } catch {}
  return { ...DEFAULT_AI_CONFIG };
}

export async function saveAiConfig(config: AiConfig): Promise<void> {
  if (isTauriDesktop()) {
    await tauriInvoke("ai_save_config", { config });
    return;
  }
  try {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {}
}

export async function listAiModels(
  baseUrl: string,
  apiKey: string,
): Promise<string[]> {
  if (isTauriDesktop()) {
    return tauriInvoke<string[]>("ai_list_models", {
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
    });
  }
  const base = normalizeBaseUrl(baseUrl);
  if (!base) throw new Error("请先填写 API Base URL");
  const keys = parseApiKeys(apiKey);
  const key = keys[0] ?? "";
  if (!key && !isLocalhostBaseUrl(base)) {
    throw new Error("请先填写 API Key 再拉取模型列表");
  }
  const headers: Record<string, string> = {};
  if (key) headers.Authorization = `Bearer ${key}`;
  const resp = await fetch(`${base}/models`, { headers });
  if (!resp.ok) {
    throw new Error(`拉取模型列表失败 (HTTP ${resp.status})`);
  }
  const payload = (await resp.json()) as { data?: Array<{ id?: string }> };
  const ids = (payload.data ?? [])
    .map((m) => m.id?.trim())
    .filter((id): id is string => Boolean(id));
  const vision = ids.filter(isVisionModelId).sort((a, b) => a.localeCompare(b));
  const other = ids
    .filter((id) => !isVisionModelId(id))
    .sort((a, b) => a.localeCompare(b));
  return [...vision, ...other];
}

let browserKeyCursor = 0;

export async function analyzeImageWithAi(
  imageDataUrl: string,
  categories: string[],
  filename: string,
  overrideConfig?: AiConfig,
): Promise<AiAnalysisResult> {
  if (isTauriDesktop()) {
    return tauriInvoke<AiAnalysisResult>("ai_analyze_image", {
      imageDataUrl,
      categories,
      filename,
      overrideConfig: overrideConfig ?? null,
    });
  }
  const cfg = overrideConfig ?? (await loadAiConfig());
  const routes: Array<{
    label: string;
    baseUrl: string;
    model: string;
    keys: string[];
  }> = [];

  const primaryBase = normalizeBaseUrl(cfg.baseUrl);
  const primaryKeys = parseApiKeys(cfg.apiKey);
  if (
    primaryBase &&
    cfg.model.trim() &&
    (primaryKeys.length > 0 || isLocalhostBaseUrl(primaryBase))
  ) {
    routes.push({
      label: "主线路",
      baseUrl: primaryBase,
      model: cfg.model.trim(),
      keys: primaryKeys.length > 0 ? primaryKeys : [""],
    });
  }

  const fbBase = normalizeBaseUrl(cfg.fallbackBaseUrl);
  const fbKeys = parseApiKeys(cfg.fallbackApiKey);
  if (
    fbBase &&
    cfg.fallbackModel.trim() &&
    (fbKeys.length > 0 || isLocalhostBaseUrl(fbBase))
  ) {
    routes.push({
      label: "备用线路",
      baseUrl: fbBase,
      model: cfg.fallbackModel.trim(),
      keys: fbKeys.length > 0 ? fbKeys : [""],
    });
  }

  if (routes.length === 0) {
    throw new Error("请先在设置中填写有效的 AI 接口地址、模型与 API Key");
  }

  const trackList = categories.join("、");
  const maxRetries = Math.max(0, Math.min(5, Math.round(cfg.maxRetries ?? 3)));
  let lastError = "AI 请求失败";

  for (const route of routes) {
    const startIdx = browserKeyCursor++ % route.keys.length;
    let keyOffset = 0;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const key = route.keys[(startIdx + keyOffset) % route.keys.length];
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (key) headers.Authorization = `Bearer ${key}`;
      try {
        const resp = await fetch(`${route.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: route.model,
            temperature: 0.2,
            max_tokens: 512,
            messages: [
              {
                role: "system",
                content: `你是「莱茵生命光学影像档案库」的图像编目专家。请观察图片内容，并严格只返回一段合法 JSON 对象，不要包含 Markdown 代码块或多余文字：title(简短中文标题<=16字), category(必须从以下原样选一个：${trackList}), tags(3-5个标签字符串数组), abstract(一句20-60字光学观测备注), ocrText(图内可见文字或空字符串)。`,
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `原始文件名：${filename}。请分析图像并输出 JSON。`,
                  },
                  { type: "image_url", image_url: { url: imageDataUrl } },
                ],
              },
            ],
          }),
        });
        if (!resp.ok) {
          lastError = `${route.label} HTTP ${resp.status}`;
          if (resp.status === 401 || resp.status === 403) {
            keyOffset++;
            if (keyOffset >= route.keys.length) break;
            continue;
          }
          if (
            resp.status === 429 ||
            resp.status === 408 ||
            (resp.status >= 500 && resp.status < 600)
          ) {
            if (attempt >= maxRetries) break;
            const retryAfterRaw = Number(resp.headers.get("retry-after"));
            const waitSec =
              Number.isFinite(retryAfterRaw) && retryAfterRaw > 0
                ? Math.min(45, Math.max(2, Math.ceil(retryAfterRaw)))
                : Math.min(30, 5 * 2 ** Math.min(attempt, 3));
            if (route.keys.length > 1) {
              keyOffset++;
              await sleepMs(1000);
            } else {
              await sleepMs(waitSec * 1000);
            }
            continue;
          }
          break;
        }
        const data = (await resp.json()) as {
          choices?: Array<{
            message?: { content?: string | Array<{ text?: string }> };
          }>;
        };
        const rawContent = data.choices?.[0]?.message?.content;
        const text =
          typeof rawContent === "string"
            ? rawContent
            : Array.isArray(rawContent)
              ? rawContent.map((p) => p.text ?? "").join("")
              : "";
        if (!text) throw new Error("模型返回内容为空");
        const parsed = extractJsonObject(text);
        const title =
          typeof parsed.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : undefined;
        const category =
          typeof parsed.category === "string" &&
          categories.includes(parsed.category.trim())
            ? parsed.category.trim()
            : undefined;
        const tags = Array.isArray(parsed.tags)
          ? parsed.tags
              .filter(
                (x): x is string =>
                  typeof x === "string" && x.trim().length > 0,
              )
              .map((s) => s.trim())
              .slice(0, 6)
          : [];
        const abstract =
          typeof parsed.abstract === "string" && parsed.abstract.trim()
            ? parsed.abstract.trim()
            : undefined;
        const ocrRaw = parsed.ocrText ?? parsed.ocr_text;
        const ocrText =
          typeof ocrRaw === "string" && ocrRaw.trim()
            ? ocrRaw.trim()
            : undefined;
        return {
          title,
          category,
          tags,
          abstract,
          ocrText,
          usedRoute: `${route.label} · ${route.model}`,
        };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < maxRetries) {
          await sleepMs(Math.min(30, 5 * 2 ** Math.min(attempt, 3)) * 1000);
          continue;
        }
        break;
      }
    }
  }
  throw new Error(
    routes.length > 1 ? `主/备线路均失败：${lastError}` : lastError,
  );
}
