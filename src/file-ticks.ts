// Use album positions to move the window, but retain the global record indices
// for selection. At either end the window stops scrolling before the highlight.
export function fileTickWindow(files: readonly number[], current: number) {
  const limit = 5;
  const start = Math.max(
    0,
    Math.min(current - Math.floor(limit / 2), files.length - limit),
  );
  return {
    start,
    visible: files.slice(start, start + limit),
    canStep: files.length > 1,
  };
}
