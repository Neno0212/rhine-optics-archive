const levels = ["总览", "紧凑", "标准", "大图"];
const key = "rhine-gallery-zoom";
const clamp = (n: number) => Math.max(0, Math.min(levels.length - 1, n));
let zoom = 2;
try {
  const value = Number(localStorage.getItem(key) ?? zoom);
  if (Number.isInteger(value) && value === clamp(value)) zoom = value;
} catch {
  // The in-memory preference still works with blocked storage.
}

export const zoomControls = `<div class="gallery-zoom" role="group" aria-label="缩略图大小">
  <span class="zoom-name"></span>
  <button type="button" data-zoom-out aria-label="缩小缩略图" title="缩小缩略图"><span data-pad-slot="out"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 1h4v4H1zM6 1h4v4H6zM11 1h4v4h-4zM1 6h4v4H1zM6 6h4v4H6zM11 6h4v4h-4zM1 11h4v4H1zM6 11h4v4H6zM11 11h4v4h-4z"/></svg></button>
  <span class="zoom-scale">
    <span class="zoom-ticks" aria-hidden="true">${levels.map(() => "<i></i>").join("")}</span>
    <input type="range" min="0" max="${levels.length - 1}" step="1" aria-label="缩略图大小"/>
  </span>
  <button type="button" data-zoom-in aria-label="放大缩略图" title="放大缩略图"><span data-pad-slot="in"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z"/></svg></button>
</div>`;

export function bindGalleryZoom(grid: HTMLElement) {
  const controls =
    grid.parentElement!.querySelector<HTMLElement>(".gallery-zoom")!;
  const input = controls.querySelector("input")!;
  const smaller = controls.querySelector<HTMLButtonElement>("[data-zoom-out]")!;
  const larger = controls.querySelector<HTMLButtonElement>("[data-zoom-in]")!;

  function paint() {
    grid.dataset.zoom = String(zoom);
    controls.querySelector(".zoom-name")!.textContent = levels[zoom];
    input.value = String(zoom);
    controls.style.setProperty(
      "--zoom-position",
      `${(zoom / (levels.length - 1)) * 100}%`,
    );
    input.setAttribute("aria-valuetext", levels[zoom]);
    smaller.disabled = zoom === 0;
    larger.disabled = zoom === levels.length - 1;
  }
  paint();

  // Resize in place. Retain the photo beneath the gesture, or a central
  // photo for the footer control, even when the whole stage is scaled.
  function resize(next: number, x?: number, y?: number) {
    next = clamp(next);
    if (zoom === next) return;
    const box = grid.getBoundingClientRect();
    const scale = box.height / grid.offsetHeight || 1;
    const px = x ?? box.left + box.width * 0.45;
    const py = y ?? box.top + box.height * 0.4;
    const anchor = document.elementFromPoint(px, py)?.closest(".gallery-card");
    const keep =
      (x !== undefined || grid.scrollTop > 0) && anchor && grid.contains(anchor)
        ? anchor
        : null;
    const before = keep?.getBoundingClientRect();
    zoom = next;
    paint();
    if (keep && before) {
      const after = keep.getBoundingClientRect();
      const fraction = (py - before.top) / before.height;
      grid.scrollTop += (after.top + fraction * after.height - py) / scale;
    }
    try {
      localStorage.setItem(key, String(zoom));
    } catch {
      /* Session only. */
    }
  }

  input.oninput = () => resize(input.valueAsNumber);
  smaller.onclick = () => resize(zoom - 1);
  larger.onclick = () => resize(zoom + 1);

  // Pinches arrive as Ctrl+wheel in Chromium and gesture events in WKWebView.
  let accumulated = 0;
  let last = 0;
  grid.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      if (e.timeStamp - last > 240 || accumulated * delta < 0) accumulated = 0;
      last = e.timeStamp;
      accumulated += delta;
      if (Math.abs(accumulated) >= 32) {
        resize(zoom - Math.sign(accumulated), e.clientX, e.clientY);
        accumulated = 0;
      }
    },
    { passive: false },
  );
  let start = zoom;
  grid.addEventListener(
    "gesturestart",
    (e) => {
      e.preventDefault();
      start = zoom;
    },
    { passive: false },
  );
  grid.addEventListener(
    "gesturechange",
    (e) => {
      e.preventDefault();
      const { scale, clientX, clientY } = e as MouseEvent & { scale: number };
      if (scale > 0)
        resize(
          start + Math.round(Math.log(scale) / Math.log(1.38)),
          clientX,
          clientY,
        );
    },
    { passive: false },
  );
}
