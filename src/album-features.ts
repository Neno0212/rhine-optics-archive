import QRCode from "qrcode";
import {
  ALBUM_COLUMNS,
  formatBytes,
  type BiliAccount,
  type PhotoRecord,
} from "./album-types";
import {
  generateBiliQr,
  getBiliAccount,
  isTauriDesktop,
  logoutBili,
  openLocalDataDir,
  pollBiliQr,
  resolveRenderableImageUrl,
  saveBiliCookie,
  savePersistedAlbum,
  uploadImageAsset,
} from "./album-bridge";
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
): Promise<PhotoRecord[]> {
  const imageFiles = Array.from(files).filter((f) =>
    f.type.startsWith("image/"),
  );
  if (imageFiles.length === 0) {
    notify("未检测到图片文件（支持 PNG / JPG / WebP / GIF）");
    return [];
  }
  const convertWebp = getConvertWebp();
  const added: PhotoRecord[] = [];
  for (const file of imageFiles) {
    notify(`正在归档 ${file.name}…`);
    try {
      const res = await uploadImageAsset(file, convertWebp);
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
      };
      prependPhotoRecord(record);
      added.push(record);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      notify(`上传失败：${msg}`);
    }
  }
  if (added.length > 0) {
    await savePersistedAlbum(records);
    await copyToClipboard(added[0].source);
    notify(
      added[0].department.includes("B站")
        ? `已上传 ${added.length} 张至 B 站图床，并自动复制直链`
        : `已归档 ${added.length} 张至本机相册（登录 B 站后可上传云端外链）`,
    );
  }
  return added;
}

export function exportAlbumBackup(notify: (msg: string) => void) {
  const payload = JSON.stringify(
    {
      app: "Rhine Optics Archive",
      version: 1,
      exportedAt: new Date().toISOString(),
      records,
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
  onReload: () => void,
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
    replaceAllRecords(list);
    await savePersistedAlbum(records);
    onReload();
    notify(`已成功导入 ${list.length} 条影像档案`);
  } catch {
    notify("导入失败：JSON 格式无效");
  }
}

export function renderBiliSettingsMarkup(account: BiliAccount): string {
  const desktop = isTauriDesktop();
  const statusLine = account.loggedIn
    ? `已登录：<strong>${escapeHtml(account.uname || "B站用户")}</strong> (UID: ${escapeHtml(account.uid || "—")})`
    : desktop
      ? "尚未登录 B 站账号 · 扫码登录后上传即可自动获取 B 站图床直链"
      : "当前为网页预览模式 · 打包成 macOS 客户端后可在此直接扫码登录 B 站";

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
            ${desktop ? '<button type="button" class="secondary" data-bili-action="open-data-dir">在 Finder 中查看数据目录</button>' : ""}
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
      "浏览器预览模式下受跨域限制无法直接拉取 B 站二维码；在 macOS .dmg 客户端中点击即可直接扫码登录！";
    notify("请在 macOS 客户端中使用 B 站扫码登录");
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

export async function hydrateGalleryThumbnails(container: HTMLElement) {
  const imgs = Array.from(
    container.querySelectorAll<HTMLImageElement>("img[data-photo-src]"),
  );
  const concurrency = 6;
  let cursor = 0;
  const worker = async () => {
    while (cursor < imgs.length) {
      const img = imgs[cursor++];
      const raw = img.dataset.photoSrc;
      if (!raw || img.src === raw) continue;
      const resolved = await resolveRenderableImageUrl(raw);
      if (img.isConnected) img.src = resolved;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, imgs.length) }, () => worker()),
  );
}

export {
  getBiliAccount,
  logoutBili,
  openLocalDataDir,
  saveBiliCookie,
  removePhotoRecord,
  updatePhotoRecord,
  savePersistedAlbum,
};
