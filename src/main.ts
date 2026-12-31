import { bindGalleryZoom } from "./gallery-zoom";
import { carryFavorites, printedNumber, type IdRepair } from "./archive-ids";
import { version as appVersion } from "../package.json";
import { isWindows, pasteShortcut, shortcutModifier } from "./shortcuts";
import { createRollingClock } from "./rolling-clock";
import { filmEnabled } from "./film-enabled";
import { InspectionOverlay } from "./inspection-overlay";
import { DocumentDecryption } from "./document-decryption";
import "./document-decryption.css";
import "./decryption.css";
import { escapeHtml } from "./html";
import {
  normalizeQuality,
  qualityPresets,
  type QualityPreset,
  type RenderQuality,
} from "./render-quality";
import { qualityMarkup, syncQualityUI } from "./quality-settings";
import { superPerformanceQuality, wallpaperQuality } from "./wallpaper-quality";
import "@kitlangton/rolling-number/styles.css";
import "./style.css";
import "./quality-settings.css";
import "./responsive.css";
import { viewportLayout, openingLayout } from "./viewport-layout";
import { assetUrl } from "./asset-url";
import { initPwa, pwaSettingsMarkup } from "./pwa";
import {
  createRollingNumber,
  createRollingText,
} from "@kitlangton/rolling-number";
import { ArchiveScene } from "./scene";
import { ModelViewer } from "./model-viewer";
import { ContentTransition, SurfaceTransition } from "./ui-transitions";
import { BootSequence } from "./boot";
import { loadBootWebfonts } from "./boot-lettering";
import { wrap, type ArchiveNavigation } from "./archive-loop";
import { fileTickWindow } from "./file-ticks";
import {
  records,
  categories,
  archiveColumns,
  columnFiles,
  fileLocation,
} from "./data";
import { TerminalAudio } from "./audio";
import { audioSettingsMarkup } from "./audio-settings";
import {
  createMotionPreferences,
  fullMotion,
  motionEnabled,
  motionPresetFor,
  motionSettingsMarkup,
  motionSummary,
  reducedMotion,
  type MotionKey,
  type MotionPreset,
  type StoredMotion,
} from "./motion-preferences";
import { StartupGate } from "./startup";
import {
  isWallpaper,
  wallpaperHost,
  wallpaperFrame,
  type WallpaperProperties,
} from "./wallpaper";
import "./startup.css";
import "./wallpaper.css";
import { Workbench } from "./workbench";
let workbench: Workbench | undefined;
import { ArchivePlayground } from "./archive-playground";
import { ARRAY_OPENING_END, openingShowsDetail } from "./wallpaper-opening";
import { paintTheme, themeSettingsMarkup } from "./theme-ui";
let playground: ArchivePlayground | undefined;
import { WallpaperEffects } from "./wallpaper-effects";
import { WallpaperBackground } from "./wallpaper-background";
import { enableGamepad, inputDevice, layoutOptions, onInputDevice, setLayout } from "./gamepad";
import { focusPad, focusPanel, navigatePanel, paintHints, photoCursor, restorePhoto } from "./pad-navigation";
let wallpaperEffects: WallpaperEffects | undefined;

import "./album-ui.css";
import { observatoryMarkup } from "./observatory";
import { installTray, setTrayEnabled, trayStatus } from "./tray";
import { stopThumbnails } from "./album-features";
import { confirmArchiveChange, resolveRenderableImageUrl } from "./album-bridge";
import {
  deleteCachedImages,
  isTauriDesktop,
  loadPersistedAlbum,
} from "./album-bridge";
import {
  type AiConfig,
  type AiProviderId,
  type BiliAccount,
  type ColorTone,
} from "./album-types";
import { emptyGalleryMarkup, galleryMarkup, galleryCard, syncGalleryFilters } from "./gallery";
import {
  AI_PROVIDER_PRESETS,
  analyzeExistingRecord,
  buildLinkFormats,
  copyToClipboard,
  enqueueAiRecords,
  exportAlbumBackup,
  getAiConfig,
  getAiQueueSnapshot,
  getBiliAccount,
  hydrateGalleryThumbnails,
  importAlbumBackup,
  ingestUploadedFiles,
  initAiConfig,
  isRecordAiDone,
  listAiModels,
  logoutBili,
  openLocalDataDir,
  removePhotoRecord,
  renderAiSettingsMarkup,
  renderBiliSettingsMarkup,
  renderColumnSettingsMarkup,
  resumeUnanalyzedRecords,
  saveBiliCookie,
  savePersistedAlbum,
  setAiConfig,
  setConvertWebp,
  setProxyPrefix,
  startBiliQrFlow,
  stopAiQueue,
  stopQrPolling,
  subscribeAiQueue,
  updatePhotoRecord,
  type AiQueueSnapshot,
} from "./album-features";
import {
  movePhotoRecordsBatch,
  removePhotoRecordsBatch,
  renameArchiveColumns,
  replaceAllRecords,
  resetArchiveColumns,
} from "./data";

if (isTauriDesktop()) {
  document.documentElement.dataset.tauri = "true";
  document.documentElement.dataset.platform = isWindows ? "windows" : "macos";
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
import { logo, brandHeading } from "./brand";
import { icon, pageHeading, bindPreferencePages, preferencePages, type SettingsPage } from "./terminal-ui";
import "./terminal.css";
import "./gamepad.css";

$("#stage").innerHTML = `
  <div id="three-scene" class="three-scene"></div>
  <div class="scene-atmosphere archive-atmosphere"></div>
  <div id="boot-background" class="boot-background"><svg viewBox="0 0 1920 1080" preserveAspectRatio="none"><g fill="none" stroke="#fff" stroke-width="3"><path d="M-210 705C-45 705 182 704 247 567C337 377 99 306 4 435S27 680 169 631C309 584 227 314 279 111S568-113 568-113"/><path d="M1560-80C1374 114 1671 168 1601 323S1371 367 1431 480S1692 666 1559 787S1329 886 1498 1130"/><circle cx="1450" cy="648" r="346"/><circle cx="1450" cy="648" r="348"/></g></svg></div>
  <header class="brand">${brandHeading}</header>
  <header class="library-brand"><strong id="library-name"></strong><span>RHINE LAB / OPTICS ARCHIVE</span></header>
  <nav class="system-nav" aria-label="系统导航">
    <button data-action="search" aria-label="相册目录" title="相册目录（/ 或 ${shortcutModifier}K）">${icon("album")}<span>相册目录</span></button>
    <button data-action="saved" aria-label="收藏图像" title="收藏图像">${icon("saved")}<span>收藏图像</span><small id="saved-count">00</small></button>
    <button data-action="observatory" aria-label="光学观测台" title="光学观测台 (O)">${icon("activity")}<span>光学观测台</span></button>
    <button data-action="upload" aria-label="上传归档" title="上传归档（U 或 ${shortcutModifier}O）">${icon("upload")}</button>
    <button class="settings-button" data-action="settings" aria-label="终端设置" title="账号与终端设置（${shortcutModifier},）">${icon("settings")}<span class="nav-status-dot" id="nav-bili-dot" aria-hidden="true"></span></button>
  </nav>
  <button id="skip" class="skip" data-action="skip">ENTER ARCHIVE <span>↗</span></button>
  <section id="boot" class="boot" aria-label="系统启动">
    <div class="access-text">ACCESS</div>
    <div class="boot-logo">${logo}</div>
    <div class="auth-status"><span>▪</span> <span id="auth-message"></span><i></i></div>
    <div class="scan"><svg viewBox="0 0 1920 1080" aria-hidden="true"><g fill="none" stroke="#080a08" stroke-width="2" stroke-linecap="round"><path/><path stroke="#fff"/><path/><path/><path/><path/><circle class="orbit-dot" r="8" fill="#ed821b" stroke="none"/><circle class="orbit-dot" r="8" fill="#ed821b" stroke="none"/><circle class="scan-core" cx="960" cy="540" r="5" fill="#080a08" stroke="none"/></g></svg><span>PERMISSION AUTHORIZED</span></div>
    <div class="welcome"><div class="welcome-panel"></div><div class="welcome-heading">WELCOME TO</div><div class="welcome-company"><strong>RHINE OPTICS</strong><strong class="welcome-highlight" aria-hidden="true">RHINE OPTICS</strong></div><div class="welcome-database">PRIVATE VISUAL ARCHIVE</div><div class="welcome-logo">${logo}</div></div>
  </section>
  <svg id="inspection-marks" viewBox="0 0 1920 1080" aria-hidden="true"><path id="inspection-lines"/><g id="inspection-corners"></g><circle id="inspection-point" r="1.8"/></svg>
  <div id="inspection-text" aria-hidden="true">OPTICAL VAULT:<strong>PRIVATE ALBUM RECORD</strong></div>
  <section id="archive-ui" class="archive-ui" aria-label="影像档案选择">
    <div class="archive-callout">
      <div class="eyebrow">
        <span id="selected-id"><span id="selected-serial">X-<span id="selected-code">001</span></span><span id="selected-raw"></span></span>
        <span aria-hidden="true">/</span><span id="selected-clearance">WEBP</span>
      </div>
      <button class="file-title" data-action="open">SPECIMEN: <span id="selected-title">孤星轨道 · 蓝移观测</span><span class="file-open">${icon("open")}</span></button>
      <div class="callout-rule"><i></i></div>
      <div class="file-summary"><span id="selected-spec"></span><span class="file-palette" aria-hidden="true"></span></div>
      <div class="callout-actions">
        <button class="read-file" data-action="open">查看图像详情 <span>${icon("forward")}</span></button>
        <button class="quick-copy-link" data-action="quick-copy-raw">${icon("link")}复制直链</button>
      </div>
    </div>
    <div id="hover-label" class="hover-label" hidden><span id="hover-serial">X-<span id="hover-code">001</span></span><span id="hover-raw"></span> / <span id="hover-title"></span></div>
    <div class="archive-counter"><span class="tiny-label">PHOTO / SELECT</span><div><span id="selected-number">01</span><i>/</i><span class="count-total">02</span></div></div>
    <div class="archive-navigation" role="group" aria-label="切换照片">
      <button data-action="prev" aria-label="上一张图像">${icon("back")}</button>
      <div id="file-ticks" class="file-ticks"></div>
      <button data-action="next" aria-label="下一张图像">${icon("forward")}</button>
    </div>
    <div class="column-navigation" role="group" aria-label="切换相册">
      <button data-action="column-prev" aria-label="上一相册列">${icon("back")}</button>
      <div><span id="column-number">ALBUM <span id="column-index">01</span> / 05</span><strong id="column-name">精选档案</strong></div>
      <button data-action="column-next" aria-label="下一相册列">${icon("forward")}</button>
    </div>
    <div class="archive-hint">
      <span><kbd>← →</kbd>切相册</span>
      <span><kbd>↑ ↓</kbd>切照片</span>
      <span><kbd>Enter</kbd>查看详情</span>
      <span><kbd>${shortcutModifier}V</kbd>贴图上传</span>
    </div>
  </section>
  <section id="detail-ui" class="detail-ui" aria-label="图像档案详情" hidden>
    <button class="back-button" data-action="back">${icon("back")} <span>返回相册</span><small>ESC</small></button>
    <div class="object-caption"><span id="object-id">NO.001</span><div>RHINE OPTICS VAULT</div><small>拖动旋转 <span>↔</span></small><button class="viewer-open" data-action="model-viewer">360° 查看档案盒 ${icon("open")}</button></div>
    <article id="detail-content" class="detail-content"></article>
  </section>
  <div class="powered">POWERED BY <b>RHINE OPTICS</b><i></i></div>
  <footer class="system-footer"><span><i class="status-light"></i> <span id="footer-bili-status">LOCAL VAULT READY</span></span><span id="ai-queue-pill" class="ai-queue-pill" hidden></span><span>PRIVATE ALBUM <i>／</i> <span id="clock">00:00:00</span></span><button data-action="replay" title="重播莱茵开场动画">${icon("replay")}重播开场</button><div data-pad-hint="archive"></div><div data-pad-hint="detail"></div></footer>
  <div id="pwa-update-notice" class="pwa-update-notice" role="status" hidden><span>新版本已就绪</span><button data-pwa-action="update">更新并重启 ↻</button></div>
  <div id="modal-root"></div><div id="toast" class="toast" role="status"></div>
  <div id="loading" class="loading"><div class="loading-mark">${logo}</div><span>INITIALIZING OPTICAL VAULT</span><i></i></div>
  <input id="album-file-input" type="file" accept="image/*" multiple hidden />
  <input id="album-import-input" type="file" accept="application/json,.json" hidden />
  <div id="global-drop-overlay" class="global-drop-overlay"><div class="global-drop-frame"><div class="kicker">RHINE OPTICS / IMPORT</div><strong>松开以归档图片</strong><p>存入当前相册，登录 B 站后可生成外链</p></div></div>
`;

$("#boot-background").insertAdjacentHTML(
  "beforeend",
  '<div class="boot-white"></div>',
);
const bootSequence = new BootSequence($("#stage"));
$("#viewport").insertAdjacentHTML(
  "beforeend",
  '<div class="macos-titlebar-drag" data-tauri-drag-region></div><button class="mobile-entry" data-action="skip">进入档案 <span>→</span></button>',
);

type Mode = "boot" | "archive" | "detail";
let mode: Mode = "boot",
  selected = 0,
  bootStart = 0,
  lastStep = "",
  ready = false;
let modal: "observatory" | "search" | "saved" | "settings" | null = null,
  searchQuery = "",
  filter = "全部档案";
let preferencePage: SettingsPage = "account";
let settingsOrigin: {
  gallery: "search" | "saved";
  scroll: number;
  cursor: ReturnType<typeof photoCursor>;
} | null = null;
let returnToGallery: (() => void) | undefined;
let bulkMode = false;
let bulkTargetIndex = 0;
const bulkSelected = new Set<string>();
let colorFilter: ColorTone | "all" = "all";
let tagFilter = "";
let privateOnly = false;
let cachedAiModels: string[] = [];
let activeTab = "overview";
const reviewParams = new URLSearchParams(location.search);
if (filmEnabled) {
  $("#stage").dataset.film = "true";
  $(".archive-callout").insertAdjacentHTML("beforeend",'<i class="film-finders" aria-hidden="true"></i>');
}
let frozenTime =
  reviewParams.get("freeze") === "1"
    ? Number(reviewParams.get("time") ?? 0)
    : null;
if (reviewParams.get("review") === "1") {
  $("#stage").dataset.review = "true";
  window.addEventListener("message", (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== window.parent ||
      event.data?.type !== "rhine-review-frame"
    )
      return;
    const t = Number(event.data.time);
    if (!Number.isFinite(t) || t < 0 || t >= (filmEnabled ? 36 : 35)) return;
    frozenTime = t;
    if (ready && mode !== "boot") setMode("boot");
  });
}
let toastTimer: ReturnType<typeof setTimeout>;
let previousFocus: HTMLElement | null = null;
const detailTransition = new SurfaceTransition(
  $("#detail-ui"),
  undefined,
  180,
  180,
);
const tabTransition = new ContentTransition();
let modalTransition: SurfaceTransition | undefined;
let modalClosing = false;
let modalSiblings: { node: HTMLElement; inert: boolean }[] = [];
let pendingDetailFocus = false;
let bookmarkFeedback: Animation | undefined;
function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
const saved = new Set<string>(readLocal<string[]>("rhine-saved", []));
function applyIdRepairs(repairs: IdRepair[]) {
  if (!repairs.length) return;
  carryFavorites(saved, repairs);
  $("#saved-count").textContent = String(saved.size).padStart(2, "0");
  try {
    localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
  } catch {
    notify("收藏状态暂时无法保存，请检查本机剩余空间");
  }
}
const storedPrefs = readLocal<
  Partial<{
    sound: boolean;
    music: boolean;
    soundVolume: number;
    musicVolume: number;
    reduced: boolean;
    quality: boolean;
    rendering: RenderQuality;
    superPerformance: boolean;
    menuBar: boolean;
    colorTheme: "light" | "dark";
    motion: StoredMotion;
    motionPreset: MotionPreset;
  }>
