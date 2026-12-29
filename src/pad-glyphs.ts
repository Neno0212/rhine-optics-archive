import type { PadFamily } from "./pad-input";

// All marks share a 24-unit vertical axis. Paths keep the symbols independent
// of the system font, fallback glyph metrics and inherited letter spacing.
function glyph(label: string, shape: string, width = 24) {
  return `<svg class="pad-glyph" role="img" aria-label="${label}" focusable="false" width="${width}" height="24" viewBox="0 0 ${width} 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="miter" stroke-linecap="square">${shape}</svg>`;
}
function face(label: string, path: string) {
  return glyph(
    label,
    `<path class="pad-letter" d="${path}" transform="translate(12 12) scale(1.12) translate(-12 -12)" stroke-width="2"/>`,
  );
}
const letters = {
  L: "M0 0V9H6",
  R: "M0 9V0H3.5a2.45 2.45 0 0 1 0 4.9H0m3.2 0L6.3 9",
  B: "M0 0H3.5C6.7 0 6.7 4.3 3.5 4.3H0M3.5 4.3C7 4.3 7 9 3.5 9H0V0",
  T: "M0 0H6M3 0V9",
  "1": "M.6 2.2 3.1 0V9M.6 9H5.6",
  "2": "M0 2.2C.6 -1.3 6 -.7 6 2.3Q6 3.7 4.5 5L0 9H6",
};
const shoulderOutlines = {
  upper: { L: "1,8 7,2 33,2 33,22 1,22", R: "1,2 27,2 33,8 33,22 1,22" },
  lower: { L: "1,2 33,2 33,22 7,22 1,16", R: "1,2 33,2 33,16 27,22 1,22" },
};
function shoulder(side: "L" | "R", suffix: "B" | "T" | "1" | "2") {
  const row = suffix === "T" || suffix === "2" ? "lower" : "upper";
  return glyph(
    side + suffix,
    `<polygon points="${shoulderOutlines[row][side]}" fill="currentColor" stroke="none"/>
    <g transform="translate(9 7.5)" stroke="var(--theme-panel)" stroke-width="1.9">
      <path d="${letters[side]}"/><path transform="translate(10 0)" d="${letters[suffix]}"/>
    </g>`,
    34,
  );
}
function stick(side: "L" | "R") {
  return glyph(
    side === "L" ? "左摇杆" : "右摇杆",
    `<path transform="translate(9 5)" d="${letters[side]}" stroke-width="2"/><path d="M5 18H19" stroke-width="3"/>`,
  );
}
export function glyphsFor(family: PadFamily) {
  const ps = family === "ps";
  // PS contours span y=5..19 after scaling. Before scale, the square caps
  // extend the cross by √2 and the 60° miter extends the apex by 2 units.
  return {
    accept: ps
      ? face("交叉", "M7.164 7.164L16.836 16.836M7.164 16.836L16.836 7.164")
      : face("A", "M7.4 17.2 11.6 6.8H12.4L16.6 17.2M9.1 13.8H14.9"),
    back: ps
      ? face("圆圈", "M17.25 12a5.25 5.25 0 1 1-10.5 0 5.25 5.25 0 1 1 10.5 0")
      : face(
          "B",
          "M8 6.8H12.2C16.7 6.8 16.7 11.8 12.2 11.8H8M12.2 11.8C17.2 11.8 17.2 17.2 12.2 17.2H8V6.8",
        ),
    west: ps
      ? face("方块", "M6.75 6.75H17.25V17.25H6.75Z")
      : face("X", "M8 6.9 16 17.1M16 6.9 8 17.1"),
    north: ps
      ? face("三角", "M12 7.75 17.485 17.25H6.515Z")
      : face("Y", "M7.5 6.8 12 12.5 16.5 6.8M12 12.5V17.2"),
    prev: shoulder("L", ps ? "1" : "B"),
    next: shoulder("R", ps ? "1" : "B"),
    out: shoulder("L", ps ? "2" : "T"),
    in: shoulder("R", ps ? "2" : "T"),
    menu: glyph(
      ps ? "Options" : "Menu",
      '<path d="M4 6H20M4 12H20M4 18H20" stroke-width="2.5"/>',
    ),
    view: ps
      ? glyph(
          "Share / Create",
          '<path d="M12 3V6M5 6 7 8M19 6 17 8" stroke-width="2"/><path d="M9 10H15V22H9Z" fill="currentColor" stroke="none"/>',
        )
      : glyph(
          "View",
          '<path d="M2 4H16V8H7V14H2ZM9 10H22V20H9Z" fill="currentColor" stroke="none"/>',
        ),
    move: glyph(
      "方向键",
      '<path d="M9 2H15V9H22V15H15V22H9V15H2V9H9Z" fill="currentColor" stroke="none"/>',
    ),
    adjust: glyph(
      "左右",
      '<path d="M9 6 2 12 9 18ZM15 6 22 12 15 18Z" fill="currentColor" stroke="none"/>',
    ),
    left: stick("L"),
    right: stick("R"),
  };
}
export type Glyphs = ReturnType<typeof glyphsFor>;
export function hint(symbol: string, label: string) {
  return `<span class="pad-action">${symbol}<span>${label}</span></span>`;
}
