export type PadFamily = "xbox" | "ps";
export type Direction = "left" | "right" | "up" | "down";
const buttons = [
  "accept",
  "back",
  "west",
  "north",
  "prev",
  "next",
  "out",
  "in",
  "view",
  "menu",
] as const;
export type PadKey =
  | (typeof buttons)[number]
  | Direction
  | "orbitLeft"
  | "orbitRight"
  | "orbitUp"
  | "orbitDown";
export type PadSample = Pick<
  Gamepad,
  "axes" | "buttons" | "id" | "index" | "mapping" | "connected"
>;

export function family(id: string): PadFamily {
  return /dual\s?(sense|shock)|playstation|\bps[45]\b|sony|054c|^wireless controller$/i.test(
    id,
  )
    ? "ps"
    : "xbox";
}

function read(pad: PadSample, held: Set<PadKey>) {
  const keys = new Set<PadKey>();
  const down = (i: number) =>
    pad.buttons[i]?.pressed || pad.buttons[i]?.value > 0.55;
  // Track every held button, including suppressed chords, so releasing Back
  // cannot accidentally activate a still-held confirm button on the new page.
  if (down(1)) keys.add("back");
  buttons.forEach((key, i) => {
    if (down(i)) keys.add(key);
  });
  function stick(offset: number, names: PadKey[]) {
    const x = pad.axes[offset] ?? 0,
      y = pad.axes[offset + 1] ?? 0;
    const horizontal = Math.abs(x) > Math.abs(y);
    const key = names[horizontal ? (x < 0 ? 0 : 1) : y < 0 ? 2 : 3];
    if (Math.max(Math.abs(x), Math.abs(y)) > (held.has(key) ? 0.32 : 0.55))
      keys.add(key);
  }
  if (down(12)) keys.add("up");
  else if (down(13)) keys.add("down");
  else if (down(14)) keys.add("left");
  else if (down(15)) keys.add("right");
  else stick(0, ["left", "right", "up", "down"]);
  stick(2, ["orbitLeft", "orbitRight", "orbitUp", "orbitDown"]);
  return keys;
}

export class PadReader {
  private held = new Set<PadKey>();
  private next = new Map<PadKey, number>();
  private blocked = false;
  reset() {
    this.held.clear();
    this.next.clear();
    this.blocked = true;
  }
  sample(pad: PadSample, now: number) {
    const keys = read(pad, this.held);
    if (this.blocked) {
      this.blocked = keys.size > 0;
      return;
    }
    for (const key of this.held) if (!keys.has(key)) this.next.delete(key);
    const fresh = [...keys].find((key) => !this.held.has(key));
    for (const key of keys) {
      if (!this.held.has(key))
        this.next.set(key, now + (key.startsWith("orbit") ? 55 : 370));
    }
    this.held = keys;
    if (keys.has("back") && fresh !== "back") return;
    if (fresh) return fresh;
    for (const key of keys) {
      if (
        key === "accept" ||
        key === "back" ||
        key === "west" ||
        key === "north" ||
        key === "menu" ||
        key === "view"
      )
        continue;
      if (now >= this.next.get(key)!) {
        this.next.set(key, now + (key.startsWith("orbit") ? 40 : 125));
        return key;
      }
    }
  }
}

export function gridStep(
  index: number,
  size: number,
  columns: number,
  key: Direction,
) {
  if (key === "left") return index % columns ? index - 1 : index;
  if (key === "right")
    return (index + 1) % columns && index + 1 < size ? index + 1 : index;
  if (key === "up") return index < columns ? -1 : index - columns;
  if ((Math.floor(index / columns) + 1) * columns >= size) return size;
  return Math.min(index + columns, size - 1);
}
