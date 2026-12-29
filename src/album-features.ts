import { repairDuplicateIds, type IdRepair } from "./archive-ids";
import { shortcutModifier } from "./shortcuts";
import QRCode from "qrcode";
import {
  formatBytes,
  type AiConfig,
  type AiProviderId,
  type BiliAccount,
  type PhotoRecord,
} from "./album-types";
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_AI_CONFIG,
  analyzeImageWithAi,
  generateBiliQr,
  getBiliAccount,
  isTauriDesktop,
  listAiModels,
  loadAiConfig,
  logoutBili,
  openLocalDataDir,
  parseApiKeys,
  pollBiliQr,
  prepareImageForUpload,
  resolveRenderableImageUrl,
  saveAiConfig,
  saveBiliCookie,
  savePersistedAlbum,
  uploadImageAsset,
  storeOriginal,
  confirmArchiveChange,
} from "./album-bridge";
import {
  analyzeImageElement,
  findDuplicateRecord,
  loadImageFromUrl,
} from "./optical-analysis";
import {
  archiveColumns,
  nextPhotoId,
  prependPhotoRecord,
  records,
  removePhotoRecord,
  replaceAllRecords,
  updatePhotoRecord,
} from "./data";
import { escapeHtml } from "./html";

const PROXY_PREF_KEY = "rhine-optics-proxy-prefix";
const WEBP_PREF_KEY = "rhine-optics-convert-webp";

let aiConfig: AiConfig = { ...DEFAULT_AI_CONFIG };

export async function initAiConfig(): Promise<AiConfig> {
  aiConfig = await loadAiConfig();
  return aiConfig;
}

export function getAiConfig(): AiConfig {
  return aiConfig;
}

export async function setAiConfig(next: AiConfig): Promise<void> {
  aiConfig = {
    ...DEFAULT_AI_CONFIG,
    ...next,
    rpmLimit: Math.max(0, Math.min(60, Math.round(Number(next.rpmLimit) || 0))),
    maxRetries: Math.max(
      0,
      Math.min(5, Math.round(Number(next.maxRetries) || 0)),
    ),
  };
  await saveAiConfig(aiConfig);
}