>("rhine-settings", {});
const initialMotion = createMotionPreferences(
  storedPrefs.motion,
  storedPrefs.reduced ??
    (storedPrefs.motion === undefined
      ? matchMedia("(prefers-reduced-motion: reduce)").matches
      : undefined),
);
const initialMotionPreset = motionPresetFor(initialMotion);
const prefs = {
  sound: storedPrefs.sound ?? true,
  music: storedPrefs.music ?? storedPrefs.sound ?? true,
  soundVolume: storedPrefs.soundVolume ?? 0.55,
  musicVolume: storedPrefs.musicVolume ?? 0.5,
  motion: initialMotion,
  motionPreset: initialMotionPreset,
  quality: storedPrefs.quality ?? true,
  superPerformance: storedPrefs.superPerformance ?? false,
  menuBar: storedPrefs.menuBar ?? false,
  rendering: normalizeQuality(
    storedPrefs.rendering,
    storedPrefs.quality !== false,
  ),
  colorTheme: storedPrefs.colorTheme === "dark" ? "dark" : "light",
};
const motionActive = (key: MotionKey) => motionEnabled(prefs.motion, key);
const motionIsReduced = () =>
  Object.values(prefs.motion).every((value) => !value);
paintTheme(prefs.colorTheme === "dark" ? 1 : 0);
const rollingMotion = {
  duration: 460,
  motionBlur: true,
  animated: motionActive("rollingNumbers"),
};
const updateFooterClock = createRollingClock($("#clock"));
const numberOptions = {
  ...rollingMotion,
  locales: "en-US",
  format: { minimumIntegerDigits: 2, useGrouping: false },
};
const fileCounter = createRollingNumber($("#selected-number"), {
  ...numberOptions,
  value: 1,
});
const columnCounter = createRollingNumber($("#column-index"), {
  ...numberOptions,
  value: 3,
});
const codeOptions = {
  ...numberOptions,
  format: { minimumIntegerDigits: 3, useGrouping: false },
  value: 1,
};
const textOptions = {
  ...rollingMotion,
  animated: motionActive("rollingText"),
  transition: "direct" as const,
  stagger: "none" as const,
};
const selectionTitle = createRollingText($("#selected-title"), {
  ...textOptions,
  text: $("#selected-title").textContent ?? "",
});
const columnTitle = createRollingText($("#column-name"), {
  ...textOptions,
  text: $("#column-name").textContent ?? "",
});
const hoverTitle = createRollingText($("#hover-title"), {
  ...textOptions,
  text: "",
});
const clearanceTitle = createRollingText($("#selected-clearance"), {
  ...textOptions,
  text: $("#selected-clearance").textContent ?? "",
});
const rollingTitles = [selectionTitle, columnTitle, hoverTitle, clearanceTitle];
const selectedCode = createRollingNumber($("#selected-code"), codeOptions);
const hoverCode = createRollingNumber($("#hover-code"), codeOptions);
// Only roll numbers that round-trip exactly. Legacy backups may use custom IDs.
function showArchiveId(
  slot: "selected" | "hover",
  id: string,
  animated: boolean,
  direction: "up" | "down" | "auto" = "auto",
) {
  const value = Number(id.slice(2));
  const standard =
    Number.isSafeInteger(value) &&
    value >= 0 &&
    id === "X-" + String(value).padStart(3, "0");
  const serial = $(`#${slot}-serial`);
  const wasHidden = serial.hidden;
  serial.hidden = !standard;
  $(`#${slot}-raw`).textContent = standard ? "" : id;
  if (standard) {
    const counter = slot === "selected" ? selectedCode : hoverCode;
    counter.update({ value, animated: animated && !wasHidden, direction });
  }
}
const audio = new TerminalAudio();
let musicSuppressed = false;
function configureAudio() {
  audio.configure({ ...prefs, music: prefs.music && !musicSuppressed });
}
configureAudio();
const reviewEntry =
  reviewParams.has("scene") ||
  reviewParams.has("time") ||
  reviewParams.get("review") === "1";
let started = false;
const loading = $("#loading");
// The entry screen uses the actual viewport, including portrait phones; the
// reference animation still uses its calibrated 1920 x 1080 stage.
$("#viewport").append(loading);
$("#stage").inert = true;
$(".mobile-entry").inert = true;
let biliAccount: BiliAccount = { loggedIn: false };
function syncAccountStatusUi() {
  if (isTauriDesktop()) void trayStatus(biliAccount.loggedIn ? "B 站图床已连接" : "仅归档至本机");
  const el = document.getElementById("footer-bili-status");
  if (el) {
    el.textContent = biliAccount.loggedIn
      ? `BILIBILI CONNECTED · ${biliAccount.uname || "UID " + (biliAccount.uid ?? "")}`
      : "本机归档 · 未登录 B 站";
  }
  const dot = document.getElementById("nav-bili-dot");
  if (dot) {
    dot.dataset.connected = biliAccount.loggedIn ? "true" : "false";
  }
}
const entry: StartupGate | undefined = undefined;
let audioPreview = false,
  audioPreviewRequest = 0;
