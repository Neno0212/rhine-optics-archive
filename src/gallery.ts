import { zoomControls } from "./gallery-zoom";
import { type PhotoRecord, type ColorTone } from "./album-types";
import { escapeHtml as esc } from "./html";
import { COLOR_TONES } from "./optical-analysis";
import { pasteShortcut } from "./shortcuts";
import { labelMarkSvg } from "./brand";
import "./gallery.css";

interface Catalog {
  favorites: boolean;
  linked: boolean;
  query: string;
  categories: string[];
  filter: string;
  aiButton: string;
}

export function galleryMarkup(view: Catalog) {
  const { favorites, linked, query, categories, filter, aiButton } = view;
  const title = favorites ? "收藏图像" : "相册目录";
  return `<div class="modal-backdrop">
    <section class="terminal-modal gallery-modal" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="catalog-heading">
        <div class="catalog-title">
          <div aria-hidden="true">${labelMarkSvg} RHINE OPTICS <i></i> ARCHIVE</div>
          <h2>${favorites ? "SAVED PHOTOS" : "VISUAL CATALOG"}<small>${title}</small></h2>
        </div>
        <label class="search-field"><span></span><input type="search" id="archive-search" value="${esc(query)}" placeholder="名称、编号、标签或正文" aria-label="搜索相册" autocomplete="off"></label>
        <button class="catalog-upload" data-action="upload" title="拖入图片、按 ${pasteShortcut} 贴图，或选择文件"><b>＋</b> 上传</button>
        <details class="catalog-tools">
          <summary aria-label="相册工具" title="相册工具"><svg width="17" height="17" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 3h14v3H2zM3.5 6v9h11V6M7 9.5h4"/></svg><span>工具</span></summary>
          <div class="catalog-popover">
            <button data-action="settings">${linked ? "管理 B 站账号" : "登录 B 站"} ↗</button>
            <button data-bili-action="export-backup">导出相册备份</button>
            <button data-bili-action="import-backup">导入相册备份</button>
            ${aiButton}
          </div>
        </details>
        <button class="catalog-close" data-action="close-modal" aria-label="关闭窗口" title="关闭 (Esc)">×</button>
      </div>
      <div class="catalog-nav">
        <div class="category-filters">${categories.map((c) => `<button data-filter="${esc(c)}" class="${c === filter ? "active" : ""}" aria-pressed="${c === filter}">${esc(c)}</button>`).join("")}</div>
        <details class="catalog-tools catalog-filter">
          <summary><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M1 5h5m3 0h6M1 11h8m3 0h3"/><circle cx="7.5" cy="5" r="1.5"/><circle cx="10.5" cy="11" r="1.5"/></svg>筛选<span id="filter-count"></span></summary>
          <div class="catalog-popover">
            <b>光谱分布</b>
            <div class="catalog-tones">${COLOR_TONES.map((t) => `<button data-color-filter="${t.id}"><i style="background:${t.swatch}"></i>${esc(t.label)}</button>`).join("")}</div>
            <label>标签<select id="catalog-tag"></select></label>
            <button data-action="clear-facets">清除色系和标签</button>
          </div>
        </details>
        <button id="bulk-toggle-btn" data-bulk-action="toggle">选择</button>
      </div>
      <div id="gallery-bulk-bar" class="gallery-bulk-bar" hidden></div>
      <div id="search-results" class="gallery-grid"></div>
      <div class="modal-bottom"><span id="result-count" aria-live="polite"></span><span>${linked ? "BILIBILI LINKED" : "LOCAL VAULT"} <i>◆</i> ${pasteShortcut} 贴图</span>${zoomControls}</div>
    </section>
  </div>`;
}

export function syncGalleryFilters(tone: ColorTone | "all", tag: string) {
  const count = Number(tone !== "all") + Number(!!tag);
  document.querySelector("#filter-count")!.textContent = count
    ? String(count)
    : "";
  document.querySelectorAll<HTMLElement>("[data-color-filter]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.colorFilter === tone));
  });
  const tags = document.querySelector<HTMLSelectElement>("#catalog-tag")!;
  tags.value = tag;
}

export function galleryCard(
  r: PhotoRecord,
  index: number,
  favorite: boolean,
  selected: boolean,
  bulk: boolean,
) {
  const id = esc(r.id);
  const title = esc(r.title);
  const star = favorite ? "取消收藏" : "收藏图像";
  const controls = bulk
    ? `<span class="gallery-bulk-check">${selected ? "✓" : ""}</span>`
    : `<button class="gallery-card-icon ${favorite ? "is-saved" : ""}" data-grid-fav="${id}" aria-label="${star}" title="${star}">${favorite ? "★" : "☆"}</button>
      <button class="gallery-card-icon is-del" data-grid-del="${id}" title="删除此图像档案" aria-label="删除此图像档案">×</button>`;
  const status =
    r.aiStatus === "failed"
      ? "AI 待重试"
      : r.aiStatus === "pending"
        ? "AI 队列中"
        : "";
  const canCopy = !bulk && /^https?:\/\//i.test(r.source);
  return `<article class="gallery-card ${bulk && selected ? "bulk-selected" : ""}" data-result="${index}" data-record-id="${id}">
    <div class="gallery-thumb-wrap">
      <button class="catalog-photo" aria-label="${bulk ? "选择" : "查看"} ${title}" ${bulk ? `aria-pressed="${selected}"` : ""}>
        <img data-photo-src="${esc(r.source)}" ${r.source.startsWith("data:") ? `src="${esc(r.source)}"` : ""} alt="${title}" loading="lazy">
      </button>
      <div class="gallery-card-actions">${controls}</div>
      ${canCopy ? `<button class="gallery-card-copy" data-grid-copy="${index}">复制直链</button>` : ""}
      ${status ? `<span class="gallery-ai-pill is-${r.aiStatus}">${status}</span>` : ""}
    </div>
    <div class="gallery-card-meta"><strong title="${title}">${title}</strong><span>${id}</span></div>
  </article>`;
}