function isLocalhostEndpoint(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function hasSingleRouteReady(
  baseUrl: string,
  model: string,
  apiKey: string,
): boolean {
  return Boolean(
    baseUrl.trim() &&
    model.trim() &&
    (parseApiKeys(apiKey).length > 0 || isLocalhostEndpoint(baseUrl)),
  );
}

export function hasAiEndpointReady(cfg: AiConfig = aiConfig): boolean {
  return (
    hasSingleRouteReady(cfg.baseUrl, cfg.model, cfg.apiKey) ||
    hasSingleRouteReady(
      cfg.fallbackBaseUrl,
      cfg.fallbackModel,
      cfg.fallbackApiKey,
    )
  );
}

export function isRecordAiDone(r: PhotoRecord): boolean {
  return r.aiStatus === "done" || Boolean(r.aiAnalyzed);
}

export function getPendingAiCount(): number {
  return records.filter((r) => !r.isDemo && !isRecordAiDone(r)).length;
}

export interface AiQueueSnapshot {
  running: boolean;
  queued: number;
  done: number;
  failed: number;
  activeId: string | null;
  activeTitle: string;
  cooldownSec: number;
  pendingTotal: number;
  lastUpdatedId: string | null;
}

type AiQueueListener = (snapshot: AiQueueSnapshot) => void;

const aiQueueIds: string[] = [];
const aiQueueListeners = new Set<AiQueueListener>();
let aiQueueRunning = false;
let aiQueueStopRequested = false;
let aiQueueDone = 0;
let aiQueueFailed = 0;
let aiQueueActiveId: string | null = null;
let aiQueueActiveTitle = "";
let aiQueueCooldownSec = 0;
let aiQueueLastRequestAt = 0;
let aiQueueLastUpdatedId: string | null = null;

export function getAiQueueSnapshot(): AiQueueSnapshot {
  return {
    running: aiQueueRunning,
    queued: aiQueueIds.length + (aiQueueActiveId ? 1 : 0),
    done: aiQueueDone,
    failed: aiQueueFailed,
    activeId: aiQueueActiveId,
    activeTitle: aiQueueActiveTitle,
    cooldownSec: aiQueueCooldownSec,
    pendingTotal: getPendingAiCount(),
    lastUpdatedId: aiQueueLastUpdatedId,
  };
}

export function subscribeAiQueue(listener: AiQueueListener): () => void {
  aiQueueListeners.add(listener);
  listener(getAiQueueSnapshot());
  return () => {
    aiQueueListeners.delete(listener);
  };
}

function emitAiQueueUpdate(updatedId: string | null = null) {
  aiQueueLastUpdatedId = updatedId;
  const snap = getAiQueueSnapshot();
  for (const fn of aiQueueListeners) {
    try {
      fn(snap);
    } catch {}
  }
}

export function stopAiQueue(notify?: (msg: string) => void) {
  aiQueueStopRequested = true;
  aiQueueIds.length = 0;
  aiQueueCooldownSec = 0;
  emitAiQueueUpdate();
  notify?.("已停止后台 AI 队列，已完成项已自动保存，随时可点击续跑");
}

async function waitPacedCooldown(minIntervalMs: number): Promise<boolean> {
  if (minIntervalMs <= 0 || aiQueueLastRequestAt <= 0) return true;
  const target = aiQueueLastRequestAt + minIntervalMs;
  while (!aiQueueStopRequested) {
    const remain = target - Date.now();
    if (remain <= 0) {
      aiQueueCooldownSec = 0;
      emitAiQueueUpdate();
      return true;
    }
    aiQueueCooldownSec = Math.ceil(remain / 1000);
    emitAiQueueUpdate();
    await new Promise((r) => setTimeout(r, Math.min(500, remain)));
  }
  aiQueueCooldownSec = 0;
  emitAiQueueUpdate();
  return false;
}

async function drainAiQueue(notify?: (msg: string) => void) {
  if (aiQueueRunning) return;
  aiQueueRunning = true;
  aiQueueStopRequested = false;
  aiQueueDone = 0;
  aiQueueFailed = 0;
  emitAiQueueUpdate();

  try {
    while (aiQueueIds.length > 0 && !aiQueueStopRequested) {
      const id = aiQueueIds.shift()!;
      const rec = records.find((r) => r.id === id);
      if (!rec) continue;

      const minIntervalMs =
        aiConfig.rpmLimit > 0 ? Math.ceil(60000 / aiConfig.rpmLimit) : 0;
      const shouldContinue = await waitPacedCooldown(minIntervalMs);
      if (!shouldContinue) break;

      aiQueueActiveId = rec.id;
      aiQueueActiveTitle = rec.title;
      aiQueueLastRequestAt = Date.now();
      emitAiQueueUpdate();

      const ok = await analyzeExistingRecord(rec, () => {}, true);
      if (ok) aiQueueDone++;
      else aiQueueFailed++;

      aiQueueActiveId = null;
      aiQueueActiveTitle = "";
      emitAiQueueUpdate(rec.id);
    }
  } finally {
    const stopped = aiQueueStopRequested;
    aiQueueRunning = false;
    aiQueueActiveId = null;
    aiQueueActiveTitle = "";
    aiQueueCooldownSec = 0;
    aiQueueStopRequested = false;
    emitAiQueueUpdate();
    if (!stopped && (aiQueueDone > 0 || aiQueueFailed > 0)) {
      notify?.(
        aiQueueFailed > 0
          ? `后台 AI 解析结束：成功 ${aiQueueDone} 张，失败 ${aiQueueFailed} 张（可随时点「续跑未解析」重试）`
          : `后台 AI 解析全部完成：共 ${aiQueueDone} 张`,
      );
    }
  }
}

export function enqueueAiRecords(
  recordIds: string[],
  opts?: { force?: boolean; notify?: (msg: string) => void },
): number {
  if (!hasAiEndpointReady(aiConfig)) {
    opts?.notify?.(
      `请先在设置 (${shortcutModifier},) 填入 AMD Radeon Cloud / NVIDIA NIM 或本机 Ollama 配置`,
    );
    return 0;
  }
  let added = 0;
  for (const id of recordIds) {
    const rec = records.find((r) => r.id === id);
    if (!rec) continue;
    if (!opts?.force && isRecordAiDone(rec)) continue;
    if (aiQueueActiveId === id || aiQueueIds.includes(id)) continue;
    updatePhotoRecord(id, { aiStatus: "pending", aiError: undefined });
    aiQueueIds.push(id);
    added++;
  }
  if (added > 0) {
    void savePersistedAlbum(records);
    emitAiQueueUpdate();
    const paceHint =
      aiConfig.rpmLimit > 0
        ? `（按 ${aiConfig.rpmLimit} RPM 限流排队，不阻塞看图）`
        : "（后台队列执行中）";
    opts?.notify?.(`已加入后台 AI 队列 ${added} 张${paceHint}`);
    void drainAiQueue(opts?.notify);
  } else {
    opts?.notify?.("所选图像均已完成 AI 解析");
  }
  return added;
}

export function resumeUnanalyzedRecords(notify: (msg: string) => void): number {
  const targets = records
    .filter((r) => !r.isDemo && !isRecordAiDone(r))
    .map((r) => r.id);
  if (targets.length === 0) {
    notify("所有个人影像都已完成 AI 解析，无需续跑");
    return 0;
  }
  return enqueueAiRecords(targets, { force: false, notify });
}

export function getProxyPrefix(): string {
  try {
    return (
      localStorage.getItem(PROXY_PREF_KEY) ?? "https://images.weserv.nl/?url="
    );
  } catch {
    return "https://images.weserv.nl/?url=";
  }
}

export function setProxyPrefix(val: string) {
  try {
    localStorage.setItem(PROXY_PREF_KEY, val.trim());
  } catch {}
}

export function getConvertWebp(): boolean {
  try {
    return localStorage.getItem(WEBP_PREF_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setConvertWebp(enabled: boolean) {
  try {
    localStorage.setItem(WEBP_PREF_KEY, String(enabled));
  } catch {}
}

export function formatProxyUrl(url: string): string {
  if (url.startsWith("data:")) return url;
  const prefix = getProxyPrefix().trim();
  if (!prefix) return url;
  if (prefix.includes("weserv.nl")) {
    return `${prefix}${encodeURIComponent(url.replace(/^https?:\/\//, ""))}`;
  }
  return `${prefix}${encodeURIComponent(url)}`;
}

export function buildLinkFormats(r: PhotoRecord) {
  const raw = r.source;
  const md = `![${r.title}](${raw})`;
  const html = `<img src="${raw}" alt="${escapeHtml(r.title)}" referrerpolicy="no-referrer" />`;
  const proxy = formatProxyUrl(raw);
  return { raw, md, html, proxy };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (isTauriDesktop()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke("copy_text", { text }).then(
      () => true,
      () => false,
    );
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    return true;
  } catch {
    return false;
  }
}

export function formatNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export async function ingestUploadedFiles(
  files: FileList | File[],
  category: string,
  notify: (msg: string) => void,
  onPrepend?: () => void,
): Promise<PhotoRecord[]> {
  const imageFiles = Array.from(files).filter((f) =>
    f.type.startsWith("image/"),
  );
  if (imageFiles.length === 0) {
    notify("未检测到图片文件（支持 PNG / JPG / WebP / GIF）");
    return [];
  }
  const uploadToBili = (await getBiliAccount()).loggedIn;
  const convertWebp = getConvertWebp() && (uploadToBili || !isTauriDesktop());
  const shouldQueueAi = aiConfig.enabled && hasAiEndpointReady(aiConfig);
  const added: PhotoRecord[] = [];
  const uploaded: string[] = [];
  for (const file of imageFiles) {
    notify(`正在归档 ${file.name}…`);
    try {
      const prepared = await prepareImageForUpload(file, convertWebp);
      if (aiConfig.dedupEnabled && prepared.dhash) {
        const dup = findDuplicateRecord(prepared.dhash, records);
        if (dup) {
          const copied =
            /^https?:/.test(dup.source) && (await copyToClipboard(dup.source));
          notify(
            `检测到重复图片：与「${dup.title}」(${dup.id}) 高度相似，已跳过上传${copied ? "并复制原直链" : ""}`,
          );
          continue;
        }
      }
      const res = await uploadImageAsset(file, prepared, uploadToBili);
      const id = nextPhotoId();
      const baseTitle = file.name.replace(/\.[^.]+$/, "") || id;
      const record: PhotoRecord = {
        id,
        title: baseTitle,
        en: file.name.toUpperCase(),
        department:
          res.provider === "bilibili"
            ? "B站图床 · BFS CDN"
            : "本机私密库（未登录B站）",
        category: archiveColumns.includes(category)
          ? category
          : archiveColumns[0],
        date: formatNow(),
        lead: `${res.width} × ${res.height} · ${formatBytes(res.sizeBytes)}`,
        clearance: res.format,
        abstract:
          res.provider === "bilibili"
            ? "已上传至 B 站图床并写入本机私密相册索引。"
            : "当前未登录 B 站，已先保存在本机私密相册。登录 B 站后新上传将自动获取云端外链。",
        findings: [
          `存储方式：${res.provider === "bilibili" ? "Bilibili BFS 云端图床" : "本机 IndexedDB / 应用目录"}`,
          `原始文件名：${file.name}`,
          `尺寸：${res.width} × ${res.height} (${formatBytes(res.sizeBytes)})`,
        ],
        source: res.url,
        width: res.width,
        height: res.height,
        sizeBytes: res.sizeBytes,
        format: res.format,
        tags: [res.provider === "bilibili" ? "B站图床" : "本机", res.format],
        isDemo: false,
        dhash: prepared.dhash,
        palette: prepared.palette,
        colorTone: prepared.colorTone,
        aiStatus: shouldQueueAi ? "pending" : undefined,
      };
      prependPhotoRecord(record);
      onPrepend?.();
      added.push(record);
      if (res.provider === "bilibili") uploaded.push(res.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      notify(`上传失败：${msg}`);
    }
  }
  if (added.length > 0) {
    await savePersistedAlbum(records);
    const copied = uploaded.length > 0 && (await copyToClipboard(uploaded[0]));
    const aiNote = shouldQueueAi
      ? ` · 后台按 ${aiConfig.rpmLimit || "不限"} RPM 排队解析`
      : "";
    const local = added.length - uploaded.length;
    const summary = [
      local && `已归档 ${local} 张至本机相册`,
      uploaded.length &&
        `已上传 ${uploaded.length} 张至 B 站图床${copied ? "，已复制直链" : "，复制失败"}`,
      added.length < imageFiles.length &&
        `跳过或失败 ${imageFiles.length - added.length} 张`,
    ].filter(Boolean);
    notify(summary.join(" · ") + aiNote);
    if (shouldQueueAi) {
      enqueueAiRecords(
        added.map((r) => r.id),
        { force: true },
      );
    } else {
      emitAiQueueUpdate();
    }
  }
  return added;
}

export async function analyzeExistingRecord(
  record: PhotoRecord,
  notify: (msg: string) => void,
  silentMode = false,
): Promise<boolean> {
  try {
    const resolvedUrl = await resolveRenderableImageUrl(record.source);
    const img = await loadImageFromUrl(resolvedUrl);
    const optical = analyzeImageElement(img);
    const prevCategory = record.category;

    if (!hasAiEndpointReady(aiConfig)) {
      updatePhotoRecord(record.id, {
        dhash: optical.dhash,
        palette: optical.palette,
        colorTone: optical.colorTone,
      });
      await savePersistedAlbum(records);
      if (!silentMode) {
        notify(
          `已提取本地光谱与指纹；在设置 (${shortcutModifier},) 填入 AMD Radeon Cloud / AI Key 后可自动打标与分轨`,
        );
      }
      return true;
    }

    if (!silentMode) {
      notify(`正在解析「${record.title}」（含自动退避重试与备线兜底）…`);
    }
    const aiRes = await analyzeImageWithAi(
      optical.visionDataUrl,
      archiveColumns,
      record.en || record.title,
      aiConfig,
    );
    const nextCategory =
      aiConfig.autoRouteTrack &&
      aiRes.category &&
      archiveColumns.includes(aiRes.category)
        ? aiRes.category
        : record.category;
    const baseFindings = (record.findings ?? []).filter(
      (f) => !f.startsWith("AI 光学分轨："),
    );
    const routeTag = aiRes.usedRoute ? ` [${aiRes.usedRoute}]` : "";
    const nextFindings = [
      ...baseFindings,
      `AI 光学分轨：${nextCategory}${aiRes.tags.length ? ` · ${aiRes.tags.join(" / ")}` : ""}${routeTag}`,
    ];
    const nextTags = Array.from(
      new Set([...(record.tags ?? []), ...aiRes.tags]),
    );
    updatePhotoRecord(record.id, {
      dhash: optical.dhash,
      palette: optical.palette,
      colorTone: optical.colorTone,
      ...(aiRes.title && aiRes.title !== record.title
        ? { title: aiRes.title }
        : {}),
      abstract: aiRes.abstract ?? record.abstract,
      ocrText: aiRes.ocrText ?? record.ocrText,
      tags: nextTags,
      category: nextCategory,
      findings: nextFindings,
      aiAnalyzed: true,
      aiStatus: "done",
      aiError: undefined,
    });
    await savePersistedAlbum(records);
    if (!silentMode) {
      notify(
        nextCategory !== prevCategory
          ? `AI 解析完成：已归入「${nextCategory}」轨道${routeTag}`
          : `AI 解析完成：已更新「${record.title}」标签与备注${routeTag}`,
      );
    }
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updatePhotoRecord(record.id, {
      aiStatus: "failed",
      aiError: msg.slice(0, 180),
    });
    await savePersistedAlbum(records);
    if (!silentMode) {
      notify(`光学解析失败（已记录断点，可稍后重试）：${msg}`);
    }
    return false;
  }
}

export async function exportAlbumBackup(notify: (msg: string) => void) {
  const portable = records.map((r) => ({ ...r }));
  try {
    for (const r of portable) {
      if (r.source.startsWith("vault:"))
        r.source = await resolveRenderableImageUrl(r.source);
    }
  } catch {
    notify("备份中止 · 无法读取本机原图");
    return;
  }
  const payload = JSON.stringify(
    {
      app: "Rhine Optics Archive",
      version: 1,
      exportedAt: new Date().toISOString(),
      records: portable,
    },
    null,
    2,
  );
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rhine-optics-album-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(`已导出 ${records.length} 条相册备份 JSON`);
}

export async function importAlbumBackup(
  file: File,
  notify: (msg: string) => void,
  onReload: (repairs: IdRepair[]) => void,
) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const list: PhotoRecord[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.records)
        ? parsed.records
        : [];
    if (list.length === 0) {
      notify("备份文件中未找到有效相册记录");
      return;
    }
    if (
      list.some(
        (r) => typeof r?.id !== "string" || !r.id || typeof r.source !== "string" || !r.source || !r.title || !Array.isArray(r.findings),
      )
    ) {
      notify("档案编号无效或记录不完整");
      return;
    }
    const repairs = repairDuplicateIds(list);
    const note = repairs.length ? `检测到 ${repairs.length} 条重号记录，将分配新编号并保留所有图片。` : "";
    if (!(await confirmArchiveChange(note + "导入将替换当前档案目录，是否继续？")))
      return;
    if (isTauriDesktop()) {
      for (const r of list) {
        if (!r.isDemo && r.source.startsWith("data:image/")) {
          const blob = await (await fetch(r.source)).blob();
          r.source = await storeOriginal(blob);
        }
      }
    }
    await savePersistedAlbum(list);
    replaceAllRecords(list);
    emitAiQueueUpdate();
    onReload(repairs);
    notify(`已成功导入 ${list.length} 条影像档案`);
  } catch (error) {
    notify("导入失败 · " + String(error));
  }
}

export function renderBiliSettingsMarkup(account: BiliAccount): string {
  const desktop = isTauriDesktop();
  const statusLine = account.loggedIn
    ? `已登录：<strong>${escapeHtml(account.uname || "B站用户")}</strong> (UID: ${escapeHtml(account.uid || "—")})`
    : desktop
      ? "尚未登录 B 站账号 · 扫码登录后上传即可自动获取 B 站图床直链"
      : "当前为网页预览模式 · 打包成桌面客户端后可在此直接扫码登录 B 站";

  return `
    <div class="bili-settings-box" id="bili-settings-box">
      <div class="bili-auth-grid">
        <div class="bili-qr-frame" id="bili-qr-frame">
          <span>${account.loggedIn ? "已授权<br/>B 站图床" : "点击右侧<br/>生成二维码"}</span>
        </div>
        <div>
          <div style="font-size:11px;letter-spacing:0.08em;color:#805600;font-family:ui-monospace,monospace;">BILIBILI IMAGE HOST // B 站图床账号</div>
          <div style="font-size:14px;margin:4px 0 6px;">${statusLine}</div>
          <div id="bili-qr-status" style="font-size:12px;opacity:0.78;">凭证与相册索引独立保存在本机 Application Support 目录，卸载重装或升级新版本均会自动保留数据。</div>
          <div class="bili-btn-row">
            <button type="button" class="primary" data-bili-action="start-qr">${account.loggedIn ? "重新扫码切换账号" : "生成 B 站扫码二维码"}</button>
            ${account.loggedIn ? '<button type="button" class="secondary" data-bili-action="logout">退出登录</button>' : ""}
            <button type="button" class="secondary" data-bili-action="export-backup">导出相册备份</button>
            <button type="button" class="secondary" data-bili-action="import-backup">导入备份</button>
            ${desktop ? '<button type="button" class="secondary" data-bili-action="open-data-dir">打开本机数据目录</button>' : ""}
          </div>
        </div>
      </div>

      <details class="bili-cookie-details">
        <summary>高级选项：手动填写 Cookie 或外部防盗链代理前缀</summary>
        <div class="bili-cookie-form">
          <input id="bili-input-sessdata" type="password" placeholder="SESSDATA（可选手动填入）" />
          <input id="bili-input-jct" type="text" placeholder="bili_jct（CSRF Token，可选手动填入）" />
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="primary" data-bili-action="save-cookie" style="padding:5px 12px;font-size:12px;background:#222a25;color:#f8f7ee;border:1px solid #222a25;cursor:pointer;">保存 Cookie</button>
            <label style="display:flex;align-items:center;gap:6px;margin-left:auto;cursor:pointer;">
              <input id="bili-opt-webp" type="checkbox" ${getConvertWebp() ? "checked" : ""} />
              <span>上传前自动转 WebP 压缩</span>
            </label>
          </div>
          <div style="margin-top:4px;">
            <div style="font-size:11px;opacity:0.75;margin-bottom:4px;">外部网页防盗链代理前缀（软件内看图已由 Rust 原生防 403，此项用于复制代理链接给外部博客）：</div>
            <input id="bili-input-proxy" type="text" value="${escapeHtml(getProxyPrefix())}" placeholder="https://images.weserv.nl/?url=" />
          </div>
        </div>
      </details>
    </div>
  `;
}

export function renderColumnSettingsMarkup(): string {
  return `
    <div class="column-settings-box" id="column-settings-box">
      <div class="column-settings-head">
        <div>
          <div style="font-size:11px;letter-spacing:0.08em;color:#805600;font-family:ui-monospace,monospace;">ALBUM CATEGORIES // 自定义相册分类</div>
          <div style="font-size:12px;opacity:0.75;margin-top:3px;">可自由重命名 5 个相册列（例如：表情包、插画、旅行、参考图），已有图片会自动同步归属。</div>
        </div>
      </div>
      <div class="column-settings-grid">
        ${archiveColumns
          .map(
            (name, i) =>
              `<label><span>0${i + 1}</span><input type="text" maxlength="16" data-col-input="${i}" value="${escapeHtml(name)}" /></label>`,
          )
          .join("")}
      </div>
      <div class="bili-btn-row">
        <button type="button" class="primary" data-col-action="save">保存分类名称</button>
        <button type="button" class="secondary" data-col-action="reset">恢复默认分类</button>
      </div>
    </div>
  `;
}

export function renderAiSettingsMarkup(
  cfg: AiConfig,
  models: string[],
): string {
  const providerId: AiProviderId =
    cfg.providerId in AI_PROVIDER_PRESETS ? cfg.providerId : "amd_radeon_cloud";
  const preset = AI_PROVIDER_PRESETS[providerId];
  const keyCount = parseApiKeys(cfg.apiKey).length;
  const hasFallback = Boolean(
    cfg.fallbackBaseUrl.trim() && cfg.fallbackModel.trim(),
  );
  const datalistOptions = models
    .map((id) => `<option value="${escapeHtml(id)}"></option>`)
    .join("");
  const quickSelect =
    models.length > 0
      ? `<select id="ai-select-model" aria-label="从已拉取列表选择模型">
          <option value="">已拉取 ${models.length} 个模型（点击快选，VL 视觉模型已置顶）</option>
          ${models
            .map(
              (id) =>
                `<option value="${escapeHtml(id)}" ${id === cfg.model ? "selected" : ""}>${escapeHtml(id)}</option>`,
            )
            .join("")}
        </select>`
      : "";

  return `
    <div class="ai-settings-box" id="ai-settings-box">
      <div class="ai-settings-head">
        <div>
          <div style="font-size:11px;letter-spacing:0.08em;color:#805600;font-family:ui-monospace,monospace;">OPTICAL AI ENGINE // 视觉 AI · 防限流队列与备线兜底</div>
          <div style="font-size:12px;opacity:0.78;margin-top:3px;">针对低 RPM 接口内置后台匀速队列、<code>429</code> 指数退避重试、多 Key 轮询与备用线路自动切换；Key 仅以 <code>0600</code> 权限保存在本机。</div>
        </div>
      </div>

      <div class="ai-settings-grid">
        <label>
          <span>服务商预设 / PROVIDER</span>
          <select id="ai-select-provider">
            ${(Object.keys(AI_PROVIDER_PRESETS) as AiProviderId[])
              .map(
                (id) =>
                  `<option value="${id}" ${id === providerId ? "selected" : ""}>${escapeHtml(AI_PROVIDER_PRESETS[id].name)}</option>`,
              )
              .join("")}
          </select>
        </label>
        <label>
          <span>接口地址 / BASE URL</span>
          <input id="ai-input-base-url" type="text" value="${escapeHtml(cfg.baseUrl)}" placeholder="${escapeHtml(preset.baseUrl)}" />
        </label>
        <label>
          <span>视觉模型 / VISION MODEL</span>
          <input id="ai-input-model" type="text" list="ai-model-datalist" value="${escapeHtml(cfg.model)}" placeholder="${escapeHtml(preset.defaultModel)}" />
          <datalist id="ai-model-datalist">${datalistOptions}</datalist>
        </label>
        <div class="ai-rate-pair">
          <label>
            <span>限流速率 / RPM (0=不限)</span>
            <input id="ai-input-rpm" type="number" min="0" max="60" value="${cfg.rpmLimit}" />
          </label>
          <label>
            <span>429 退避重试 / RETRIES</span>
            <input id="ai-input-retries" type="number" min="0" max="5" value="${cfg.maxRetries}" />
          </label>
        </div>
        <label class="ai-span-full">
          <span>API KEY 池（每行一个自动轮询防限流${keyCount > 1 ? ` · 当前 ${keyCount} 个 Key` : ""} · 本地 Ollama 可留空）</span>
          <textarea id="ai-input-api-key" rows="2" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(preset.keyPlaceholder)}（可换行填入多个 Key 自动轮询）">${escapeHtml(cfg.apiKey)}</textarea>
        </label>
      </div>

      ${quickSelect ? `<div class="ai-model-quick">${quickSelect}</div>` : ""}

      <details class="ai-fallback-details" ${hasFallback ? "open" : ""}>
        <summary>备用线路自动兜底（主接口撞限流 / 断连时无缝切换）${hasFallback ? " · 已配置" : ""}</summary>
        <div class="ai-fallback-body">
          <div class="ai-fallback-presets">
            <span>快捷填入：</span>
            <button type="button" data-ai-fallback-preset="nvidia_nim">NVIDIA NIM</button>
            <button type="button" data-ai-fallback-preset="ollama">本机 Ollama (零限流)</button>
            <button type="button" data-ai-fallback-preset="clear">清空备线</button>
          </div>
          <div class="ai-settings-grid" style="margin-top:8px;">
            <label>
              <span>备用 BASE URL</span>
              <input id="ai-input-fallback-url" type="text" value="${escapeHtml(cfg.fallbackBaseUrl)}" placeholder="https://integrate.api.nvidia.com/v1 或 http://localhost:11434/v1" />
            </label>
            <label>
              <span>备用视觉模型 / MODEL</span>
              <input id="ai-input-fallback-model" type="text" value="${escapeHtml(cfg.fallbackModel)}" placeholder="meta/llama-3.2-11b-vision-instruct 或 qwen2.5vl:7b" />
            </label>
            <label class="ai-span-full">
              <span>备用 API KEY（支持逗号分隔多 Key · 本地 Ollama 留空即可）</span>
              <input id="ai-input-fallback-key" type="password" value="${escapeHtml(cfg.fallbackApiKey)}" placeholder="nvapi-... 或留空（本地 Ollama）" />
            </label>
          </div>
        </div>
      </details>

      <div class="ai-check-row">
        <label><input id="ai-opt-enabled" type="checkbox" ${cfg.enabled ? "checked" : ""} /><span>上传后自动加入后台 AI 队列</span></label>
        <label><input id="ai-opt-route" type="checkbox" ${cfg.autoRouteTrack ? "checked" : ""} /><span>按识别内容自动归入对应 3D 轨道</span></label>
        <label><input id="ai-opt-dedup" type="checkbox" ${cfg.dedupEnabled ? "checked" : ""} /><span>上传前本地 dHash 指纹去重</span></label>
      </div>

      <div class="bili-btn-row">
        <button type="button" class="primary" data-ai-action="save">保存 AI 配置</button>
        <button type="button" class="secondary" data-ai-action="fetch-models">拉取可用模型</button>
        <button type="button" class="secondary" data-ai-action="test">测试连通性</button>
      </div>
      <div id="ai-settings-status" class="ai-status-line">${escapeHtml(preset.hint)}</div>
    </div>
  `;
}

let qrPollTimer: ReturnType<typeof setInterval> | null = null;

export function stopQrPolling() {
  if (qrPollTimer) {
    clearInterval(qrPollTimer);
    qrPollTimer = null;
  }
}

export async function startBiliQrFlow(
  notify: (msg: string) => void,
  onAccountChange: (account: BiliAccount) => void,
) {
  stopQrPolling();
  const frame = document.getElementById("bili-qr-frame");
  const statusEl = document.getElementById("bili-qr-status");
  if (!frame || !statusEl) return;

  if (!isTauriDesktop()) {
    statusEl.textContent =
      "浏览器预览模式下受跨域限制无法直接拉取 B 站二维码；在桌面客户端中点击即可直接扫码登录！";
    notify("请在桌面客户端中使用 B 站扫码登录");
    return;
  }

  statusEl.textContent = "正在请求 B 站官方登录二维码…";
  try {
    const { url, qrcodeKey } = await generateBiliQr();
    const dataUrl = await QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      color: { dark: "#171c19", light: "#ffffff" },
    });
    frame.innerHTML = `<img src="${dataUrl}" alt="B站扫码登录二维码" />`;
    statusEl.textContent = "请打开手机 B 站 App 扫一扫确认登录…";

    qrPollTimer = setInterval(async () => {
      if (!document.getElementById("bili-qr-frame")) {
        stopQrPolling();
        return;
      }
      try {
        const res = await pollBiliQr(qrcodeKey);
        const s = document.getElementById("bili-qr-status");
        if (s) s.textContent = res.message;
        if (res.status === "confirmed" && res.account) {
          stopQrPolling();
          onAccountChange(res.account);
          notify(`B 站登录成功：${res.account.uname || "已连接"}`);
        } else if (res.status === "expired" || res.status === "error") {
          stopQrPolling();
        }
      } catch {
        stopQrPolling();
      }
    }, 2200);
  } catch (err) {
    statusEl.textContent = `获取二维码失败：${err instanceof Error ? err.message : String(err)}`;
  }
}

let thumbObserver: IntersectionObserver | undefined;
export function stopThumbnails() {
  thumbObserver?.disconnect();
  thumbObserver = undefined;
}

export function hydrateGalleryThumbnails(container: HTMLElement) {
  stopThumbnails();
  const pending: HTMLImageElement[] = [];
  let active = 0;
  const pump = () => {
    while (active < 4 && pending.length && observer === thumbObserver) {
      const img = pending.shift()!;
      if (!img.isConnected) continue;
      active++;
      void resolveRenderableImageUrl(img.dataset.photoSrc!, true)
        .then((url) => {
          if (img.isConnected) img.src = url;
        })
        .catch(() => {
          img.alt = "本机图片不可用";
        })
        .finally(() => {
          active--;
          pump();
        });
    }
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        pending.push(entry.target as HTMLImageElement);
      }
      pump();
    },
    { root: container, rootMargin: "360px 0px" },
  );
  thumbObserver = observer;
  container
    .querySelectorAll<HTMLImageElement>("img[data-photo-src]")
    .forEach((img) => {
      if (img.dataset.photoSrc !== img.src) observer.observe(img);
    });
}

export {
  AI_PROVIDER_PRESETS,
  getBiliAccount,
  listAiModels,
  loadAiConfig,
  logoutBili,
  openLocalDataDir,
  parseApiKeys,
  saveAiConfig,
  saveBiliCookie,
  removePhotoRecord,
  updatePhotoRecord,
  savePersistedAlbum,
};