let scene: ArchiveScene | undefined;
let threeState: "on" | "closing" | "off" | "loading" = "on";
let resumeCell: { lane: number; row: number } | undefined;
let resumeSelection = -1;
let viewer: ModelViewer | undefined;
const accessLog: { id: string; time: string }[] = [];
const columnMemory = archiveColumns.map((_, lane) => columnFiles(lane)[0]);
function recordAccess() {
  accessLog.unshift({
    id: records[selected].id,
    time: new Date().toLocaleTimeString("en-GB"),
  });
}
function saveAudioPrefs() {
  try {
    localStorage.setItem("rhine-settings", JSON.stringify(prefs));
  } catch {}
  configureAudio();
}
function superPerformanceEnabled() {
  return isWallpaper
    ? wallpaperHost()?.properties.superperformance?.value === true
    : prefs.superPerformance;
}
function effectiveRenderQuality() {
  return superPerformanceEnabled() ? superPerformanceQuality : prefs.rendering;
}
function savePrefs() {
  saveAudioPrefs();
  if (!motionActive("rollingText"))
    rollingTitles.forEach((title) => title.finish());
  if (!motionActive("rollingNumbers"))
    [fileCounter, columnCounter, selectedCode, hoverCode].forEach((counter) =>
      counter.finish(),
    );
  if (!motionActive("surfaceTransitions")) {
    detailTransition.finish();
    modalTransition?.finish();
    tabTransition.finish();
    bookmarkFeedback?.cancel();
  }
  scene?.setMotion(prefs.motion);
  scene?.setTheme(
    prefs.colorTheme === "dark",
    !motionActive("surfaceTransitions") || !started,
  );
  document
    .querySelectorAll<HTMLElement>("[data-color-theme]")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.colorTheme === prefs.colorTheme),
      ),
    );
  scene?.setSuperPerformance(superPerformanceEnabled());
  viewer?.setSuperPerformance(superPerformanceEnabled());
  scene?.setQuality(effectiveRenderQuality());
  viewer?.setQuality(effectiveRenderQuality());
  viewer?.setMotion(prefs.motion);
  syncQualityUI(prefs.rendering);
  updateQualitySummary();
  fileCounter.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  rollingTitles.forEach((title) =>
    title.update({
      animated: motionActive("rollingText") && mode === "archive",
    }),
  );
  columnCounter.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  selectedCode.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  hoverCode.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  $("#stage").classList.toggle("reduce-motion", motionIsReduced());
  $("#stage").classList.toggle(
    "reduce-surfaces",
    !motionActive("surfaceTransitions"),
  );
  workbench?.setMotion(prefs.motion);
  updateFooterClock(new Date(), motionActive("rollingNumbers"));
  syncWallpaperBackground();
}
let previousLayout = "";
function fit() {
  const stage = $("#stage");
  const viewport = $("#viewport");
  const coarse = matchMedia("(pointer: coarse)").matches;
  const reference =
    reviewParams.has("time") || reviewParams.get("review") === "1";
  const { width, height, scale, kind } =
    mode === "boot" && !reference
      ? openingLayout(viewport.clientWidth, viewport.clientHeight)
      : viewportLayout(
          viewport.clientWidth,
          viewport.clientHeight,
          coarse,
          mode === "boot",
        );
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  stage.dataset.layout = kind;
  stage.dataset.touch = String(coarse);
  viewport.dataset.mobileBoot = String(
    mode === "boot" && !reference && (coarse || viewport.clientWidth < 1100),
  );
  stage.style.setProperty("--stage-scale", String(scale));
  stage.style.setProperty("--opening-width", `${width}px`);
  stage.style.setProperty("--opening-height", `${height}px`);
  stage.style.setProperty(
    "--opening-scan-scale",
    String(Math.min(1, width / 1920)),
  );
  stage.dataset.openingPortrait = String(width < height);
  // The software keyboard resizes dialogs without recomposing the 3D scene.
  const visible = window.visualViewport;
  const stageTop = (viewport.clientHeight - height * scale) / 2;
  stage.style.setProperty(
    "--modal-top",
    `${Math.max(0, (visible?.offsetTop ?? 0) - stageTop) / scale}px`,
  );
  stage.style.setProperty(
    "--modal-height",
    `${Math.min(height, (visible?.height ?? viewport.clientHeight) / scale)}px`,
  );
  $("#viewport").style.setProperty("--scale", String(scale));
  const marks = document.querySelector("#inspection-marks");
  marks?.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const layoutKey = JSON.stringify([
    width,
    height,
    scale,
    kind,
    devicePixelRatio,
  ]);
  if (layoutKey !== previousLayout) {
    previousLayout = layoutKey;
    scene?.resize();
    viewer?.resize();
  }
  updateQualitySummary();
  // Re-measure line covers and tab underline after wrapping changes.
  requestAnimationFrame(() => {
    documentDecryption.refresh();
    const tab = document.querySelector<HTMLElement>(
      ".detail-tabs button.active",
    );
    const indicator = document.querySelector<HTMLElement>(".tab-indicator");
    if (tab && indicator)
      indicator.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth})`;
  });
}
window.addEventListener("resize", fit);
window.visualViewport?.addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);
matchMedia("(pointer: coarse)").addEventListener("change", fit);
fit();
function rebuildFileTicks(files: number[], current: number) {
  const ticks = $("#file-ticks");
  const hadFocus = ticks.contains(document.activeElement);
  const { start, visible, canStep } = fileTickWindow(files, current);
  $<HTMLButtonElement>('[data-action="prev"]').disabled = !canStep;
  $<HTMLButtonElement>('[data-action="next"]').disabled = !canStep;

  // Reuse the five targets so stepping through a long album keeps focus local.
  while (ticks.childElementCount > visible.length) {
    ticks.lastElementChild!.remove();
  }
  visible.forEach((index, offset) => {
    const button =
      (ticks.children[offset] as HTMLButtonElement | undefined) ??
      ticks.appendChild(document.createElement("button"));
    const record = records[index];
    const active = index === selected;
    button.dataset.select = String(index);
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
    button.title = `${start + offset + 1} / ${files.length} · ${record.id} · ${record.title}`;
    button.setAttribute("aria-label", `选择档案 ${button.title}`);
    if (active && hadFocus) button.focus({ preventScroll: true });
  });
}

function setMode(next: Mode) {
  if (workbench?.enabled && next === "detail") next = "archive";
  const previousMode = mode;
  rollingTitles.forEach((title) =>
    title.update({
      animated: motionActive("rollingText") && next === "archive",
    }),
  );
  if (next !== "archive") {
    rollingTitles.forEach((title) => title.finish());
    hoverCode.finish();
    $("#hover-label").hidden = true;
  }
  if (next === "detail" && mode !== "detail") recordAccess();
  if (next !== "detail") returnToGallery = undefined;
  mode = next;
  syncWallpaperBackground();
  audio.setScene(next);
  if (next !== "boot" && audioPreview) {
    audioPreview = false;
    audioPreviewRequest++;
    configureAudio();
  }
  $("#stage").dataset.mode = next;
  workbench?.syncVisibility();
  if (previousMode !== next) fit();
  $("#boot").inert = next !== "boot";
  $("#boot").setAttribute("aria-hidden", String(next !== "boot"));
  $("#archive-ui").inert =
    next !== "archive" || Boolean(modal) || Boolean(workbench?.enabled);
  $("#archive-ui").setAttribute(
    "aria-hidden",
    String(next !== "archive" || Boolean(workbench?.enabled)),
  );
  $(".system-nav").inert = next === "boot" || Boolean(modal);
  $(".system-footer").inert = next === "boot" || Boolean(modal);
  if (next === "detail") {
    if (previousMode !== "detail")
      detailTransition.show(!motionActive("surfaceTransitions"));
  } else if (
    previousMode === "detail" ||
    (next === "boot" && !$("#detail-ui").hidden)
  ) {
    pendingDetailFocus = false;
    tabTransition.cancel();
    detailTransition.hide(
      !motionActive("surfaceTransitions") || next === "boot",
    );
    if (!modal && next === "archive")
      $(".read-file").focus({ preventScroll: true });
  }
  $("#detail-ui").inert = next !== "detail" || Boolean(modal);
  scene?.setMode(next === "boot" ? "hidden" : next);
  if (next !== "boot") {
    bootSequence.reset();
    if (filmEnabled) $(".callout-rule").style.removeProperty("transform");
    $(".file-title").firstChild!.textContent = "";
    $("#stage").dataset.boot = "done";
  }
  if (next === "detail" && previousMode !== "detail") {
    renderDetail();
    pendingDetailFocus = true;
    if (!scene) {
      $("#detail-content").style.opacity = "1";
      $("#detail-content").style.translate = "0 0";
      $("#detail-content").inert = false;
    }
  }
}
function select(index: number, navigation?: ArchiveNavigation) {
  if (records.length === 0) return;
  selected = ((index % records.length) + records.length) % records.length;
  columnMemory[fileLocation(selected).lane] = selected;
  if (mode === "detail") setMode("archive");
  activeTab = "overview";
  scene?.select(selected, navigation);
  updateSelection(navigation);
  const columnMove =
    navigation && "axis" in navigation && navigation.axis === "lane";
  audio.play(
    columnMove ? "column" : "tick",
    columnMove ? navigation.direction * 0.45 : 0,
  );
}
function stepFile(direction: number) {
  const files = columnFiles(fileLocation(selected).lane);
  if (files.length < 2) return;
  select(
    files[(files.indexOf(selected) + direction + files.length) % files.length],
    { axis: "row", direction },
  );
}
function stepColumn(direction: number) {
  const lane = fileLocation(selected).lane;
  const next = wrap(lane + direction, archiveColumns.length);
  const files = columnFiles(next);
  const remembered = columnMemory[next];
  const target = files.includes(remembered) ? remembered : (files[0] ?? 0);
  select(target, { axis: "lane", direction });
}
function paletteColors(palette?: string[]) {
  return Array.isArray(palette)
    ? palette.filter(
        (hex) => typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex),
      )
    : [];
}

function updateSelection(navigation?: ArchiveNavigation) {
  const r = records[selected] ?? records[0];
  if (!r) {
    rebuildFileTicks([], 0);
    return;
  }
  $(".quick-copy-link").hidden = r.source.startsWith("vault:");
  const { lane } = fileLocation(selected);
  const files = columnFiles(lane);
  $("#library-name").textContent = archiveColumns[lane];
  $(".file-title").title = r.title;
  $("#selected-id").title = r.id;
  $("#selected-spec").textContent = r.lead;
  $(".file-palette").replaceChildren(
    ...paletteColors(r.palette)
      .slice(0, 3)
      .map((color) => {
        const swatch = document.createElement("i");
        swatch.style.backgroundColor = color;
        return swatch;
      }),
  );
  selectionTitle.update({
    text: r.title,
    animated: motionActive("rollingText") && mode === "archive",
  });
  clearanceTitle.update({
    text: r.clearance,
    animated: motionActive("rollingText") && mode === "archive",
  });
  const direction =
    navigation && "axis" in navigation
      ? navigation.direction > 0
        ? "up"
        : "down"
      : "auto";
  showArchiveId(
    "selected",
    r.id,
    motionActive("rollingNumbers") && mode === "archive",
    direction,
  );
  const position = Math.max(1, files.indexOf(selected) + 1);
  $(".system-footer").style.setProperty(
    "--album-position",
    files.length ? `${(position / files.length) * 100}%` : "0%",
  );
  fileCounter.update({
    value: position,
    animated: motionActive("rollingNumbers") && mode === "archive",
    direction:
      navigation && "axis" in navigation && navigation.axis === "row"
        ? direction
        : "auto",
  });
  const total = String(files.length).padStart(2, "0");
  $(".count-total").textContent = total;
  $(".archive-counter").style.setProperty(
    "--count-digits",
    String(total.length),
  );
  columnCounter.update({
    value: lane + 1,
    animated: motionActive("rollingNumbers") && mode === "archive",
    direction:
      navigation && "axis" in navigation && navigation.axis === "lane"
        ? direction
        : "auto",
  });
  $("#column-name").title = archiveColumns[lane];
  columnTitle.update({
    text: archiveColumns[lane],
    animated: motionActive("rollingText") && mode === "archive",
  });
  $<HTMLButtonElement>('[data-action="column-prev"]').disabled = false;
  $<HTMLButtonElement>('[data-action="column-next"]').disabled = false;
  rebuildFileTicks(files, position - 1);
  $("#saved-count").textContent = String(saved.size).padStart(2, "0");
}
function replayBoot(forcePreview = false) {
  if (!ready) return;
  closeModal(() => replayBootAfterModal(forcePreview));
}
function replayBootAfterModal(forcePreview: boolean) {
  bootStart = performance.now() / 1000 - 1.76;
  frozenTime = null;
  lastStep = "";
  setMode(!motionActive("boot") && !forcePreview ? "archive" : "boot");
  audio.restartBoot();
  scene?.select(0);
  selected = 0;
  updateSelection();
  if (!forcePreview) audio.play("ui-tick");
}
function openFile() {
  if (!ready) return;
  closeModal(() => {
    setMode("detail");
    audio.play("open");
  });
}
function leaveDetail() {
  const restore = returnToGallery;
  setMode("archive");
  audio.play("back");
  restore?.();
}
function toggleSaved() {
  const id = records[selected].id;
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  try {
    localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
  } catch {}
  $("#saved-count").textContent = String(saved.size).padStart(2, "0");
  const button = $<HTMLButtonElement>('[data-action="bookmark"]');
  const added = saved.has(id);
  button.querySelector("span")!.textContent = added ? "已收藏" : "收藏图像";
  button.setAttribute("aria-pressed", String(added));
  bookmarkFeedback?.cancel();
  if (motionActive("surfaceTransitions"))
    bookmarkFeedback = button.animate(
      [{ backgroundColor: "#67634c" }, { backgroundColor: "#252820" }],
      { duration: 220, easing: "ease-out" },
    );
  audio.play("confirm");
  notify(saved.has(id) ? "档案已加入收藏" : "已取消收藏");
}
function renderDetail() {
  tabTransition.cancel();
  const r = records[selected] ?? records[0];
  if (!r) return;
  const objectId = $("#object-id");
  objectId.textContent = printedNumber(r.id);
  objectId.title = r.id;
  $("#detail-content").innerHTML = `
  <div class="detail-kicker"><span>01 / IMAGE RECORD</span><span>${escapeHtml(r.id)}　/　${escapeHtml(r.format)}</span></div>
  <div class="detail-rule"></div>
  <h2>${escapeHtml(r.title)}</h2><div class="detail-title-cn">${escapeHtml(r.en)}<span>${escapeHtml(r.category)}</span></div>
  ${r.source.startsWith("vault:") ? "" : `<div class="link-matrix">
    <button type="button" class="matrix-primary" data-copy-kind="raw"><span>${icon("link")}复制原始直链</span><span>URL</span></button>
    <button type="button" class="matrix-secondary" data-copy-kind="md"><span>${icon("copy")}复制 Markdown</span><span>MD</span></button>
    <button type="button" class="matrix-secondary" data-copy-kind="html"><span>${icon("copy")}复制 HTML</span><span>IMG</span></button>
    <button type="button" class="matrix-secondary" data-copy-kind="proxy"><span>${icon("link")}复制代理外链</span><span>CDN</span></button>
  </div>`}
  <dl class="metadata"><div><dt>STORAGE / 存储节点</dt><dd>${escapeHtml(r.department)}</dd></div><div><dt>ARCHIVED / 归档时间</dt><dd>${escapeHtml(r.date)}</dd></div><div><dt>SPEC / 尺寸与体积</dt><dd>${escapeHtml(r.lead)}</dd></div><div><dt>PRIVACY / 隐私状态</dt><dd><i></i>仅本机私密索引</dd></div></dl>
  <div class="detail-tabs" role="tablist"><button id="tab-overview" class="active" role="tab" aria-controls="tab-panel" aria-selected="true" data-tab="overview">01 <span>图像概览</span></button><button id="tab-notes" role="tab" aria-controls="tab-panel" aria-selected="false" data-tab="notes">02 <span>全部外链</span></button><button id="tab-history" role="tab" aria-controls="tab-panel" aria-selected="false" data-tab="history">03 <span>编辑与管理</span></button><i class="tab-indicator" aria-hidden="true"></i></div>
  <div id="tab-panel" class="tab-panel" role="tabpanel">${overview()}</div>
  <div class="detail-actions"><button class="solid-button" data-action="bookmark">${icon("saved")}<span>${saved.has(r.id) ? "已收藏" : "收藏图像"}</span></button><a class="export-button" href="${escapeHtml(r.source)}" download="${escapeHtml(r.title)}.${escapeHtml(r.format.toLowerCase())}" target="_blank" rel="noopener" aria-label="下载 ${escapeHtml(r.title)}">${icon("download")}下载原图</a></div>
  <div class="detail-footnote"><span>${r.isDemo ? `内置演示样本 · 拖拽或 ${pasteShortcut} 可传你的图` : "私人影像记录 · 本机索引"}</span><span>${String(selected + 1).padStart(3, "0")} / ${String(records.length).padStart(3, "0")}</span></div>`;
  if (r.source.startsWith("vault:")) {
    const link = $<HTMLAnchorElement>(".export-button");
    link.removeAttribute("href");
    link.removeAttribute("target");
    void resolveRenderableImageUrl(r.source).then(url => {link.href = url;})
      .catch(() => notify("本机原图不可用"));
  }
  $("#detail-content").setAttribute("tabindex", "-1");
  $('[data-action="bookmark"]').setAttribute(
    "aria-pressed",
    String(saved.has(r.id)),
  );
  documentDecryption.reset(
    $("#detail-content"),
    !motionActive("documentReveal") ||
      !scene ||
      scene.decryptionFrame.phase === "clear",
  );
  setTab(activeTab, false);
}
function overview() {
  const r = records[selected] ?? records[0];
  const swatches = paletteColors(r.palette)
    .map(
      (hex) =>
        `<button type="button" class="spectrum-swatch" data-copy-hex="${hex}" title="复制色值 ${hex}" aria-label="复制色值 ${hex}"><i style="background:${hex}"></i><span>${hex}</span></button>`,
    )
    .join("");
  const tagChips = (r.tags ?? [])
    .map((t) => `<span class="detail-tag-chip">${escapeHtml(t)}</span>`)
    .join("");
  const aiErrorBlock =
    r.aiStatus === "failed" && r.aiError
      ? `<div class="detail-ai-error">上次解析中断（已保留断点，点击上方按钮可重试）：${escapeHtml(r.aiError)}</div>`
      : "";
  const ocrBlock = r.ocrText
    ? `<div class="detail-ocr"><div class="panel-label">OCR TEXT / 图内识别文字</div><p>${escapeHtml(r.ocrText)}</p></div>`
    : "";
  const aiBtnLabel =
    r.aiStatus === "pending"
      ? "队列解析中…"
      : r.aiStatus === "failed"
        ? "重试 AI 解析"
        : isRecordAiDone(r)
          ? "重新 AI 解析"
          : "AI 解析与分轨";
  return `
    <div class="panel-label">NOTES / 图像备注</div>
    <p>${escapeHtml(r.abstract)}</p>
    <div class="detail-spectrum-row">
      <div class="detail-spectrum" role="group" aria-label="图像主色">${swatches || '<span class="detail-spectrum-empty">尚未提取光谱与指纹</span>'}</div>
      <button type="button" class="detail-ai-btn" data-action="ai-analyze-current">${icon("activity")}${aiBtnLabel}</button>
    </div>
    ${aiErrorBlock}
    ${tagChips ? `<div class="detail-tags">${tagChips}</div>` : ""}
    ${ocrBlock}
    <ol class="research-notes">${r.findings.map((f, i) => `<li><span>${String(i + 1).padStart(2, "0")}</span>${escapeHtml(f)}</li>`).join("")}</ol>
  `;
}
function linksTabMarkup() {
  const r = records[selected] ?? records[0];
  if (r.source.startsWith("vault:")) return '<div class="panel-label">LOCAL VAULT / 本机原图</div><p>此影像仅保存在本机，尚无外链。</p>';
  const links = buildLinkFormats(r);
  return `
    <div class="panel-label">ENDPOINT LINKS / 外链格式</div>
    <div class="link-format-list">
      <div class="link-format-row"><label>B 站原始直链 (DIRECT URL)</label><div class="link-format-input-wrap"><input readonly value="${escapeHtml(links.raw)}"/><button type="button" data-copy-kind="raw">复制</button></div></div>
      <div class="link-format-row"><label>Markdown 格式</label><div class="link-format-input-wrap"><input readonly value="${escapeHtml(links.md)}"/><button type="button" data-copy-kind="md">复制</button></div></div>
      <div class="link-format-row"><label>防盗链 HTML（嵌入外部博客不 403）</label><div class="link-format-input-wrap"><input readonly value="${escapeHtml(links.html)}"/><button type="button" data-copy-kind="html">复制</button></div></div>
      <div class="link-format-row"><label>代理中转外链（可在设置中修改代理前缀）</label><div class="link-format-input-wrap"><input readonly value="${escapeHtml(links.proxy)}"/><button type="button" data-copy-kind="proxy">复制</button></div></div>
    </div>
  `;
}
function editTabMarkup() {
  const r = records[selected] ?? records[0];
  return `
    <div class="panel-label">METADATA EDITOR / 编辑图像档案</div>
    <form class="photo-edit-form" id="photo-edit-form">
      <label>图像标题<input id="edit-photo-title" type="text" value="${escapeHtml(r.title)}" /></label>
      <label>所属相册列<select id="edit-photo-category">${archiveColumns.map((c) => `<option value="${escapeHtml(c)}" ${c === r.category ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}</select></label>
      <label>分类标签（逗号分隔）<input id="edit-photo-tags" type="text" value="${escapeHtml((r.tags ?? []).join(", "))}" placeholder="例如：插画, 赛博, 壁纸" /></label>
      <label>备注说明<textarea id="edit-photo-note" rows="2">${escapeHtml(r.abstract)}</textarea></label>
      <div class="photo-edit-actions">
        <button type="submit" class="btn-save">保存修改</button>
        <button type="button" class="btn-danger" data-action="delete-photo">移除本机记录</button>
      </div>
    </form>
  `;
}
function setTab(tab: string, sound = true) {
  if (sound && tab === activeTab) return;
  activeTab = tab;
  document.querySelectorAll("[data-tab]").forEach((b) => {
    const active = (b as HTMLElement).dataset.tab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
    b.setAttribute("tabindex", active ? "0" : "-1");
  });
  const tabButton = $<HTMLButtonElement>(`[data-tab="${tab}"]`);
  const indicator = $(".tab-indicator");
  indicator.style.transition =
    sound && motionActive("surfaceTransitions") ? "" : "none";
  indicator.style.transform = `translateX(${tabButton.offsetLeft}px) scaleX(${tabButton.offsetWidth})`;
  $("#tab-panel").setAttribute("aria-labelledby", tabButton.id);
  $("#tab-panel").innerHTML =
    tab === "overview"
      ? overview()
      : tab === "notes"
        ? linksTabMarkup()
        : editTabMarkup();
  $("#tab-panel").scrollTop = 0;
  documentDecryption.refresh();
  if (sound) {
    tabTransition.reveal($("#tab-panel"), !motionActive("surfaceTransitions"));
    audio.play("ui-tick");
  }
}
async function copyWithFeedback(value: string, message: string) {
  if (!(await copyToClipboard(value))) {
    notify("复制失败，请检查剪贴板权限后重试");
    return;
  }
  audio.play("confirm");
  notify(message);
}
function notify(message: string) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  toastTimer = setTimeout(() => $("#toast").classList.remove("visible"), 2600);
}

function focusSearch() {
  if (modal !== "saved" && modal !== "search") {
    if (mode === "boot") setMode("archive");
    openModal("search");
  }
  document.querySelector<HTMLInputElement>("#archive-search")?.focus({preventScroll:true});
}

function openModal(kind: NonNullable<typeof modal>, origin?: {
  searchQuery: string; filter: string; colorFilter: typeof colorFilter; tagFilter: string; privateOnly: boolean;
}) {
  if (!ready) return;
  if (!modal) {
    previousFocus = document.activeElement as HTMLElement;
    modalSiblings = [...$("#stage").children]
      .filter(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node.id !== "modal-root",
      )
      .map((node) => ({ node, inert: node.inert }));
    modalSiblings.forEach(({ node }) => (node.inert = true));
  }
  modalClosing = false;
  settingsOrigin = kind === "settings" && (modal === "search" || modal === "saved")
    ? { gallery: modal, scroll: $("#search-results").scrollTop, cursor: photoCursor($("#search-results")) }
    : null;
  if (kind === "settings") preferencePage = settingsOrigin ? "library" : "account";
  if (modal === "settings") stopQrPolling();
  modal = kind;
  if (!settingsOrigin) {
    searchQuery = origin?.searchQuery ?? "";
    filter = origin?.filter ?? "全部档案";
    colorFilter = origin?.colorFilter ?? "all";
    tagFilter = origin?.tagFilter ?? "";
    privateOnly = origin?.privateOnly ?? false;
    bulkMode = false;
    bulkSelected.clear();
  }
  audio.play("page-open");
  renderModal();
}
function closeModal(afterClose?: () => void) {
  stopQrPolling();
  stopThumbnails();
  if (settingsOrigin && modal === "settings" && !afterClose && !modalClosing) {
    const { gallery, scroll, cursor } = settingsOrigin;
    settingsOrigin = null;
    modal = gallery;
    audio.play("page-close");
    renderModal();
    $("#search-results").scrollTop = scroll;
    if (inputDevice() === "gamepad") {
      if (cursor) restorePhoto($("#search-results"), cursor);
      else focusPad($(".catalog-manage"));
    } else $(".catalog-manage").focus({ preventScroll: true });
    return;
  }
  settingsOrigin = null;
  bulkMode = false;
  bulkSelected.clear();
  if (!modal) {
    afterClose?.();
    return;
  }
  if (modalClosing) return;
  modalClosing = true;
  audio.play("page-close");
  modalTransition!.hide(!motionActive("surfaceTransitions"), () => {
    modal = null;
    modalClosing = false;
    $("#modal-root").replaceChildren();
    modalTransition = undefined;
    modalSiblings.forEach(({ node, inert }) => (node.inert = inert));
    modalSiblings = [];
    $("#archive-ui").inert = mode !== "archive" || Boolean(workbench?.enabled);
    $("#detail-ui").inert = mode !== "detail";
    previousFocus?.focus({ preventScroll: true });
    afterClose?.();
  });
}
function aiResumeButtonMarkup(snap: AiQueueSnapshot): string {
  if (snap.running) {
    const cooling = snap.cooldownSec > 0 ? ` · 冷却 ${snap.cooldownSec}s` : "";
    return `<button type="button" id="gallery-ai-resume-btn" class="ai-resume-btn is-running" data-ai-queue-action="stop" title="点击停止后台队列，已完成记录会自动保留">停止 AI 队列 (${snap.queued}${cooling})</button>`;
  }
  if (snap.pendingTotal > 0) {
    return `<button type="button" id="gallery-ai-resume-btn" class="ai-resume-btn" data-ai-queue-action="resume" title="按设定的 RPM 节奏断点续跑所有未解析/失败图像">继续解析 (${snap.pendingTotal})</button>`;
  }
  return `<button type="button" id="gallery-ai-resume-btn" class="ai-resume-btn" data-ai-queue-action="resume" hidden></button>`;
}

function syncAiQueueUi(snap: AiQueueSnapshot) {
  const pill = document.getElementById("ai-queue-pill");
  if (pill) {
    if (snap.running) {
      const stateText =
        snap.cooldownSec > 0
          ? `限流冷却 ${snap.cooldownSec}s`
          : snap.activeTitle
            ? `解析 ${snap.activeTitle}`
            : "准备中";
      pill.hidden = false;
      pill.innerHTML = `<span>AI 解析 · 剩 ${snap.queued} · ${escapeHtml(stateText)}</span><button type="button" data-ai-queue-action="stop">停止</button>`;
    } else if (snap.pendingTotal > 0 && started) {
      pill.hidden = false;
      pill.innerHTML = `<span>待解析 ${snap.pendingTotal} 张</span><button type="button" data-ai-queue-action="resume">续跑</button>`;
    } else {
      pill.hidden = true;
      pill.innerHTML = "";
    }
  }
  const resumeBtn = document.getElementById("gallery-ai-resume-btn");
  if (resumeBtn) {
    resumeBtn.outerHTML = aiResumeButtonMarkup(snap);
  }
  if (snap.lastUpdatedId) {
    if (modal === "observatory" && !modalClosing) refreshObservatory();
    updateSelection();
    if (modal === "search" || modal === "saved") {
      renderResults();
    }
    if (mode === "detail" && records[selected]?.id === snap.lastUpdatedId) {
      scene?.refreshSelectedPhoto(selected);
      renderDetail();
    }
  }
}

subscribeAiQueue(syncAiQueueUi);

function refreshObservatory() {
  const view = document.querySelector(".observatory");
  if (!view) return;
  const template = document.createElement("template");
  template.innerHTML = observatoryMarkup(records,archiveColumns,saved);
  for (const name of [".obs-stats",".obs-panels",".obs-footer"]) {
    view.querySelector(name)?.replaceWith(template.content.querySelector(name)!);
  }
}

function renderModal() {
  if (!modal) return;
  modalTransition?.dispose();
  stopThumbnails();
  const observing = modal === "observatory";
  const isSettings = modal === "settings";
  const isSaved = modal === "saved";
  $("#modal-root").innerHTML = observing
    ? observatoryMarkup(records, archiveColumns, saved)
    : isSettings
      ? `<div class="modal-backdrop"><section class="terminal-modal settings-modal" role="dialog" aria-modal="true" aria-label="终端设置">${pageHeading("settings")}${settingsMarkup()}</section></div>`
      : galleryMarkup({
          favorites: isSaved, query: searchQuery,
          categories, filter,
        });
  const backdrop = $(".modal-backdrop");
  backdrop.hidden = true;
  modalTransition = new SurfaceTransition(backdrop, $(".terminal-modal"));
  modalTransition.show(!motionActive("surfaceTransitions"));
  const panel = $(".terminal-modal");
  panel.tabIndex = -1;
  paintHints();
  if (isSettings) {
    bindPreferencePages($(".settings-modal"), id => { preferencePage = id; });
    updateQualitySummary();
  }
  if (!isSettings && !observing) {
    bindGalleryZoom($("#search-results"));
    const bulkTarget = $<HTMLSelectElement>("#bulk-target-cat");
    if (bulkMode) bulkTarget.selectedIndex = bulkTargetIndex;
    bulkTarget.onchange = () => { bulkTargetIndex = bulkTarget.selectedIndex; };
    const tags = $<HTMLSelectElement>("#catalog-tag");
    const refreshTags = () => {
      const choices = new Set<string>();
      for (const record of records) {
        if ((privateOnly && record.isDemo) || (isSaved && !saved.has(record.id))) continue;
        for (const tag of record.tags ?? []) if (tag) choices.add(tag);
      }
      if (tagFilter) choices.add(tagFilter);
      tags.replaceChildren(new Option("全部标签", ""), ...[...choices].sort().map(t => new Option(t,t)));
      tags.value = tagFilter;
    };
    const popup = $<HTMLDetailsElement>(".catalog-filter");
    popup.addEventListener("toggle", () => {
      if (popup.open) refreshTags();
    });
    tags.onchange = () => { tagFilter = tags.value; renderResults(); };
    renderResults();
  }
  // Browsing enters the dialog, not its text field. Search shortcuts opt into typing.
  if (inputDevice() === "gamepad") focusPanel(panel);
  else if (isSettings || observing) $(".page-back").focus({ preventScroll: true });
  else panel.focus({ preventScroll: true });
  $("#modal-root")
    .querySelector(".modal-backdrop")
    ?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeModal();
    });
}
function getFilteredGalleryRecords() {
  const q = searchQuery.toLowerCase();
  return records
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        (!privateOnly || !r.isDemo) &&
        (modal !== "saved" || saved.has(r.id)) &&
        (filter === "全部档案" || r.category === filter) &&
        (colorFilter === "all" || r.colorTone === colorFilter) &&
        (!tagFilter || (r.tags ?? []).includes(tagFilter)) &&
        `${r.id} ${r.title} ${r.en} ${r.category} ${r.abstract} ${(r.tags ?? []).join(" ")} ${r.ocrText ?? ""}`
          .toLowerCase()
          .includes(q),
    );
}
function syncBulkBar() {
  const bar = document.getElementById("gallery-bulk-bar");
  const toggleBtn = document.getElementById("bulk-toggle-btn");
  if (toggleBtn) {
    toggleBtn.classList.toggle("active", bulkMode);
    toggleBtn.textContent = bulkMode ? "完成" : "选择";
    toggleBtn.setAttribute("aria-pressed",String(bulkMode));
  }
  if (!bar) return;
  bar.hidden = !bulkMode;
  if (!bulkMode) return;
  const n = bulkSelected.size;
  const hidden = n - $("#search-results").getElementsByClassName("bulk-selected").length;
  $(".bulk-count").textContent = `已选 ${n} 项` + (hidden > 0 ? `（含筛选外 ${hidden} 项）` : "");
  $(".bulk-danger span").textContent = `(${n})`;
}
function setCardSelection(card: HTMLElement, checked: boolean) {
  const id = card.dataset.recordId!;
  if (checked) bulkSelected.add(id);
  else bulkSelected.delete(id);
  card.classList.toggle("bulk-selected", checked);
  card.querySelector(".catalog-photo")!.setAttribute("aria-pressed", String(checked));
}
function renderResults() {
  const results = getFilteredGalleryRecords();
  const grid = $("#search-results");
  const cursor = photoCursor(grid);
  syncGalleryFilters(colorFilter,tagFilter);
  grid.innerHTML = results.length
    ? results.map(({r,i}) => galleryCard(r,i,saved.has(r.id),bulkSelected.has(r.id),bulkMode)).join("")
    : emptyGalleryMarkup(
        { favorites: modal === "saved", filter, query: searchQuery },
        Boolean(tagFilter || colorFilter !== "all" || privateOnly),
      );
  if (!results.length) paintHints();
  $("#result-count").textContent =
    `${String(results.length).padStart(2, "0")} 张图像${privateOnly ? " · 仅私人档案" : ""}`;
  syncBulkBar();
  if (cursor) restorePhoto(grid, cursor);
  void hydrateGalleryThumbnails(grid);
}
function updateQualitySummary() {
  const summary = document.querySelector("#quality-summary");
  if (!summary) return;
  if (!scene) {
    summary.textContent = "3D 已关闭 · 三维模型与渲染资源已释放";
    return;
  }
  const canvas = scene.renderer.domElement;
  const metrics = JSON.parse(
    canvas.parentElement?.dataset.renderQuality ?? "{}",
  );
  summary.textContent = `${superPerformanceEnabled() ? "性能优先已开启 · 关闭后恢复自定义画质 · " : ""}实际渲染 ${canvas.width} × ${canvas.height} · ${effectiveRenderQuality().antialias === "smaa" ? "SMAA" : "原始抗锯齿"} · 纹理 ${metrics.anisotropy ?? 1}×${metrics.limited ? " · 已达到缓冲上限" : ""}`;
}
function motionPreferenceNoteMarkup() {
  const preset = prefs.motionPreset;
  const allEnabled = Object.values(prefs.motion).every(Boolean);
  return `<div id="motion-preference-note" class="motion-preference-note"><p>${motionSummary(prefs.motion)}</p><span>预设：${preset === "full" ? "完整动画" : preset === "reduced" ? "减少动画" : "自定义"} · 选择会保存在本机</span>${allEnabled ? "" : `<button data-action="enable-motion">启用完整动画并重播 ${icon("replay")}</button>`}</div>`;
}
function settingsMarkup() {
  const menuBar = isTauriDesktop() && !isWindows
    ? `<label><div><strong>菜单栏快速上传</strong><span>显示莱茵双环图标，关闭窗口后仍可从菜单栏上传图片</span></div><input type="checkbox" id="menu-bar-upload" ${prefs.menuBar ? "checked" : ""}/><i class="toggle"></i></label>`
    : "";
  const pages = preferencePages(preferencePage, {
    account: `${renderBiliSettingsMarkup(biliAccount)}
      ${menuBar ? `<div class="settings-list">${menuBar}</div>` : ""}`,
    library: `${renderColumnSettingsMarkup()}
      <h3>相册备份 <small>BACKUP</small></h3>
      <p>导出包含本机图片和图床链接的 JSON 文件。导入会替换当前相册，请先备份。</p>
      <div class="bili-btn-row">
        <button class="primary" data-bili-action="export-backup">导出相册备份</button>
        <button class="secondary" data-bili-action="import-backup">导入备份</button>
        ${isTauriDesktop() ? `<button class="secondary" data-bili-action="open-data-dir">打开数据目录 ${icon("open")}</button>` : ""}
      </div>`,
    analysis: `${aiResumeButtonMarkup(getAiQueueSnapshot())}${renderAiSettingsMarkup(getAiConfig(), cachedAiModels)}`,
    interface: `<div class="settings-list">${themeSettingsMarkup(prefs.colorTheme === "dark")}${audioSettingsMarkup(prefs)}</div>
      <label class="pad-layout"><span>手柄按键提示<small>连接手柄后按任意方向键启用</small></span><select id="pad-layout">${layoutOptions()}</select></label>
      <div class="settings-shortcuts"><span>键盘操作</span><p><kbd>←</kbd><kbd>→</kbd> 切相册 <kbd>↑</kbd><kbd>↓</kbd> 切照片 <kbd>ENTER</kbd> 查看详情 <kbd>U</kbd> 上传 <kbd>${shortcutModifier}V</kbd> 贴图 <kbd>/</kbd> 目录 <kbd>O</kbd> 观测台 <kbd>ESC</kbd> 返回</p></div>
      <div class="settings-bottom">${document.fullscreenEnabled ? `<button data-action="fullscreen">切换全屏 ${icon("open")}</button>` : ""}<button data-action="restart">重播开场动画 ${icon("replay")}</button></div>`,
    graphics: `<div class="settings-list"><label><div><strong>性能优先</strong><span>降低三维画质和渲染分辨率，保留完整动效</span></div><input type="checkbox" data-pref="superPerformance" ${prefs.superPerformance ? "checked" : ""}/><i class="toggle"></i></label></div>
      ${motionPreferenceNoteMarkup()}${motionSettingsMarkup(prefs.motion, prefs.motionPreset)}${qualityMarkup(prefs.rendering)}`,
  });
  return `${pages}<div class="modal-bottom"><span>RHINE OPTICS ARCHIVE / ${appVersion}</span><span>LBEILC/RhineLabUI & Rhine-Music-Database (MIT)</span></div>`;
}

