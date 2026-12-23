export interface SheetMonthlyRefEntry {
  ym: string;
  entries: number;
  collected: number;
  cumulative: number;
}

/**
 * Exact Oct 2024 – Dec 2026 month-wise collection figures exported from the
 * IDS Google Sheet `App_Dashboard` tab (`IDS_09d17c75`).
 * Note: Total monthly deposits Oct'24–Nov'26 = ৳6,76,000; Dec'26 = ৳20,000; Grand Total = ৳6,96,000.
 */
export const SHEET_MONTHLY_COLLECTION_REF: SheetMonthlyRefEntry[] = [
  { ym: '2024-10', entries: 10, collected: 20000, cumulative: 20000 },
  { ym: '2024-11', entries: 10, collected: 20000, cumulative: 40000 },
  { ym: '2024-12', entries: 13, collected: 38000, cumulative: 78000 },
  { ym: '2025-01', entries: 12, collected: 24000, cumulative: 102000 },
  { ym: '2025-02', entries: 10, collected: 20000, cumulative: 122000 },
  { ym: '2025-03', entries: 16, collected: 32000, cumulative: 154000 },
  { ym: '2025-04', entries: 13, collected: 26000, cumulative: 180000 },
  { ym: '2025-05', entries: 13, collected: 26000, cumulative: 206000 },
  { ym: '2025-06', entries: 13, collected: 26000, cumulative: 232000 },
  { ym: '2025-07', entries: 13, collected: 26000, cumulative: 258000 },
  { ym: '2025-08', entries: 13, collected: 26000, cumulative: 284000 },
  { ym: '2025-09', entries: 13, collected: 26000, cumulative: 310000 },
  { ym: '2025-10', entries: 13, collected: 26000, cumulative: 336000 },
  { ym: '2025-11', entries: 13, collected: 26000, cumulative: 362000 },
  { ym: '2025-12', entries: 13, collected: 26000, cumulative: 388000 },
  { ym: '2026-01', entries: 14, collected: 28000, cumulative: 416000 },
  { ym: '2026-02', entries: 13, collected: 26000, cumulative: 442000 },
  { ym: '2026-03', entries: 13, collected: 26000, cumulative: 468000 },
  { ym: '2026-04', entries: 13, collected: 26000, cumulative: 494000 },
  { ym: '2026-05', entries: 13, collected: 26000, cumulative: 520000 },
  { ym: '2026-06', entries: 13, collected: 26000, cumulative: 546000 },
  { ym: '2026-07', entries: 13, collected: 26000, cumulative: 572000 },
  { ym: '2026-08', entries: 13, collected: 26000, cumulative: 598000 },
  { ym: '2026-09', entries: 13, collected: 26000, cumulative: 624000 },
  { ym: '2026-10', entries: 13, collected: 26000, cumulative: 650000 },
  { ym: '2026-11', entries: 13, collected: 26000, cumulative: 676000 },
  { ym: '2026-12', entries: 13, collected: 20000, cumulative: 696000 },
];

export const SHEET_MONTHLY_REF_MAP: ReadonlyMap<string, SheetMonthlyRefEntry> = new Map(
  SHEET_MONTHLY_COLLECTION_REF.map((row) => [row.ym, row])
);

export const SHEET_HIST_END_MONTH = '2026-11';
