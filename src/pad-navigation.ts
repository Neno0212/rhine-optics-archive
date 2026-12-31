import { inputDevice, padFamily } from "./gamepad";
import { glyphsFor, hint, type Glyphs } from "./pad-glyphs";
import { gridStep, type PadKey } from "./pad-input";

const query = (selector: string, scope: ParentNode = document) =>
  scope.querySelector<HTMLElement>(selector);
const controls = "button, select, summary, a[href], input, textarea";
function items(scope: ParentNode, selector = controls) {
  return [...scope.querySelectorAll<HTMLElement>(selector)].filter(
    (el) =>
      !el.matches(
        ":disabled,[aria-disabled=true],[type=hidden],[type=file], [data-grid-del], [data-grid-copy], [data-grid-fav], [data-action=delete-photo], [data-bulk-action=delete]",
      ) &&
      !el.closest("[hidden],[inert]") &&
      el.getClientRects().length &&
      getComputedStyle(el).visibility === "visible",
  );
}
// WebKit can suppress :focus-visible after pointer input. Keep one explicit
// controller cursor and drop it immediately on a switch back to pointer/keys.
function markCurrent(el?: HTMLElement) {
  query("[data-pad-current]")?.removeAttribute("data-pad-current");
  if (el && inputDevice() === "gamepad") el.dataset.padCurrent = "";
}
export function focusPad(el?: HTMLElement | null) {
  if (!el) return;
  el.focus({ preventScroll: true });
  if (el === document.activeElement) markCurrent(el);
  // On short displays a large thumbnail can fill the entire grid. Anchor
  // oversized cards at the bottom to keep the caption and focus corners visible.
  const card = el.closest<HTMLElement>(".gallery-card");
  const grid = card?.parentElement;
  const block =
    card && grid && card.offsetHeight > grid.clientHeight ? "end" : "nearest";
  (card ?? el).scrollIntoView({ block, inline: "nearest" });
}

export function focusPanel(panel: HTMLElement) {
  if (inputDevice() !== "gamepad") return;
  focusPad(
    query(
      ".catalog-photo, .empty-results button, .preference-tabs [aria-selected=true], .obs-tones button:enabled",
      panel,
    ) ??
      query(".obs-track:enabled", panel) ??
      query(".page-back", panel),
  );
}

type Cursor = { id?: string; index: number };
const beforeFilter = new WeakMap<HTMLDetailsElement, Cursor>();
export function photoCursor(
  grid: HTMLElement,
  card?: HTMLElement,
): Cursor | undefined {
  if (!card && inputDevice() !== "gamepad") return;
  const photo =
    card ?? document.activeElement?.closest<HTMLElement>(".gallery-card");
  if (!photo || !grid.contains(photo)) return;
  return {
    id: photo.dataset.recordId,
    index: Array.prototype.indexOf.call(grid.children, photo),
  };
}

export function restorePhoto(grid: HTMLElement, cursor: Cursor) {
  const cards = [...grid.children] as HTMLElement[];
  const card =
    cards.find((el) => el.dataset.recordId === cursor.id) ??
    cards[Math.min(cursor.index, cards.length - 1)];
  const button = card?.querySelector("button");
  if (inputDevice() === "gamepad") focusPad(button);
  else button?.focus({ preventScroll: true });
}