document.addEventListener("input", (e) => {
  const slider = e.target as HTMLInputElement;
  if (slider.dataset.quality) {
    const output = document.querySelector<HTMLOutputElement>(
      `[data-quality-output="${slider.dataset.quality}"]`,
    );
    if (output) output.value = `${slider.value}%`;
  }
  const volume = e.target as HTMLInputElement;
  if (
    volume.dataset.volume === "musicVolume" ||
    volume.dataset.volume === "soundVolume"
  ) {
    prefs[volume.dataset.volume] = Number(volume.value) / 100;
    volume
      .closest("label")
      ?.querySelector("output")
      ?.replaceChildren(`${volume.value}%`);
    saveAudioPrefs();
  }
  if ((e.target as HTMLElement).id === "archive-search") {
    searchQuery = (e.target as HTMLInputElement).value;
    renderResults();
  }
});
document.addEventListener("change", (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === "pad-layout") { setLayout(el.value); return; }
  if (el.id === "menu-bar-upload") {
    el.disabled = true;
    const enabled = el.checked;
    void setTrayEnabled(biliAccount.loggedIn, enabled)
      .then(() => {
        prefs.menuBar = enabled;
        savePrefs();
      })
      .catch((error) => {
        el.checked = prefs.menuBar;
        notify("菜单栏设置失败 · " + String(error));
      })
      .finally(() => { el.disabled = false; });
    return;
  }
  if (el.id === "quality-preset" && Object.hasOwn(qualityPresets, el.value)) {
    prefs.rendering = { ...qualityPresets[el.value as QualityPreset] };
    savePrefs();
  } else if (el.dataset.quality) {
    const key = el.dataset.quality as keyof RenderQuality;
    prefs.rendering = normalizeQuality({
      ...prefs.rendering,
      [key]: key === "antialias" ? el.value : Number(el.value),
    });
    savePrefs();
  }
  if (el.dataset.pref) {
    const key = el.dataset.pref;
    if (
      key === "sound" ||
      key === "music" ||
      key === "quality" ||
      key === "superPerformance"
    )
      prefs[key] = el.checked;
    if (key === "sound" || key === "music") saveAudioPrefs();
    else savePrefs();
    audio.play("confirm");
  }
  if (el.dataset.motion) {
    const key = el.dataset.motion as MotionKey;
    prefs.motion[key] = el.checked;
    prefs.motionPreset = motionPresetFor(prefs.motion);
    savePrefs();
    const motionRoot = $("#motion-settings");
    const advancedOpen =
      motionRoot.querySelector<HTMLDetailsElement>(".motion-advanced")?.open ??
      false;
    const settingsPanel = motionRoot.closest<HTMLElement>(".settings-modal");
    const scrollTop = settingsPanel?.scrollTop ?? 0;
    motionRoot.outerHTML = motionSettingsMarkup(
      prefs.motion,
      prefs.motionPreset,
    );
    $("#motion-preference-note").outerHTML = motionPreferenceNoteMarkup();
    $("#motion-settings").querySelector<HTMLDetailsElement>(
      ".motion-advanced",
    )!.open = advancedOpen;
    requestAnimationFrame(() => {
      if (settingsPanel) settingsPanel.scrollTop = scrollTop;
      document
        .querySelector<HTMLInputElement>(`[data-motion="${key}"]`)
        ?.focus({ preventScroll: true });
    });
    notify(
      key === "boot"
        ? "开场设置将在下次重播时生效"
        : el.checked
          ? "已启用此动画"
          : "已关闭此动画",
    );
    audio.play("confirm");
  }
  if (el.id === "bili-opt-webp") {
    setConvertWebp(el.checked);
    notify(el.checked ? "已开启上传前自动转 WebP" : "已关闭自动转 WebP，保留原格式");
    return;
  }
  if (el.id === "bili-input-proxy") {
    setProxyPrefix(el.value);
    notify("已更新外部防盗链代理前缀");
    return;
  }
  if (el.id === "ai-select-provider") {
    const providerId = el.value as AiProviderId;
    const preset = AI_PROVIDER_PRESETS[providerId];
    if (preset) {
      const baseEl = document.getElementById("ai-input-base-url") as HTMLInputElement | null;
      const modelEl = document.getElementById("ai-input-model") as HTMLInputElement | null;
      const keyEl = document.getElementById("ai-input-api-key") as HTMLTextAreaElement | null;
      const statusEl = document.getElementById("ai-settings-status");
      if (baseEl) baseEl.value = preset.baseUrl;
      if (modelEl) modelEl.value = preset.defaultModel;
      if (keyEl) keyEl.placeholder = `${preset.keyPlaceholder}（可换行填入多个 Key 自动轮询）`;
      if (statusEl) statusEl.textContent = preset.hint;
    }
    return;
  }
  if (el.id === "ai-select-model" && el.value) {
    const modelEl = document.getElementById("ai-input-model") as HTMLInputElement | null;
    if (modelEl) modelEl.value = el.value;
    return;
  }
});

