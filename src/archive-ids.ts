// Match the desktop migration in vault.rs. Reserve the entire original range
// before assigning new IDs, including records later in an unsorted backup.
export type IdRepair = [previous: string, replacement: string];

export function idAllocator(rows: readonly { id: string }[]) {
  let last = 0;
  for (const { id } of rows) {
    const n = /^X-\d+$/.test(id) ? Number(id.slice(2)) : NaN;
    if (Number.isSafeInteger(n)) last = Math.max(last, n);
  }
  return () => {
    if (!Number.isSafeInteger(++last)) throw new Error("档案编号超出安全范围");
    return "X-" + String(last).padStart(3, "0");
  };
}

export function repairDuplicateIds(rows: { id: string }[]): IdRepair[] {
  const next = idAllocator(rows);
  const seen = new Set<string>();
  const repairs: IdRepair[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) {
      const id = next();
      repairs.push([row.id, id]);
      row.id = id;
    }
    seen.add(row.id);
  }
  return repairs;
}

export function carryFavorites(saved: Set<string>, repairs: IdRepair[]) {
  for (const [previous, replacement] of repairs) {
    if (saved.has(previous)) saved.add(replacement);
  }
}

// Keep the printed NO. prefix for standard archive numbers. Imported IDs
// retain their exact spelling, even after a change of album order.
export function printedNumber(id: string) {
  return /^X-\d{3,}$/.test(id) ? "NO." + id.slice(2) : id;
}
