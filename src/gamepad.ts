import { family, PadReader, type PadFamily, type PadKey } from "./pad-input";

type Layout = PadFamily | "auto";
type Device = "keyboard" | "gamepad";
let layout: Layout = "auto";
const storageKey = "rhine-pad-layout";
try {
  const value = localStorage.getItem(storageKey);
  if (value === "ps" || value === "xbox") layout = value;
} catch {
  /* Storage is optional. */
}
let detected: PadFamily = "xbox";
let device: Device = "keyboard";
const listeners = new Set<() => void>();
export const inputDevice = () => device;
export const padFamily = () => (layout === "auto" ? detected : layout);
export function onInputDevice(fn: () => void) {
  listeners.add(fn);
  fn();
  return () => {
    listeners.delete(fn);
  };
}
function update() {
  if (device === "gamepad") document.documentElement.dataset.pad = padFamily();
  else delete document.documentElement.dataset.pad;
  for (const fn of listeners) fn();
}
export function layoutOptions() {
  const names = { auto: "自动识别", xbox: "Xbox", ps: "PlayStation" };
  return Object.entries(names)
    .map(
      ([id, name]) =>
        `<option value="${id}"${id === layout ? " selected" : ""}>${name}</option>`,
    )
    .join("");
}
export function setLayout(value: string) {
  if (value !== "auto" && value !== "ps" && value !== "xbox") return;
  layout = value;
  try {
    localStorage.setItem(storageKey, layout);
  } catch {
    /* Session only. */
  }
  update();
}

export function enableGamepad(handle: (key: PadKey) => void) {
  if (!navigator.getGamepads) return;
  const readers = new Map<number, PadReader>();
  let frame = 0;
  let activeIndex = -1;
  function leave() {
    if (device === "keyboard") return;
    device = "keyboard";
    activeIndex = -1;
    update();
  }
  function release() {
    readers.forEach((reader) => reader.reset());
    leave();
  }
  function poll(now: number) {
    frame = 0;
    if (document.hidden || !document.hasFocus()) {
      release();
      return;
    }
    let pads: (Gamepad | null)[];
    try {
      pads = navigator.getGamepads();
    } catch {
      release();
      return;
    }
    const connected = new Set<number>();
    let handled = false;
    for (const pad of pads) {
      if (!pad?.connected || pad.mapping !== "standard") continue;
      connected.add(pad.index);
      let reader = readers.get(pad.index);
      if (!reader) {
        reader = new PadReader();
        readers.set(pad.index, reader);
      }
      const key = reader.sample(pad, now);
      if (!key || handled) continue;
      handled = true;
      const next = family(pad.id);
      activeIndex = pad.index;
      if (device !== "gamepad" || detected !== next) {
        detected = next;
        device = "gamepad";
        update();
      }
      handle(key);
    }
    for (const index of readers.keys())
      if (!connected.has(index)) readers.delete(index);
    if (!connected.has(activeIndex)) leave();
    if (connected.size) start();
  }
  function start() {
    if (!frame) frame = requestAnimationFrame(poll);
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.isTrusted) release();
    },
    true,
  );
  window.addEventListener("pointerdown", release, true);
  window.addEventListener(
    "pointermove",
    (e) => {
      if (
        device === "gamepad" &&
        e.pointerType === "mouse" &&
        (e.movementX || e.movementY)
      )
        release();
    },
    { passive: true },
  );
  window.addEventListener("wheel", release, { passive: true });
  window.addEventListener("blur", release);
  window.addEventListener("focus", start);
  document.addEventListener("visibilitychange", () =>
    document.hidden ? release() : start(),
  );
  window.addEventListener("gamepadconnected", start);
  window.addEventListener("gamepaddisconnected", (e) => {
    readers.delete(e.gamepad.index);
    if (activeIndex === e.gamepad.index) leave();
  });
  start();
}