function readAiConfigFromForm(): AiConfig {
  const prev = getAiConfig();
  const providerEl = document.getElementById("ai-select-provider") as HTMLSelectElement | null;
  const baseEl = document.getElementById("ai-input-base-url") as HTMLInputElement | null;
  const keyEl = document.getElementById("ai-input-api-key") as HTMLTextAreaElement | null;
  const modelEl = document.getElementById("ai-input-model") as HTMLInputElement | null;
  const rpmEl = document.getElementById("ai-input-rpm") as HTMLInputElement | null;
  const retriesEl = document.getElementById("ai-input-retries") as HTMLInputElement | null;
  const fbUrlEl = document.getElementById("ai-input-fallback-url") as HTMLInputElement | null;
  const fbKeyEl = document.getElementById("ai-input-fallback-key") as HTMLInputElement | null;
  const fbModelEl = document.getElementById("ai-input-fallback-model") as HTMLInputElement | null;
  const enabledEl = document.getElementById("ai-opt-enabled") as HTMLInputElement | null;
  const routeEl = document.getElementById("ai-opt-route") as HTMLInputElement | null;
  const dedupEl = document.getElementById("ai-opt-dedup") as HTMLInputElement | null;
  const rawProvider = providerEl?.value ?? prev.providerId;
  const providerId: AiProviderId =
    rawProvider in AI_PROVIDER_PRESETS
      ? (rawProvider as AiProviderId)
      : "custom";
  const parsedRpm = rpmEl ? Number(rpmEl.value) : prev.rpmLimit;
  const parsedRetries = retriesEl ? Number(retriesEl.value) : prev.maxRetries;
  return {
    providerId,
    baseUrl: baseEl?.value.trim() ?? prev.baseUrl,
    apiKey: keyEl?.value.trim() ?? prev.apiKey,
    model: modelEl?.value.trim() ?? prev.model,
    enabled: enabledEl ? enabledEl.checked : prev.enabled,
    autoRouteTrack: routeEl ? routeEl.checked : prev.autoRouteTrack,
    dedupEnabled: dedupEl ? dedupEl.checked : prev.dedupEnabled,
    rpmLimit: Number.isFinite(parsedRpm)
      ? Math.max(0, Math.min(60, Math.round(parsedRpm)))
      : prev.rpmLimit,
    maxRetries: Number.isFinite(parsedRetries)
      ? Math.max(0, Math.min(5, Math.round(parsedRetries)))
      : prev.maxRetries,
    fallbackBaseUrl: fbUrlEl?.value.trim() ?? prev.fallbackBaseUrl,
    fallbackApiKey: fbKeyEl?.value.trim() ?? prev.fallbackApiKey,
    fallbackModel: fbModelEl?.value.trim() ?? prev.fallbackModel,
  };
}

window.addEventListener("vault-error", e => notify("保存失败 · " + (e as CustomEvent).detail));

let importQueue = Promise.resolve();
function handleAlbumFiles(files: FileList | File[], background = false) {
  const batch = Array.from(files);
  importQueue = importQueue.then(() => importBatch(batch,background)).catch(error=>{
    notify("归档失败 · " + String(error));
    if (background) void trayStatus("归档失败 · " + String(error));
  });
  return importQueue;
}
async function importBatch(files: File[], background: boolean) {
  const currentCat =
    archiveColumns[fileLocation(selected).lane] ?? archiveColumns[0];
  const added = await ingestUploadedFiles(files, currentCat, background ? message => {
    void trayStatus(message);
    if (!document.hidden) notify(message);
  } : notify, () => {
    // Each prepend shifts the selected record, including during a long batch.
    selected++;
    columnMemory.forEach((index,lane) => { if (index != null) columnMemory[lane] = index + 1; });
  });
  if (background && added.length) {
    scene?.select(selected);
    updateSelection();
    if (modal === "search" || modal === "saved") renderResults();
    if (modal === "observatory") refreshObservatory();
    return;
  }
  if (added.length > 0) {
    closeModal(() => {
      select(0);
      scene?.refreshSelectedPhoto(0);
      openFile();
    });
  }
}

