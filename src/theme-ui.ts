import "./theme.css";
const palette = {
  ink: ["#222a25", "#edf0df"], muted: ["#626b60", "#b2bcae"],
  line: ["#cccec0", "#536256"], paper: ["#f1f0e7", "#1b221e"],
  panel: ["#f8f7ee", "#222923"], field: ["#e5e7da", "#313d34"],
  strip: ["#e4e6d8", "#313d34"],
  accent: ["#805600", "#efc47b"], marker: ["#d5a348", "#e0b461"],
} as const;
export let darkSurface: boolean | undefined;
function rgb(hex: string) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); }
export function paintTheme(amount: number) {
  // Glass animates continuously. Swap ink and paper together at the midpoint
  // so that foreground and background never pass through the same grey.
  const dark = amount >= 0.5;
  if (darkSurface === dark) return;
  darkSurface = dark;
  const root = document.documentElement;
  root.dataset.darkSurface = String(dark);
  for (const [name, values] of Object.entries(palette)) {
    const value = rgb(values[dark ? 1 : 0]).join(", ");
    root.style.setProperty(`--theme-${name}`, `rgb(${value})`);
    root.style.setProperty(`--theme-${name}-rgb`, value);
  }
}
export function themeSettingsMarkup(dark: boolean) {
  return `<div class="theme-settings"><div><strong>界面配色</strong><span>玻璃阵列随配色逐张过渡</span></div><div class="theme-choices" role="group" aria-label="界面配色"><button data-color-theme="light" aria-pressed="${!dark}">亮色</button><button data-color-theme="dark" aria-pressed="${dark}">暗色</button></div></div>`;
}
