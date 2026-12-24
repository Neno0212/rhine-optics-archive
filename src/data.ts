import { ALBUM_COLUMNS, type PhotoRecord } from "./album-types";
import { DEMO_RECORDS } from "./demo-artworks";

export type ArchiveRecord = PhotoRecord;

export const archiveColumns: string[] = [...ALBUM_COLUMNS];
export const categories: string[] = ["全部档案", ...ALBUM_COLUMNS];

export const records: PhotoRecord[] = DEMO_RECORDS.map((r) => ({ ...r }));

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
      item.category = archiveColumns[0];
    }
    records.push(item);
  }
  if (records.length === 0) {
    for (const demo of DEMO_RECORDS) records.push({ ...demo });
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
    records.push({ ...DEMO_RECORDS[0] });
  }
  return true;
}

export function updatePhotoRecord(
  id: string,
  patch: Partial<Pick<PhotoRecord, "title" | "category" | "abstract" | "tags">>,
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
  return rec;
}