function adjust(el: HTMLElement, step: number) {
  if (el instanceof HTMLSelectElement) {
    let i = el.selectedIndex + step;
    while (el.options[i]?.disabled) i += step;
    if (el.options[i]) {
      el.selectedIndex = i;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  }
  if (el instanceof HTMLInputElement && el.type === "range") {
    el.stepUp(step);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  return false;
}

function cycle(list: HTMLElement[], index: number, step: number) {
  if (!list.length) return;
  const target = list[(Math.max(index, 0) + step + list.length) % list.length];
  target.click();
  return target;
}

// Use the control's own click/change handlers, including validation and persistence.
export function navigatePanel(panel: HTMLElement, key: PadKey) {
  const active = document.activeElement as HTMLElement;
  const popup = query(
    ".catalog-filter[open]",
    panel,
  ) as HTMLDetailsElement | null;
  const grid = query(".gallery-grid", panel);
  const card = panel.contains(active)
    ? active.closest<HTMLElement>(".gallery-card")
    : null;
  const step =
    key === "left" || key === "up" || key === "prev" || key === "out" ? -1 : 1;
  const horizontal = key === "left" || key === "right";
  const shoulder = key === "prev" || key === "next";
  const arrow = horizontal || key === "down" || key === "up";
  if (popup && (key === "back" || key === "west")) {
    popup.open = false;
    const cursor = beforeFilter.get(popup);
    beforeFilter.delete(popup);
    if (cursor && grid) restorePhoto(grid, cursor);
    else focusPanel(panel);
    return;
  }
  if (key === "back") {
    query(".page-back", panel)?.click();
    return;
  }
  if (grid && !popup) {
    if (key === "in" || key === "out") {
      query("[data-zoom-" + key + "]", panel)?.click();
      if (card) focusPad(query(".catalog-photo", card));
      return;
    }
    if (shoulder) {
      const filters = items(panel, "[data-filter]");
      cycle(
        filters,
        filters.findIndex((el) => el.matches(".active")),
        step,
      );
      query("[data-filter].active", panel)?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
      grid.scrollTop = 0;
      focusPanel(panel);
      return;
    }
    if (key === "west") {
      const summary = query(".catalog-filter summary", panel)!;
      const cursor = photoCursor(grid);
      if (cursor) beforeFilter.set(summary.closest("details")!, cursor);
      summary.click();
      focusPad(
        query("[data-color-filter][aria-pressed=true]", panel) ??
          query("[data-color-filter]", panel),
      );
      return;
    }
    if (key === "north" && card) {
      query("[data-grid-fav]", card)?.click();
      return;
    }
    if (key === "menu") {
      query(".catalog-manage", panel)?.click();
      return;
    }
    if (arrow && card) {
      const index = Array.prototype.indexOf.call(grid.children, card);
      const columns =
        getComputedStyle(grid).gridTemplateColumns.split(" ").length;
      const next = gridStep(index, grid.childElementCount, columns, key);
      if (next === -1)
        focusPad(
          query("#gallery-bulk-bar:not([hidden]) button", panel) ??
            query("[data-filter].active", panel),
        );
      else if (next === grid.childElementCount)
        focusPad(query(".catalog-manage", panel));
      else focusPad(query(".catalog-photo", grid.children[next]));
      return;
    }
    if (key === "up" && active.closest(".modal-bottom")) {
      focusPad(
        query(
          ".gallery-card:last-child .catalog-photo, .empty-results button",
          grid,
        ),
      );
      return;
    }
    if (key === "down" && active.closest(".catalog-nav,.gallery-bulk-bar")) {
      focusPanel(panel);
      return;
    }
  }
  const tabs = items(panel, '[role="tab"]');
  if (
    tabs.length &&
    (shoulder || (horizontal && active.matches('[role="tab"]')))
  ) {
    const tab = cycle(
      tabs,
      tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"),
      step,
    );
    focusPad(tab);
    return;
  }
  const scope = popup ? query(".catalog-popover", popup)! : panel;
  if (key === "orbitUp" || key === "orbitDown") {
    if (grid && card && !popup) {
      return navigatePanel(panel, key === "orbitUp" ? "up" : "down");
    }
    const scroller = popup
      ? scope
      : (grid ?? query("#detail-content", panel) ?? panel);
    scroller.scrollBy(0, key === "orbitUp" ? -80 : 80);
    return;
  }
  if (!arrow && key !== "accept" && !shoulder) return;
  if (
    key === "accept" &&
    active.matches(".catalog-photo") &&
    grid?.contains(active)
  ) {
    active.click();
    return;
  }
  const list = items(scope).filter(
    (el) =>
      !el.closest(".gallery-card") &&
      !el.matches('[role="tab"][aria-selected=false]'),
  );
  const i = list.indexOf(active);
  if (i < 0) {
    if (grid && !popup) focusPanel(panel);
    else
      focusPad(
        panel.id === "detail-ui"
          ? query(".detail-tabs .active", panel)
          : list[0],
      );
    return;
  }
  if (key === "accept") {
    if (active.matches("select,input[type=range]")) return;
    active.click();
    if (active.matches(".catalog-filter summary"))
      focusPad(query("[data-color-filter]", panel));
    return;
  }
  if (horizontal && adjust(active, step)) return;
  // The all-tones button spans both columns. Vertical presses follow the
  // column of the six samples, then move on to the tag selector.
  if (
    popup &&
    (key === "up" || key === "down") &&
    active.matches("[data-color-filter]")
  ) {
    const tones = items(popup, "[data-color-filter]");
    const index = tones.indexOf(active);
    if (index > 0) {
      const rowTarget = Math.max(0, index + step * 2);
      focusPad(tones[rowTarget] ?? query("#catalog-tag", popup));
      return;
    }
  }
  focusPad(list[(i + step + list.length) % list.length]);
}

export function paintHints() {
  const enabled = inputDevice() === "gamepad";
  if (!enabled) markCurrent();
  const badge = query(".back-button small");
  if (!enabled) {
    if (badge) badge.textContent = "ESC";
    return;
  }
  const p = glyphsFor(padFamily());
  const confirm = hint(p.accept, "确认");
  const back = hint(p.back, "返回");
  const favorite = hint(p.north, "收藏");
  const help: Record<string, string> = {
    archive:
      hint(p.move, "浏览") +
      hint(p.accept, "详情") +
      hint(p.west, "目录") +
      hint(p.north, "收藏夹") +
      hint(p.view, "观测台") +
      hint(p.menu, "设置"),
    gallery: hint(p.west, "筛选") + favorite + confirm + back,
    settings: hint(p.adjust, "调节") + confirm,
    observatory: hint(p.move, "移动") + confirm,
    detail:
      hint(p.prev + p.next, "切页") +
      hint(p.west, "360° 查看") +
      favorite +
      confirm +
      back,
  };
  document.querySelectorAll<HTMLElement>("[data-pad-hint]").forEach((el) => {
    el.innerHTML = help[el.dataset.padHint!];
  });
  document.querySelectorAll<HTMLElement>("[data-pad-slot]").forEach((el) => {
    el.innerHTML = p[el.dataset.padSlot as keyof Glyphs];
  });
  if (badge) badge.innerHTML = p.back;
}
