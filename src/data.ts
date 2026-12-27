import { ALBUM_COLUMNS, type PhotoRecord } from "./album-types";
import { DEMO_RECORDS } from "./demo-artworks";

export type ArchiveRecord = PhotoRecord;

const COLUMNS_STORAGE_KEY = "rhine-optics-columns";

function loadInitialColumns(): string[] {
  try {
    const raw = localStorage.getItem(COLUMNS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length === ALBUM_COLUMNS.length &&
        parsed.every((s) => typeof s === "string" && s.trim().length > 0)
      ) {
        return parsed.map((s) => s.trim());
      }
    }
  } catch {}
  return [...ALBUM_COLUMNS];
}

export const archiveColumns: string[] = loadInitialColumns();
export const categories: string[] = ["全部档案", ...archiveColumns];

export const records: PhotoRecord[] = DEMO_RECORDS.map((r) => {
  const idx = (ALBUM_COLUMNS as readonly string[]).indexOf(r.category);
  return { ...r, category: idx >= 0 ? archiveColumns[idx] : archiveColumns[0] };
});

export function renameArchiveColumns(nextNames: string[]): boolean {
  if (nextNames.length !== archiveColumns.length) return false;
  const cleaned = nextNames.map((s, i) => s.trim() || ALBUM_COLUMNS[i]);
  if (new Set(cleaned).size !== cleaned.length) return false;
  const mapping = new Map<string, string>();
  archiveColumns.forEach((oldName, i) => mapping.set(oldName, cleaned[i]));
  for (const rec of records) {
    const mapped = mapping.get(rec.category);
    if (mapped) rec.category = mapped;
  }
  archiveColumns.splice(0, archiveColumns.length, ...cleaned);
  categories.splice(0, categories.length, "全部档案", ...cleaned);
  try {
    localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {}
  return true;
}

export function resetArchiveColumns(): boolean {
  return renameArchiveColumns([...ALBUM_COLUMNS]);
}

export function columnFiles(lane: number): number[] {
  const safeLane =
    ((lane % archiveColumns.length) + archiveColumns.length) %
    archiveColumns.length;
  const colName = archiveColumns[safeLane];
  const matched = records
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => record.category === colName)
    .map(({ index }) => index);
  if (matched.length > 0) return matched;
  return records.length > 0 ? [0] : [];
}

export function fileLocation(index: number) {
  const safeIndex = Math.max(0, Math.min(records.length - 1, index));
  const rec = records[safeIndex];
  let lane = rec ? archiveColumns.indexOf(rec.category) : 0;
  if (lane < 0) lane = 0;
  const files = columnFiles(lane);
  const pos = files.indexOf(safeIndex);
  const row = 12 + (pos >= 0 ? pos : 0);
  return { lane, row, slot: lane * 32 + row };
}

export function fileAtSlot(slot: number) {
  const lane = Math.floor(slot / 32);
  const files = columnFiles(lane);
  if (files.length === 0) return 0;
  return files[Math.max(0, Math.min(files.length - 1, (slot % 32) - 12))];
}

export function nextPhotoId(): string {
  let maxNum = 0;
  for (const r of records) {
    const m = /(\d+)$/.exec(r.id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `X-${String(maxNum + 1).padStart(3, "0")}`;
}

export function replaceAllRecords(next: PhotoRecord[]) {
  records.length = 0;
  for (const item of next) {
    if (!archiveColumns.includes(item.category)) {
      const legacyIdx = (ALBUM_COLUMNS as readonly string[]).indexOf(item.category);
      item.category = legacyIdx >= 0 ? archiveColumns[legacyIdx] : archiveColumns[0];
    }
    records.push(item);
  }
  if (records.length === 0) {
    for (const demo of DEMO_RECORDS) {
      const idx = (ALBUM_COLUMNS as readonly string[]).indexOf(demo.category);
      records.push({
        ...demo,
        category: idx >= 0 ? archiveColumns[idx] : archiveColumns[0],
      });
    }
  }
}

export function prependPhotoRecord(record: PhotoRecord): number {
  records.unshift(record);
  return 0;
}

export function removePhotoRecord(id: string): boolean {
  const idx = records.findIndex((r) => r.id === id);
  if (idx < 0) return false;
  records.splice(idx, 1);
  if (records.length === 0) {
    records.push({ ...DEMO_RECORDS[0], category: archiveColumns[0] });
  }
  return true;
}

export function removePhotoRecordsBatch(ids: Set<string>): string[] {
  const removedUrls: string[] = [];
  for (let i = records.length - 1; i >= 0; i--) {
    if (ids.has(records[i].id)) {
      removedUrls.push(records[i].source);
      records.splice(i, 1);
    }
  }
  if (records.length === 0) {
    records.push({ ...DEMO_RECORDS[0], category: archiveColumns[0] });
  }
  return removedUrls;
}

export function movePhotoRecordsBatch(ids: Set<string>, targetCategory: string): number {
  if (!archiveColumns.includes(targetCategory)) return 0;
  let count = 0;
  for (const rec of records) {
    if (ids.has(rec.id) && rec.category !== targetCategory) {
      rec.category = targetCategory;
      count++;
    }
  }
  return count;
}

export function updatePhotoRecord(
  id: string,
  patch: Partial<
    Pick<
      PhotoRecord,
      | "title"
      | "category"
      | "abstract"
      | "tags"
      | "ocrText"
      | "palette"
      | "colorTone"
      | "dhash"
      | "aiAnalyzed"
      | "aiStatus"
      | "aiError"
      | "findings"
    >
  >,
): PhotoRecord | null {
  const rec = records.find((r) => r.id === id);
  if (!rec) return null;
  if (patch.title !== undefined) {
    rec.title = patch.title;
    rec.en = patch.title.toUpperCase();
  }
  if (patch.category !== undefined && archiveColumns.includes(patch.category)) {
    rec.category = patch.category;
  }
  if (patch.abstract !== undefined) rec.abstract = patch.abstract;
  if (patch.tags !== undefined) rec.tags = patch.tags;
  if (patch.ocrText !== undefined) rec.ocrText = patch.ocrText;
  if (patch.palette !== undefined) rec.palette = patch.palette;
  if (patch.colorTone !== undefined) rec.colorTone = patch.colorTone;
  if (patch.dhash !== undefined) rec.dhash = patch.dhash;
  if (patch.aiAnalyzed !== undefined) rec.aiAnalyzed = patch.aiAnalyzed;
  if (patch.aiStatus !== undefined) rec.aiStatus = patch.aiStatus;
  if ("aiError" in patch) rec.aiError = patch.aiError;
  if (patch.findings !== undefined) rec.findings = patch.findings;
  return rec;
}
