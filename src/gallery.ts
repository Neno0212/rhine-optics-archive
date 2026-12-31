import { zoomControls } from "./gallery-zoom";
import { type PhotoRecord, type ColorTone } from "./album-types";
import { escapeHtml as esc } from "./html";
import { COLOR_TONES } from "./optical-analysis";
import { pasteShortcut } from "./shortcuts";
import { icon, pageHeading } from "./terminal-ui";
import "./gallery.css";

interface Catalog {
  favorites: boolean;
  query: string;
  categories: string[];
  filter: string;
}

function filtersMarkup() {
  const tones = COLOR_TONES.filter((tone) => tone.id !== "all");
  return `<details class="catalog-tools catalog-filter">
    <summary>${icon("filter")}筛选<span id="filter-count"></span></summary>
    <div class="catalog-popover">
      <div class="facet-heading" id="tone-heading"><span>01</span>光谱分布<small>SPECTRUM</small></div>
      <div class="catalog-tones" role="group" aria-labelledby="tone-heading">
        ${COLOR_TONES.map((tone) => {
          const samples = tone.id === "all" ? tones : [tone];
          return `<button data-color-filter="${tone.id}">
            <span class="tone-sample" aria-hidden="true">${samples.map((t) => `<i style="background:${t.swatch}"></i>`).join("")}</span>
            ${esc(tone.label)}${icon("check")}
          </button>`;
        }).join("")}
      </div>
      <label class="facet-heading" for="catalog-tag"><span>02</span>档案标签<small>TAGS</small></label>
      <select id="catalog-tag" aria-label="档案标签"></select>
      <button data-action="clear-facets">${icon("replay")}清除色系和标签</button>
    </div>
  </details>`;
}

function bulkBarMarkup(columns: string[]) {
  return `<div id="gallery-bulk-bar" class="gallery-bulk-bar" role="group" aria-label="批量管理" hidden>
    <div class="bulk-group">
      <strong class="bulk-count" role="status"></strong>
      <button data-bulk-action="select-all">全选当前</button>
      <button data-bulk-action="clear">取消全选</button>
    </div>
    <div class="bulk-group">
      <select id="bulk-target-cat" aria-label="目标分类">${columns.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
      <button data-bulk-action="move">移动分类</button>
    </div>
    <div class="bulk-group">
      <button data-bulk-action="fav">${icon("saved")}批量收藏</button>
      <button data-bulk-action="ai-analyze">${icon("activity")}加入 AI 队列</button>
    </div>
    <button class="bulk-danger" data-bulk-action="delete">${icon("trash")}批量删除 <span></span></button>
  </div>`;
}

export function galleryMarkup(view: Catalog) {
  const { favorites, query, categories, filter } = view;
  const title = favorites ? "收藏图像" : "相册目录";
  return `<div class="modal-backdrop">
    <section class="terminal-modal gallery-modal" role="dialog" aria-modal="true" aria-label="${title}">
      ${pageHeading(
        favorites ? "saved" : "search",
        `
        <label class="search-field">${icon("search")}<input type="search" id="archive-search" value="${esc(query)}" placeholder="搜索名称、编号或标签" aria-keyshortcuts="/ Meta+k Control+k" aria-label="搜索相册" autocomplete="off"><kbd aria-hidden="true">/</kbd></label>
        <button class="catalog-upload" data-action="upload" title="拖入图片、按 ${pasteShortcut} 贴图，或选择文件">${icon("upload")}上传</button>`,
      )}
      <div class="catalog-nav">
        <span data-pad-slot="prev"></span>
        <div class="category-filters">${categories.map((c) => `<button data-filter="${esc(c)}" class="${c === filter ? "active" : ""}" aria-pressed="${c === filter}">${esc(c)}</button>`).join("")}</div>
        <span data-pad-slot="next"></span>
        ${filtersMarkup()}
        <button id="bulk-toggle-btn" data-bulk-action="toggle">选择</button>
      </div>
      ${bulkBarMarkup(categories.slice(1))}
      <div id="search-results" class="gallery-grid"></div>
      <div class="modal-bottom">
        <div class="catalog-status">
          <span id="result-count" aria-live="polite"></span>
          <button class="catalog-manage" aria-label="相册管理" data-action="settings" title="账号、相册备份和 AI 队列">
            <span data-pad-slot="menu"></span><span><span class="manage-prefix">相册</span>管理</span><span class="manage-arrow">${icon("open")}</span>
          </button>
        </div>
        <div data-pad-hint="gallery"></div>
        ${zoomControls}
      </div>
    </section>
  </div>`;
}

export function emptyGalleryMarkup(
  view: Pick<Catalog, "favorites" | "filter" | "query">,
  hasFacets: boolean,
) {
  const { favorites, filter, query } = view;
  let heading = "没有匹配的图像档案";
  let message = "试试其他关键词、色系或重置筛选。";
  let action = "reset-search";
  let label = "重置筛选";
  if (favorites && !query && !hasFacets) {
    if (filter === "全部档案") {
      heading = "尚无收藏图像";
      message = `<span class="favorite-pointer">点击相册中图片右上角的心形图标即可收藏。</span>
        <span class="favorite-pad">在相册中选中图片，按<span data-pad-slot="north"></span>收藏。</span>`;
      action = "search";
      label = "查看全部相册";
    } else {
      heading = "此分类暂无收藏";
      message = "切换分类或查看全部收藏。";
      label = "查看全部收藏";
    }
  }
  return `<div class="empty-results">
    <span>${icon(favorites ? "saved" : "album")}</span>
    <strong>${heading}</strong><p>${message}</p>
    <button data-action="${action}">${label} ${icon("forward")}</button>
  </div>`;
}

export function syncGalleryFilters(tone: ColorTone | "all", tag: string) {
  const active = [
    tone !== "all" && COLOR_TONES.find((t) => t.id === tone)?.label,
    tag,
  ].filter(Boolean);
  const summary = document.querySelector<HTMLElement>(
    ".catalog-filter summary",
  )!;
  summary.title = ["筛选", ...active].join(" · ");
  summary.setAttribute("aria-label", summary.title);
  summary.querySelector("#filter-count")!.textContent = active.length
    ? String(active.length)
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
    ? `<span class="gallery-bulk-check">${icon("check")}</span>`
    : `<button aria-pressed="${favorite}" class="gallery-card-icon ${favorite ? "is-saved" : ""}" data-grid-fav="${id}" aria-label="${star}" title="${star}">${icon("saved")}</button>
      <button class="gallery-card-icon is-del" data-grid-del="${id}" title="删除此图像档案" aria-label="删除此图像档案">${icon("trash")}</button>`;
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
      ${status ? `<span class="gallery-ai-pill is-${r.aiStatus}"><i></i>${status}</span>` : ""}
    </div>
    <div class="gallery-card-meta"><strong title="${title}">${title}</strong><span>${id}</span></div>
  </article>`;
}