document.addEventListener("submit", (e) => {
  const form = (e.target as Element)?.closest<HTMLFormElement>("#photo-edit-form");
  if (!form) return;
  e.preventDefault();
  const r = records[selected];
  if (!r) return;
  const title = ($("#edit-photo-title") as HTMLInputElement).value.trim() || r.title;
  const category = ($("#edit-photo-category") as HTMLSelectElement).value;
  const tagsRaw = (document.getElementById("edit-photo-tags") as HTMLInputElement | null)?.value ?? "";
  const tags = Array.from(
    new Set(
      tagsRaw
        .split(/[,，]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
  const note = ($("#edit-photo-note") as HTMLTextAreaElement).value.trim();
  updatePhotoRecord(r.id, { title, category, abstract: note, tags });
  void savePersistedAlbum(records);
  updateSelection();
  scene?.refreshSelectedPhoto(selected);
  renderDetail();
  notify("图像档案已更新并保存");
});

async function confirmLocalRemoval(sources: string[]) {
  const local = sources.filter(source => source.startsWith("vault:")).length;
  return !local || confirmArchiveChange(`将移除 ${sources.length} 条档案，其中 ${local} 条使用本机原图。没有其他档案引用的原图也将删除。继续吗？`);
}

document.addEventListener("click", async (e) => {
  const themeButton = (e.target as Element).closest<HTMLElement>(
    "[data-color-theme]",
  );
  if (themeButton) {
    prefs.colorTheme =
      themeButton.dataset.colorTheme === "dark" ? "dark" : "light";
    savePrefs();
    return;
  }
  if (!started) return;
  if (modalClosing) return;

  const target = e.target as Element;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>(".catalog-tools[open]")) {
    if (!menu.contains(target)) {
      menu.open = false;
    }
  }
  const obs = target.closest<HTMLElement>("[data-obs-track],[data-obs-tone],[data-obs-tag]");
  if (obs && modal === "observatory") {
    const {obsTrack,obsTone,obsTag} = obs.dataset;
    modal = "search";
    privateOnly = true;
    filter = archiveColumns[Number(obsTrack)] ?? "全部档案";
    colorFilter = (obsTone as ColorTone) || "all";
    tagFilter = obsTag || "";
    renderModal();
    return;
  }
  const colBtn = target.closest<HTMLElement>("[data-col-action]");
  if (colBtn) {
    e.stopPropagation();
    const act = colBtn.dataset.colAction;
    if (act === "save") {
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement>("[data-col-input]"),
      );
      const nextNames = inputs.map((el) => el.value.trim());
      if (!renameArchiveColumns(nextNames)) {
        notify("分类名称不能重复或为空，请检查后重试");
        return;
      }
      filter = "全部档案";
      void savePersistedAlbum(records);
      updateSelection();
      notify("已保存自定义相册分类名称");
      if (modal === "settings") renderModal();
    } else if (act === "reset") {
      resetArchiveColumns();
      filter = "全部档案";
      void savePersistedAlbum(records);
      updateSelection();
      notify("已恢复默认相册分类名称");
      if (modal === "settings") renderModal();
    }
    return;
  }

  const aiQueueBtn = target.closest<HTMLElement>("[data-ai-queue-action]");
  if (aiQueueBtn) {
    e.stopPropagation();
    const act = aiQueueBtn.dataset.aiQueueAction;
    if (act === "resume") {
      resumeUnanalyzedRecords(notify);
    } else if (act === "stop") {
      stopAiQueue(notify);
    }
    return;
  }

  const fbPresetBtn = target.closest<HTMLElement>("[data-ai-fallback-preset]");
  if (fbPresetBtn) {
    e.stopPropagation();
    const kind = fbPresetBtn.dataset.aiFallbackPreset;
    const urlEl = document.getElementById("ai-input-fallback-url") as HTMLInputElement | null;
    const modelEl = document.getElementById("ai-input-fallback-model") as HTMLInputElement | null;
    const keyEl = document.getElementById("ai-input-fallback-key") as HTMLInputElement | null;
    if (kind === "nvidia_nim") {
      if (urlEl) urlEl.value = AI_PROVIDER_PRESETS.nvidia_nim.baseUrl;
      if (modelEl) modelEl.value = AI_PROVIDER_PRESETS.nvidia_nim.defaultModel;
      notify("已填入 NVIDIA NIM 备用线路，请补充 Key 后点击保存");
    } else if (kind === "ollama") {
      if (urlEl) urlEl.value = "http://localhost:11434/v1";
      if (modelEl) modelEl.value = "qwen2.5vl:7b";
      if (keyEl) keyEl.value = "";
      notify("已填入本机 Ollama 备用线路（零限流、免 Key），请点击保存");
    } else if (kind === "clear") {
      if (urlEl) urlEl.value = "";
      if (modelEl) modelEl.value = "";
      if (keyEl) keyEl.value = "";
      notify("已清空备用线路，点击保存生效");
    }
    return;
  }

  const aiBtn = target.closest<HTMLElement>("[data-ai-action]");
  if (aiBtn) {
    e.stopPropagation();
    const act = aiBtn.dataset.aiAction;
    const statusEl = document.getElementById("ai-settings-status");
    const cfg = readAiConfigFromForm();
    if (act === "save") {
      void setAiConfig(cfg)
        .then(() => {
          if (statusEl) statusEl.textContent = "已保存 AI 配置至本机 (0600 权限)。";
          notify("已保存光学 AI 配置");
          audio.play("confirm");
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (statusEl) statusEl.textContent = `保存失败：${msg}`;
          notify(`保存 AI 配置失败：${msg}`);
        });
    } else if (act === "fetch-models") {
      if (statusEl) statusEl.textContent = "正在拉取可用模型列表（优先置顶视觉模型）…";
      void setAiConfig(cfg)
        .then(() => listAiModels(cfg.baseUrl, cfg.apiKey))
        .then((models) => {
          cachedAiModels = models;
          const scrollPanel = document.querySelector<HTMLElement>(".settings-modal");
          const prevScroll = scrollPanel?.scrollTop ?? 0;
          if (modal === "settings") {
            renderModal();
            requestAnimationFrame(() => {
              const nextPanel = document.querySelector<HTMLElement>(".settings-modal");
              if (nextPanel) nextPanel.scrollTop = prevScroll;
              const s = document.getElementById("ai-settings-status");
              if (s) {
                s.textContent =
                  models.length > 0
                    ? `已拉取 ${models.length} 个模型（VL / Vision 视觉模型已置顶）：${models.slice(0, 3).join(" / ")}`
                    : "接口返回 200，但模型列表为空，请手动输入模型名称。";
              }
            });
          }
          notify(`已拉取 ${models.length} 个可用模型`);
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (statusEl) statusEl.textContent = `拉取模型失败：${msg}`;
          notify(`拉取模型失败：${msg}`);
        });
    } else if (act === "test") {
      if (statusEl) statusEl.textContent = "正在测试接口连通性与 Key 有效性…";
      void listAiModels(cfg.baseUrl, cfg.apiKey)
        .then((models) => {
          if (models.length > 0) cachedAiModels = models;
          const msg = `连通成功！共发现 ${models.length} 个模型，当前设定：${cfg.model || "未填写"}`;
          if (statusEl) statusEl.textContent = msg;
          notify("光学 AI 接口连通正常");
          audio.play("confirm");
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (statusEl) statusEl.textContent = `连通失败：${msg}`;
          notify(`AI 接口测试失败：${msg}`);
        });
    }
    return;
  }

  const colorBtn = target.closest<HTMLElement>("[data-color-filter]");
  if (colorBtn || target.closest('[data-action="clear-facets"]')) {
    colorFilter = (colorBtn?.dataset.colorFilter as ColorTone | "all") ?? "all";
    if (!colorBtn) tagFilter = "";
    renderResults();
    return;
  }

  const hexBtn = target.closest<HTMLElement>("[data-copy-hex]");
  if (hexBtn) {
    e.stopPropagation();
    const hex = hexBtn.dataset.copyHex!;
    void copyWithFeedback(hex, `已复制色值 ${hex}`);
    return;
  }

  const bulkBtn = target.closest<HTMLElement>("[data-bulk-action]");
  if (bulkBtn) {
    e.stopPropagation();
    const act = bulkBtn.dataset.bulkAction;
    if (act === "toggle") {
      bulkMode = !bulkMode;
      bulkTargetIndex = 0;
      $<HTMLSelectElement>("#bulk-target-cat").selectedIndex = 0;
      bulkSelected.clear();
      renderResults();
    } else if (act === "select-all" || act === "clear") {
      if (act === "clear") bulkSelected.clear();
      for (const card of document.querySelectorAll<HTMLElement>(".gallery-card")) {
        setCardSelection(card, act === "select-all");
      }
      syncBulkBar();
    } else if (act === "move") {
      if (bulkSelected.size === 0) {
        notify("请先点选要移动的图片");
        return;
      }
      const catEl = document.getElementById("bulk-target-cat") as HTMLSelectElement | null;
      const targetCat = catEl?.value ?? archiveColumns[0];
      const moved = movePhotoRecordsBatch(bulkSelected, targetCat);
      void savePersistedAlbum(records);
      updateSelection();
      bulkSelected.clear();
      renderResults();
      notify(`已将 ${moved} 张图像移动至「${targetCat}」`);
    } else if (act === "fav") {
      if (bulkSelected.size === 0) {
        notify("请先点选要收藏的图片");
        return;
      }
      for (const id of bulkSelected) saved.add(id);
      try {
        localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
      } catch {}
      $("#saved-count").textContent = String(saved.size).padStart(2, "0");
      notify(`已批量收藏 ${bulkSelected.size} 张图像`);
      bulkSelected.clear();
      renderResults();
    } else if (act === "ai-analyze") {
      if (bulkSelected.size === 0) {
        notify("请先点选要解析的图片");
        return;
      }
      const targets = records.filter((r) => bulkSelected.has(r.id));
      const allDone = targets.every((r) => isRecordAiDone(r));
      enqueueAiRecords(
        targets.map((r) => r.id),
        { force: allDone, notify },
      );
      bulkSelected.clear();
      renderResults();
    } else if (act === "delete") {
      if (bulkSelected.size === 0) {
        notify("请先点选要删除的图片");
        return;
      }
      const count = bulkSelected.size;
      const sources = records.filter(r => bulkSelected.has(r.id)).map(r => r.source);
      if (!(await confirmLocalRemoval(sources))) return;
      for (const id of bulkSelected) saved.delete(id);
      const removedUrls = removePhotoRecordsBatch(bulkSelected);
      bulkSelected.clear();
      try {
        localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
      } catch {}
      $("#saved-count").textContent = String(saved.size).padStart(2, "0");
      void savePersistedAlbum(records);
      void deleteCachedImages(removedUrls);
      select(Math.min(selected, records.length - 1));
      scene?.refreshSelectedPhoto(selected);
      renderResults();
      notify(`已删除 ${count} 张图像并清理本机缓存`);
    }
    return;
  }

  const gridFavBtn = target.closest<HTMLElement>("[data-grid-fav]");
  if (gridFavBtn) {
    e.stopPropagation();
    const id = gridFavBtn.dataset.gridFav!;
    if (saved.has(id)) {
      saved.delete(id);
      notify("已取消收藏");
    } else {
      saved.add(id);
      notify("已加入收藏夹");
    }
    try {
      localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
    } catch {}
    $("#saved-count").textContent = String(saved.size).padStart(2, "0");
    audio.play("confirm");
    if (modal === "saved" && !saved.has(id)) {
      renderResults();
    } else {
      const favorite = saved.has(id);
      gridFavBtn.classList.toggle("is-saved", favorite);
      gridFavBtn.setAttribute("aria-pressed", String(favorite));
      gridFavBtn.title = favorite ? "取消收藏" : "收藏图像";
      gridFavBtn.setAttribute("aria-label", gridFavBtn.title);
    }
    return;
  }

  const gridDelBtn = target.closest<HTMLElement>("[data-grid-del]");
  if (gridDelBtn) {
    e.stopPropagation();
    const id = gridDelBtn.dataset.gridDel!;
    const rec = records.find((r) => r.id === id);
    if (!rec) return;
    if (!(await confirmLocalRemoval([rec.source]))) return;
    removePhotoRecord(id);
    saved.delete(id);
    bulkSelected.delete(id);
    try {
      localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
    } catch {}
    $("#saved-count").textContent = String(saved.size).padStart(2, "0");
    void savePersistedAlbum(records);
    void deleteCachedImages([rec.source]);
    select(Math.min(selected, records.length - 1));
    scene?.refreshSelectedPhoto(selected);
    renderResults();
    notify(`已移除 ${rec.title} 并清理本机缓存`);
    return;
  }

  const gridCopyBtn = target.closest<HTMLElement>("[data-grid-copy]");
  if (gridCopyBtn) {
    e.stopPropagation();
    const rec = records[Number(gridCopyBtn.dataset.gridCopy)];
    if (rec) {
      void copyWithFeedback(rec.source, `已复制直链 · ${rec.title}`);
    }
    return;
  }

  const galleryCard = target.closest<HTMLElement>("[data-result]");
  if (galleryCard) {
    if (bulkMode) {
      const id = galleryCard.dataset.recordId;
      if (id) {
        setCardSelection(galleryCard, !bulkSelected.has(id));
        syncBulkBar();
      }
      return;
    }
    const index = Number(galleryCard.dataset.result);
    const gallery = modal;
    const scroll = $("#search-results").scrollTop;
    const origin = {searchQuery, filter, colorFilter, tagFilter, privateOnly};
    const cursor = photoCursor($("#search-results"),galleryCard);
    closeModal(() => {
      select(index);
      openFile();
      if (gallery !== "search" && gallery !== "saved") return;
      returnToGallery = () => {
        openModal(gallery,origin);
        const grid = $("#search-results");
        grid.scrollTop = scroll;
        if (cursor) restorePhoto(grid,cursor);
      };
    });
    return;
  }

  const copyBtn = target.closest<HTMLElement>("[data-copy-kind]");
  if (copyBtn) {
    const rec = records[selected];
    if (!rec) return;
    const kind = copyBtn.dataset.copyKind as "raw" | "md" | "html" | "proxy";
    const links = buildLinkFormats(rec);
    const labels = {
      raw: "原始直链",
      md: "Markdown",
      html: "防裂图 HTML",
      proxy: "代理外链",
    };
    void copyWithFeedback(links[kind], `已复制 ${labels[kind]}`);
    return;
  }

  const biliBtn = target.closest<HTMLElement>("[data-bili-action]");
  if (biliBtn) {
    e.stopPropagation();
    const act = biliBtn.dataset.biliAction;
    if (act === "start-qr") {
      void startBiliQrFlow(notify, (acc) => {
        biliAccount = acc;
        syncAccountStatusUi();
        if (modal === "settings") renderModal();
      });
    } else if (act === "logout") {
      void logoutBili().then(() => {
        biliAccount = { loggedIn: false };
        syncAccountStatusUi();
        notify("已退出 B 站账号");
        if (modal === "settings") renderModal();
      });
    } else if (act === "save-cookie") {
      const s = (document.getElementById("bili-input-sessdata") as HTMLInputElement | null)?.value ?? "";
      const j = (document.getElementById("bili-input-jct") as HTMLInputElement | null)?.value ?? "";
      if (!s.trim()) {
        notify("请先填写 SESSDATA");
        return;
      }
      void saveBiliCookie(s, j)
        .then((acc) => {
          biliAccount = acc;
          syncAccountStatusUi();
          notify(`已保存 B 站凭证：${acc.uname || "已连接"}`);
          if (modal === "settings") renderModal();
        })
        .catch((err) => notify(err instanceof Error ? err.message : String(err)));
    } else if (act === "export-backup") {
      exportAlbumBackup(notify);
    } else if (act === "import-backup") {
      $<HTMLInputElement>("#album-import-input").click();
    } else if (act === "open-data-dir") {
      void openLocalDataDir()
        .then((dir) => notify(dir ? `已打开数据目录：${dir}` : "仅桌面客户端支持打开本机目录"))
        .catch((err) => notify(err instanceof Error ? err.message : String(err)));
    }
    return;
  }

  const el = target.closest<HTMLElement>("button");
  if (!el) return;
  if (el.dataset.action === "motion-preset") {
    const preset = el.dataset.preset;
    if (preset !== "full" && preset !== "reduced") return;
    prefs.motionPreset = preset;
    prefs.motion = preset === "full" ? fullMotion() : reducedMotion();
    savePrefs();
    renderModal();
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLButtonElement>(
          `[data-action="motion-preset"][data-preset="${prefs.motionPreset}"]`,
        )
        ?.focus({ preventScroll: true }),
    );
    audio.play("confirm");
    return;
  }
  if (el.dataset.select) {
    select(Number(el.dataset.select));
    return;
  }
  if (el.dataset.filter) {
    filter = el.dataset.filter;
    document.querySelectorAll<HTMLElement>("[data-filter]").forEach(b => {
      b.classList.toggle("active", b.dataset.filter === filter);
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
    });
    renderResults();
    return;
  }
  if (el.dataset.tab) {
    setTab(el.dataset.tab);
    return;
  }
  const action = el.dataset.action;
  if (action === "upload") {
    $<HTMLInputElement>("#album-file-input").click();
    return;
  }
  if (action === "quick-copy-raw") {
    const rec = records[selected];
    if (rec) {
      void copyWithFeedback(rec.source, `已复制直链 · ${rec.title}`);
    }
    return;
  }
  if (action === "delete-photo") {
    const rec = records[selected];
    if (!rec) return;
    if (!(await confirmLocalRemoval([rec.source]))) return;
    removePhotoRecord(rec.id);
    saved.delete(rec.id);
    try {
      localStorage.setItem("rhine-saved", JSON.stringify([...saved]));
    } catch {}
    $("#saved-count").textContent = String(saved.size).padStart(2, "0");
    void savePersistedAlbum(records);
    void deleteCachedImages([rec.source]);
    select(Math.min(selected, records.length - 1));
    scene?.refreshSelectedPhoto(selected);
    notify(`已从本机相册移除 ${rec.title} 并清理缓存`);
    return;
  }
  if (action === "toggle-three") {
    void toggleThree();
    return;
  }
  if (action === "sound-preview") audio.play("confirm");
  if (action === "skip") {
    setMode("archive");
    audio.play("confirm");
  }
  if (action === "prev") stepFile(-1);
  if (action === "next") stepFile(1);
  if (action === "column-prev") stepColumn(-1);
  if (action === "column-next") stepColumn(1);
  if (action === "open") openFile();
  if (action === "model-viewer" && mode === "detail" && scene) {
    const activeScene = scene;
    // Safari does not always focus a button when it is tapped. Capture the
    // actual opener so closing the modal reliably restores the right control.
    el.focus({ preventScroll: true });
    viewer ??= new ModelViewer(
      $("#stage"),
      () => {
        audio.setScene(mode);
        audio.play("page-close");
      },
      (sound) => audio.play(sound === "tick" ? "ui-tick" : sound),
    );
    audio.setScene("viewer");
    viewer.setSuperPerformance(superPerformanceEnabled());
    viewer.setQuality(effectiveRenderQuality());
    viewer.setMotion(prefs.motion);
    scene.finishDecryption();
    viewer.open(
      records[selected].id,
      records[selected].title,
      () => activeScene.createAssemblyModel(),
      !motionActive("viewerNavigation"),
    );
    audio.play("page-open");
  }
  if (action === "back") leaveDetail();
  if (action === "observatory" || action === "search" || action === "saved" || action === "settings") {
    if (inputDevice() !== "gamepad") el.focus({ preventScroll: true });
    openModal(action);
  }
  if (action === "close-modal") closeModal();
  if (action === "bookmark") toggleSaved();
  if (action === "ai-analyze-current") {
    const rec = records[selected];
    if (!rec) return;
    void analyzeExistingRecord(rec, notify).then((ok) => {
      if (ok) {
        const nextIdx = Math.max(
          0,
          records.findIndex((item) => item.id === rec.id),
        );
        select(nextIdx);
        scene?.refreshSelectedPhoto(nextIdx);
        renderDetail();
      }
    });
    return;
  }
  if (action === "reset-search") {
    privateOnly = false;
    searchQuery = "";
    filter = "全部档案";
    colorFilter = "all";
    tagFilter = "";
    renderModal();
  }
  if (action === "replay" || action === "restart") {
    replayBoot(true);
  }
  if (action === "enable-motion") {
    prefs.motion = fullMotion();
    prefs.motionPreset = "full";
    savePrefs();
    replayBoot();
  }
  if (action === "fullscreen" && document.fullscreenEnabled) {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void document.documentElement
        .requestFullscreen()
        .catch(() => notify("请使用浏览器的全屏快捷键 F11"));
  }
});

