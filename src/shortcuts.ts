export const isWindows = /^Win/.test(globalThis.navigator?.platform ?? "");
export const shortcutModifier = isWindows ? "Ctrl+" : "⌘";
export const pasteShortcut = isWindows ? "Ctrl+V" : "Cmd+V";