// File inputs, global drag-and-drop, and clipboard image upload
$<HTMLInputElement>("#album-file-input").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    void handleAlbumFiles(input.files);
    input.value = "";
  }
});
$<HTMLInputElement>("#album-import-input").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) {
    void importAlbumBackup(f, notify, (repairs) => {
      applyIdRepairs(repairs);
      bulkMode = false;
      bulkSelected.clear();
      filter = "全部档案";
      select(0);
      scene?.refreshSelectedPhoto(0);
      if (modal) renderModal();
    });
    input.value = "";
  }
});
let dragDepth = 0;
window.addEventListener("dragenter", (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  dragDepth++;
  $("#global-drop-overlay").classList.add("visible");
});
window.addEventListener("dragover", (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
});
window.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) $("#global-drop-overlay").classList.remove("visible");
});
window.addEventListener("drop", (e) => {
  dragDepth = 0;
  $("#global-drop-overlay").classList.remove("visible");
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  void handleAlbumFiles(e.dataTransfer.files);
});
window.addEventListener("paste", (e) => {
  if (
    document.activeElement instanceof HTMLInputElement ||
    document.activeElement instanceof HTMLTextAreaElement
  ) {
    return;
  }
  const items = e.clipboardData?.items;
  if (!items) return;
  const files: File[] = [];
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  if (files.length > 0) {
    e.preventDefault();
    void handleAlbumFiles(files);
  }
});
document.addEventListener("keydown", (e) => {
  if (!started) return;
  if (viewer?.isOpen) return;
  if (playground?.active && !modal) {
    if (e.key === "Escape") {
      e.preventDefault();
      playground.stop();
    } else if (
      [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Enter",
        "/",
      ].includes(e.key) &&
      !(e.target instanceof HTMLButtonElement)
    )
      e.preventDefault();
    return;
  }
  if (modalClosing) {
    e.preventDefault();
    return;
  }
  const typing =
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement;
  if (e.key === "Escape") {
    const menu = document.querySelector<HTMLDetailsElement>(".catalog-tools[open]");
    if (menu) {
      e.preventDefault();
      menu.open = false;
      menu.querySelector("summary")?.focus();
      return;
    }
    if (modal) closeModal();
    else if (mode === "detail") leaveDetail();
    else if (mode === "boot" && ready) {
      setMode("archive");
      audio.play("ui-tick");
    }
    return;
  }
  if (modal && e.key === "Tab") {
    const focusables = [
      ...$("#modal-root").querySelectorAll<HTMLElement>(
        'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',
      ),
    ];
    const visible = focusables.filter(
      (el) =>
        el.tabIndex >= 0 &&
        !el.matches(":disabled") &&
        el.getClientRects().length > 0,
    );
    const first = visible[0],
      last = visible.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === $(".terminal-modal"))) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
    return;
  }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === ",") {
      e.preventDefault();
      if (mode === "boot") setMode("archive");
      if (modal === "settings") closeModal();
      else openModal("settings");
      return;
    }
    if (k === "k" || (k === "f" && !typing)) {
      e.preventDefault();
      focusSearch();
      return;
    }
    if (k === "o" && !modal) {
      e.preventDefault();
      $<HTMLInputElement>("#album-file-input").click();
      return;
    }
    if (k === "w" && modal) {
      e.preventDefault();
      closeModal();
      return;
    }
  }
  if (e.key === "/" && !typing && !mod && ready && (!modal || modal === "search" || modal === "saved")) {
    e.preventDefault();
    focusSearch();
    return;
  }
  if (typing || modal || !ready) return;
  if (
    (e.target as HTMLElement).dataset.tab &&
    ["ArrowLeft", "ArrowRight"].includes(e.key)
  ) {
    e.preventDefault();
    const tabs = ["overview", "notes", "history"];
    setTab(
      tabs[(tabs.indexOf(activeTab) + (e.key === "ArrowRight" ? 1 : 2)) % 3],
    );
    $<HTMLButtonElement>(`[data-tab="${activeTab}"]`).focus();
    return;
  }
  if (e.key?.toLowerCase() === "o" && !mod && !e.altKey) {
    e.preventDefault();
    if (mode === "boot") setMode("archive");
    openModal("observatory");
    return;
  }
  if (e.key === "," && !mod && !e.altKey) {
    e.preventDefault();
    if (mode === "boot") setMode("archive");
    openModal("settings");
  }
  if ((e.key === "u" || e.key === "U") && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    $<HTMLInputElement>("#album-file-input").click();
  }
  if (e.key === "ArrowLeft" && mode !== "boot") {
    e.preventDefault();
    stepColumn(-1);
  }
  if (e.key === "ArrowRight" && mode !== "boot") {
    e.preventDefault();
    stepColumn(1);
  }
  if (["ArrowUp", "ArrowDown"].includes(e.key) && mode !== "boot") {
    e.preventDefault();
    stepFile(e.key === "ArrowUp" ? -1 : 1);
  }
  if (
    e.key === "Enter" &&
    (document.activeElement === document.body ||
      document.activeElement?.id === "detail-content")
  ) {
    e.preventDefault();
    if (mode === "boot") setMode("archive");
    else if (mode === "archive") openFile();
  }
});

const ease = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
function bootFrame(t: number) {
  if (isWallpaper && !scene && frozenTime === null && t >= 21.9) {
    setMode("archive");
    return undefined;
  }
  if (
    isWallpaper &&
    frozenTime === null &&
    t >= ARRAY_OPENING_END &&
    !openingShowsDetail(
      wallpaperHost()?.properties.openingdetail?.value,
      !!workbench?.enabled,
    )
  ) {
    setMode("archive");
    return undefined;
  }
  audio.updateBoot(t, frozenTime !== null);
  const motion = bootSequence.update(t);
  if (workbench?.enabled && frozenTime === null) {
    const end = openingShowsDetail(
      wallpaperHost()?.properties.openingdetail?.value,
      true,
    )
      ? 35
      : ARRAY_OPENING_END;
    if (t > end - 0.35)
      $(".powered").style.opacity = String(1 - ease((t - end + 0.35) / 0.35));
  }
  let step: string = motion.step;
  if (t >= 22) {
    step = "array";
  }
  if (t >= (filmEnabled ? 25.6 : 25.68)) {
    step = "select";
  }
  if (t >= (filmEnabled ? 28.36 : 28.3)) {
    step = "inspect";
  }
  if (step !== lastStep) {
    $("#stage").dataset.boot = step;
    lastStep = step;
  }
  $(".file-title").firstChild!.textContent =
    step === "array"
      ? "SELECTING FILES...".slice(0, Math.max(0, Math.floor((t - 21.94) * 18)))
      : "FILE NUMBER: " + records[selected].id;
  $("#stage").style.setProperty(
    "--entry-opacity",
    String(ease((t - 21.9) / 0.13)),
  );
  $(".callout-rule").style.transform = `scaleX(${ease((t - 22.08) / 0.9)})`;
  if (filmEnabled && t >= 21.9) {
    const f = Math.floor((t+5)*25+1e-5);
    const selecting = [674,676,678,679,681,683,684,686,688,691,691,693,694,696,698];
    const selectedFrames = [765,765,766,767,768,768,769,769,770,771,771,772,773,773,774,775,775,776];
    const dots = f >= 741 ? f-741 : f <= 725 ? f-703 : -1;
    $(".file-title").firstChild!.textContent = f < 764 ?
      "SELECTING FILES".slice(0, selecting.filter(k=>k<=f).length) + ".".repeat(Math.max(0,Math.min(3,1+Math.floor(dots/5)))) :
      ("FILE NUMBER: "+records[selected].id).slice(0,selectedFrames.filter(k=>k<=f).length);
    $(".film-finders").hidden = f < 677 || f > 826;
    $(".callout-rule").style.transform = `scaleX(${(1-(1-Math.max(0,Math.min(1,(f-676)/42)))**3)*(1-ease((f-820)/13))})`;
  }
  const reveal = ease((t - 22) / 0.4),
    lift = ease((t - 26) / 1.8),
    zoom = 0.55 * ease((t - 27.3) / 1.65) + 0.45 * ease((t - 29.0) / 5.0);
  if (t >= (filmEnabled && frozenTime !== null ? 36 : 35)) {
    setMode("detail");
    return undefined;
  }
  return { reveal, lift, zoom, time: t };
}

const inspectionOverlay = new InspectionOverlay();
const documentDecryption = new DocumentDecryption();
// A newly opened archive can introduce another font shard. Re-measure its
// redaction lines after font swap while retaining the current reveal progress.
document.fonts.addEventListener("loadingdone", () =>
  documentDecryption.refresh(),
);

let windowFocused = document.hasFocus();
let lastBgRenderMs = 0;
let modalOpenedMs = 0;
window.addEventListener("blur", () => {
  windowFocused = false;
});
window.addEventListener("focus", () => {
  windowFocused = true;
  lastBgRenderMs = 0;
});

let lastTime = 0,
  frameCount = 0,
  frameStart = performance.now(),
  fps = 0;
function frame(ms: number) {
  if (!wallpaperFrame(ms)) {
    requestAnimationFrame(frame);
    return;
  }
  if (document.hidden) {
    requestAnimationFrame(frame);
    return;
  }
  // macOS battery & GPU optimization: when window is unfocused, throttle loop to ~4 fps.
  if (!windowFocused && mode !== "boot" && ms - lastBgRenderMs < 250) {
    requestAnimationFrame(frame);
    return;
  }
  if (!windowFocused) lastBgRenderMs = ms;

  if (modal && modalOpenedMs === 0) modalOpenedMs = ms;
  else if (!modal) modalOpenedMs = 0;
  // When a full-screen blurred modal is settled, skip redundant WebGL redraws behind it
  // so macOS WebKit does not re-blur an animated 3D canvas while scrolling the gallery.
  const modalPaused3d =
    Boolean(modal) &&
    !modalClosing &&
    modalOpenedMs > 0 &&
    ms - modalOpenedMs > 320;

  workbench?.tick();
  const time = ms / 1000;
  const theme = scene?.themeAmount ?? (prefs.colorTheme === "dark" ? 1 : 0);
  paintTheme(theme);
  viewer?.setTheme(theme);
  playground?.tick(time);
  const cinema =
    mode === "boot" && ready
      ? bootFrame(frozenTime ?? time - bootStart)
      : undefined;
  wallpaperEffects?.update(
    time,
    motionIsReduced(),
    motionActive("pointerParallax"),
  );
  // The calibrated 2D opening fully covers the scene until array entry.
  if (!viewer?.isOpen && !modalPaused3d && (!cinema || cinema.time >= 21.9))
    scene?.update(time, cinema);
  viewer?.update(time);
  if (threeState === "closing" && scene?.presentationHidden) releaseThree();
  playground?.position();
  if (scene && mode === "detail") {
    documentDecryption.update(
      time,
      scene.decryptionFrame,
      !motionActive("documentReveal"),
    );
    $("#detail-content").style.opacity = String(scene.detailVisibility);
    $("#detail-content").style.translate =
      `0 ${(1 - scene.detailVisibility) * 18}px`;
    $("#detail-content").inert = scene.detailVisibility < 0.1;
    if (
      pendingDetailFocus &&
      scene.detailVisibility >= 0.1 &&
      !modal &&
      !viewer?.isOpen
    ) {
      $("#detail-content").focus({ preventScroll: true });
      pendingDetailFocus = false;
    }
  }
  $("#stage").style.setProperty(
    "--detail-shade",
    String(mode === "boot" ? 0 : (scene?.detailVisibility ?? 0)),
  );
  const currentScene = scene;
  if (currentScene)
    inspectionOverlay.render(
      currentScene.decryptionFrame,
      (x, y) => currentScene.projectCard(x, y),
      Boolean(cinema),
      motionActive("modelDecryption") && (!cinema || cinema.time >= 21.9),
    );
  if (Math.floor(time) !== lastTime) {
    lastTime = Math.floor(time);
    updateFooterClock(new Date(), motionActive("rollingNumbers"));
  }
  frameCount++;
  if (ms - frameStart > 1000) {
    fps = (frameCount * 1000) / (ms - frameStart);
    frameStart = ms;
    frameCount = 0;
    $("#three-scene").dataset.fps = String(Math.round(fps));
    $("#three-scene").dataset.renderStats = JSON.stringify(
      scene?.getStats() ?? { loaded: false, drawCalls: 0, triangles: 0 },
    );
  }
  requestAnimationFrame(frame);
}
function bindScene(scene: ArchiveScene, cell?: { lane: number; row: number }) {
  scene.select(selected, cell ? { cell } : undefined);
  scene.onSelect = (i, cell) => {
    if (mode !== "archive" || modal || viewer?.isOpen) return;
    select(i, cell ? { cell } : undefined);
  };
  scene.onNavigate = (axis, direction) => {
    if (mode !== "archive" || modal || viewer?.isOpen) return;
    if (axis === "lane") stepColumn(direction);
    else stepFile(direction);
  };
  scene.onHover = (i) => {
    const label = $("#hover-label");
    if (i === null) {
      label.hidden = true;
      hoverCode.finish();
      hoverTitle.finish();
      return;
    }
    const animated = motionActive("rollingText") && mode === "archive";
    const numbersAnimated =
      motionActive("rollingNumbers") && mode === "archive";
    showArchiveId("hover", records[i].id, !label.hidden && numbersAnimated);
    hoverTitle.update({
      text: records[i].title,
      animated: !label.hidden && animated,
    });
    label.hidden = false;
    // Prepare the first visible value so the next hover can animate immediately.
    hoverCode.update({ animated: numbersAnimated });
    hoverTitle.update({ animated });
  };
}
function syncThreeButton() {
  $("#stage").dataset.threeState = threeState;
  syncWallpaperBackground();
  const button = document.querySelector<HTMLButtonElement>(
    '[data-action="toggle-three"]',
  );
  if (!button) return;
  button.textContent =
    threeState === "loading"
      ? "3D 载入中…"
      : threeState === "closing"
        ? "3D 关闭中…"
        : threeState === "off"
          ? "3D 关闭"
          : "3D 开启";
  button.disabled = threeState === "loading";
  button.setAttribute("aria-pressed", String(threeState === "on"));
  button.title =
    threeState === "off"
      ? "重新载入三维模型"
      : threeState === "closing"
        ? "取消关闭，恢复三维画面"
        : "卸载三维模型，保留 2D 界面";
}
function releaseThree() {
  if (!scene) return;
  resumeCell = { ...scene.getStats().selectedCell };
  resumeSelection = selected;
  viewer?.dispose();
  viewer = undefined;
  scene.dispose();
  scene = undefined;
  if (mode === "detail") {
    $("#detail-content").style.opacity = "1";
    $("#detail-content").style.translate = "0 0";
    $("#detail-content").inert = false;
    documentDecryption.reset($("#detail-content"), true);
  }
  threeState = "off";
  syncThreeButton();
  $("#hover-label").hidden = true;
  delete $("#three-scene").dataset.renderQuality;
  updateQualitySummary();
}
async function toggleThree() {
  if (!isWallpaper || !ready || threeState === "loading") return;
  if (threeState === "closing") {
    scene?.setPresentationVisible(true, !motionActive("surfaceTransitions"));
    threeState = "on";
    syncThreeButton();
    return;
  }
  if (scene) {
    playground?.stop();
    threeState = "closing";
    syncThreeButton();
    scene.setPresentationVisible(false, !motionActive("surfaceTransitions"));
    if (!motionActive("surfaceTransitions")) releaseThree();
    return;
  }
  threeState = "loading";
  syncThreeButton();
  let next: ArchiveScene | undefined;
  try {
    next = new ArchiveScene($("#three-scene"));
    next.renderer.domElement.style.opacity = "0";
    next.setPresentationVisible(false, true);
    await next.load();
    next.setMode(mode === "detail" ? "detail" : "archive");
    bindScene(next, resumeSelection === selected ? resumeCell : undefined);
    next.revealImmediately();
    scene = next;
    scene.setTheme(prefs.colorTheme === "dark", true);
    scene.setArchiveCoverage(
      wallpaperHost()?.properties.archivecoverage?.value === "extra",
    );
    savePrefs();
    scene.setPresentationVisible(true, !motionActive("surfaceTransitions"));
    threeState = "on";
    syncThreeButton();
  } catch (error) {
    next?.dispose();
    scene = undefined;
    threeState = "off";
    syncThreeButton();
    notify("三维模型载入失败，请点击 3D 关闭重试。");
    console.error(error);
  }
}

async function start() {
  try {
    if (isWallpaper) await window.rhineWallpaperPropertiesReady;
    if (
      !isWallpaper ||
      wallpaperHost()?.properties.load3donstartup?.value !== false
    ) {
      scene = new ArchiveScene($("#three-scene"));
      scene.setTheme(prefs.colorTheme === "dark", true);
      scene.setArchiveCoverage(
        wallpaperHost()?.properties.archivecoverage?.value === "extra",
      );
    } else {
      threeState = "off";
      syncThreeButton();
    }
    const [persisted, account] = await Promise.all([
      loadPersistedAlbum(applyIdRepairs).catch(error => {
        throw new Error("档案库读取失败 · " + String(error));
      }),
      getBiliAccount(),
      initAiConfig(),
      scene?.load(),
      loadBootWebfonts(),
      // With unicode-range faces, preload the opening's actual characters,
      // not every font shard. Other archive text loads on demand.
      document.fonts.load(
        "300 20px MiSans",
        "ACCESS WELCOME TO INTERNAL DATABASE",
      ),
      document.fonts.load(
        "400 20px MiSans",
        "身份信息确认请求已接收开始处理权限验证通过欢迎访问莱茵生命内部资料档案编号保密级别商业区选择档案：0123456789",
      ),
      document.fonts.load(
        "600 20px MiSans",
        "SYNTHESIZE INFORMATION ANALYSIS OS",
      ),
      document.fonts.load(
        "700 20px MiSans",
        "RHINE LAB WELCOME TO INTERNAL DATABASE",
      ),
    ]);
    if (persisted) replaceAllRecords(persisted);
    biliAccount = account;
    syncAccountStatusUi();
    if (scene) bindScene(scene);
    savePrefs();
    ready = true;
    select(0);
    scene?.refreshSelectedPhoto(0);
    if (entry) entry.ready();
    else {
      completeStartup(false);
    }
    syncAiQueueUi(getAiQueueSnapshot());
    if (isTauriDesktop()) void installTray(biliAccount.loggedIn, isWindows || prefs.menuBar, files => handleAlbumFiles(files, true))
      .catch(error => notify("系统托盘初始化失败 · " + String(error)));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("档案库读取失败")) {
      $("#loading").innerHTML = `<div class="error-state"><strong>ARCHIVE OFFLINE</strong><p>${escapeHtml(error.message)}</p><button onclick="location.reload()">重新读取 ↗</button></div>`;
      return;
    }
    console.error(error);
    $("#loading").innerHTML =
      '<div class="error-state"><strong>CONNECTION INTERRUPTED</strong><p>三维档案资源未能载入。请确认浏览器已启用硬件加速，然后重新连接。</p><button onclick="location.reload()">RECONNECT →</button></div>';
  }
}
function completeStartup(silent: boolean) {
  if (started || !ready) return;
  started = true;
  if (silent) {
    prefs.sound = false;
    prefs.music = false;
    saveAudioPrefs();
  }
  audio.releaseEntry();
  audio.restartBoot();
  const fade = motionActive("boot") ? 600 : 0;
  bootStart =
    performance.now() / 1000 -
    (reviewParams.has("time") ? Number(reviewParams.get("time")) : 1.76);
  if (!reviewParams.has("time")) bootStart += fade / 1000;
  if (reviewParams.get("boot") === "1" || reviewParams.has("time")) {
    setMode("boot");
  } else {
    setMode(reviewParams.get("scene") === "detail" ? "detail" : "archive");
  }
  if (isWallpaper && wallpaperHost()?.properties.boot?.value === false)
    setMode("archive");
  $("#stage").inert = false;
  $(".mobile-entry").inert = false;
  loading.classList.add("loaded");
  loading.inert = true;
  setTimeout(() => {
    const restoreFocus =
      loading.contains(document.activeElement) ||
      document.activeElement === document.body;
    loading.remove();
    if (entry && restoreFocus) {
      const skip = $("#skip");
      const target =
        mode === "boot"
          ? skip.getClientRects().length
            ? skip
            : $(".mobile-entry")
          : $(".read-file");
      target.focus({ preventScroll: true });
    }
  }, fade);
  requestAnimationFrame(frame);
  // Do not compete with entry audio/font downloads. Full offline installation
  // begins after startup is complete and remains atomic.
  setTimeout(() => void initPwa(notify), 1500);
}
updateSelection();
const customBackground = isWallpaper
  ? new WallpaperBackground($("#stage"), notify)
  : undefined;
function syncWallpaperBackground(retry = false) {
  customBackground?.update(
    wallpaperHost()?.properties ?? {},
    mode !== "boot" && (threeState === "off" || threeState === "loading"),
    !motionActive("surfaceTransitions"),
    retry,
  );
}
if (isWallpaper) {
  const apply = (properties: WallpaperProperties) => {
    const theme = properties.colortheme?.value;
    if (theme === "light" || theme === "dark") prefs.colorTheme = theme;
    scene?.setArchiveCoverage(
      properties.archivecoverage?.value === "extra" ||
        wallpaperHost()?.properties.archivecoverage?.value === "extra",
    );
    for (const key of ["sound", "music"] as const)
      if (typeof properties[key]?.value === "boolean")
        prefs[key] = properties[key].value as boolean;
    if (typeof properties.reduced?.value === "boolean") {
      prefs.motion = properties.reduced.value ? reducedMotion() : fullMotion();
      prefs.motionPreset = motionPresetFor(prefs.motion);
    }
    for (const key of ["soundVolume", "musicVolume"] as const) {
      const value = properties[key.toLowerCase()]?.value;
      if (typeof value === "number" && Number.isFinite(value))
        prefs[key] = Math.max(0, Math.min(1, value / 100));
    }
    const qualityProperties = { ...wallpaperHost()?.properties, ...properties };
    if (
      Object.keys(properties).some(
        (key) => key === "renderquality" || key.startsWith("quality"),
      )
    )
      prefs.rendering = wallpaperQuality(qualityProperties, prefs.rendering);
    savePrefs();
    if (
      properties.customwallpaperfile ||
      properties.customwallpaper?.value === true
    )
      syncWallpaperBackground(true);
    if (properties.boot?.value === false && started && mode === "boot")
      setMode("archive");
    // Keep an already-open settings surface in sync without replacing focused controls.
    document
      .querySelectorAll<HTMLInputElement>("[data-pref]")
      .forEach((input) => {
        const key = input.dataset.pref as
          "sound" | "music" | "quality" | "superPerformance";
        if (key in prefs) input.checked = prefs[key];
      });
    document
      .querySelectorAll<HTMLInputElement>("[data-motion]")
      .forEach((input) => {
        input.checked = prefs.motion[input.dataset.motion as MotionKey];
      });
    document
      .querySelectorAll<HTMLElement>('[data-action="motion-preset"]')
      .forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.preset === prefs.motionPreset),
        );
      });
    const note = document.querySelector("#motion-preference-note");
    if (note) note.outerHTML = motionPreferenceNoteMarkup();
    for (const key of ["soundVolume", "musicVolume"] as const) {
      const input = document.querySelector<HTMLInputElement>(
        `[data-volume="${key}"]`,
      );
      if (input) {
        input.value = String(Math.round(prefs[key] * 100));
        input
          .closest("label")
          ?.querySelector("output")
          ?.replaceChildren(`${input.value}%`);
      }
    }
  };
  window.addEventListener("rhine-wallpaper-properties", (event) =>
    apply((event as CustomEvent<WallpaperProperties>).detail),
  );
  let pausedAt: number | undefined;
  const pause = () => {
    const paused = wallpaperHost()?.paused ?? false;
    if (paused && pausedAt === undefined) pausedAt = performance.now();
    if (!paused && pausedAt !== undefined) {
      if (started && mode === "boot")
        bootStart += (performance.now() - pausedAt) / 1000;
      pausedAt = undefined;
    }
    audio.setHostPaused(paused);
  };
  window.addEventListener("rhine-wallpaper-pause", pause);
  apply(wallpaperHost()?.properties ?? {});
  pause();
}
if (isWallpaper) {
  workbench = new Workbench(
    $("#stage"),
    () => {
      if (ready && mode !== "boot") setMode("archive");
    },
    (lane) => {
      if (ready && !modal) select(columnMemory[lane]);
    },
  );
  workbench.setMotion(prefs.motion);
  playground = new ArchivePlayground(
    $("#stage"),
    () => scene,
    () => ({
      enabled: !!workbench?.enabled && mode === "archive" && ready,
      paused:
        Boolean(modal) ||
        modalClosing ||
        Boolean(wallpaperHost()?.paused) ||
        document.hidden,
      reduced: motionIsReduced(),
    }),
    (value) => {
      musicSuppressed = value;
      configureAudio();
    },
    () => audio.play("tick"),
  );
  wallpaperEffects = new WallpaperEffects($("#stage"), () => scene);
  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-workbench-mode]",
    );
    if (button)
      closeModal(() => {
        workbench!.setEnabled(button.dataset.workbenchMode === "workbench");
      });
  });
}
void start();
onInputDevice(paintHints);
enableGamepad(key => {
  if (!started) {
    if (key === "accept") document.querySelector<HTMLElement>(".error-state button")?.click();
    return;
  }
  if (!ready || modalClosing) return;
  if (viewer?.isOpen) return viewer.gamepad(key);
  if (modal) return navigatePanel($(".terminal-modal"),key);
  if (playground?.active) {
    if (key === "back") playground.stop();
    return;
  }
  if (mode === "boot") {
    if (key === "accept" || key === "back" || key === "menu") $("#skip").click();
    return;
  }
  if (key === "menu") return openModal("settings");
  if (key === "view") return openModal("observatory");
  if (mode === "detail") {
    if (key === "back") return leaveDetail();
    if (key === "north") return toggleSaved();
    if (key === "west") return $(".viewer-open").click();
    if (key === "accept" && document.activeElement === $("#detail-content")) return $(".viewer-open").click();
    return navigatePanel($("#detail-ui"), key);
  }
  if (key === "west") openModal("search");
  if (key === "north") openModal("saved");
  if (key === "accept") openFile();
  if (key === "left" || key === "prev") stepColumn(-1);
  if (key === "right" || key === "next") stepColumn(1);
  if (key === "up" || key === "out") stepFile(-1);
  if (key === "down" || key === "in") stepFile(1);
});
// Deterministic review controls: the running application, never a video surrogate.
Object.assign(window, {
  rhine: {
    // The review button supplies a real user activation. Preferences stay local to this preview.
    playBootPreview: async (music = false) => {
      if (!ready || !navigator.userActivation.isActive) return false;
      const request = ++audioPreviewRequest;
      audioPreview = true;
      audio.configure({ ...prefs, sound: true, music });
      const unlocked = await audio.unlock();
      if (request !== audioPreviewRequest) return false;
      if (!unlocked) {
        audioPreview = false;
        configureAudio();
        return false;
      }
      replayBoot(true);
      return true;
    },
    seek: (t: number) => {
      setMode("boot");
      bootStart = performance.now() / 1000 - t;
      lastStep = "";
    },
    archive: () => setMode("archive"),
    detail: () => openFile(),
    select: (i: number) => select(i),
    stats: () => ({
      ...scene?.getStats(),
      threeState,
      fps: Math.round(fps),
      mode,
      ready,
      startup: started ? "started" : "loading",
      motion: { reduced: motionIsReduced(), preset: prefs.motionPreset },
      bootTime:
        mode === "boot"
          ? started
            ? (frozenTime ?? performance.now() / 1000 - bootStart) + 5
            : 6.76
          : null,
      selected: records[selected].id,
      saved: [...saved],
      audio: audio.stats(),
      wallpaper: isWallpaper ? wallpaperHost() : null,
    }),
  },
});
if (import.meta.hot) import.meta.hot.dispose(() => audio.dispose());
