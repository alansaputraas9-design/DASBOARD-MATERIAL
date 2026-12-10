import { fetchPublicGoogleSheetCsv } from './sheetsService';

export const PEMAKAIAN_SPREADSHEET_ID =
  '1Z6wRc7mBuYO-cJ6MtaD8HvUblFSftl5JL394a1nsLRw';

export type SheetQuarter = 'TW I' | 'TW II' | 'TW III' | 'TW IV';

export interface PemakaianSheetTab {
  id: string;
  gid: string;
  sheetName: string;
  monthName: string;
  shortLabel: string;
  quarter: SheetQuarter;
  order: number;
}

export const PEMAKAIAN_SHEET_TABS: PemakaianSheetTab[] = [
  {
    id: 'jan-2026',
    gid: '998488260',
    sheetName: 'JAN 2026',
    monthName: 'Januari 2026',
    shortLabel: 'JAN',
    quarter: 'TW I',
    order: 1,
  },
  {
    id: 'feb-2026',
    gid: '1511299888',
    sheetName: 'FEB 2026',
    monthName: 'Februari 2026',
    shortLabel: 'FEB',
    quarter: 'TW I',
    order: 2,
  },
  {
    id: 'mar-2026',
    gid: '1093923729',
    sheetName: 'MAR2026',
    monthName: 'Maret 2026',
    shortLabel: 'MAR',
    quarter: 'TW I',
    order: 3,
  },
  {
    id: 'apr-2026',
    gid: '910582977',
    sheetName: 'APR2026',
    monthName: 'April 2026',
    shortLabel: 'APR',
    quarter: 'TW II',
    order: 4,
  },
  {
    id: 'mei-2026',
    gid: '1420587398',
    sheetName: 'MEI2026',
    monthName: 'Mei 2026',
    shortLabel: 'MEI',
    quarter: 'TW II',
    order: 5,
  },
  {
    id: 'juni-2026',
    gid: '1993054747',
    sheetName: 'JUNI2026',
    monthName: 'Juni 2026',
    shortLabel: 'JUN',
    quarter: 'TW II',
    order: 6,
  },
  {
    id: 'juli-2026',
    gid: '570696065',
    sheetName: 'JULI2026',
    monthName: 'Juli 2026',
    shortLabel: 'JUL',
    quarter: 'TW III',
    order: 7,
  },
  {
    id: 'agus-2026',
    gid: '588641371',
    sheetName: 'AGUS2026',
    monthName: 'Agustus 2026',
    shortLabel: 'AGU',
    quarter: 'TW III',
    order: 8,
  },
  {
    id: 'sept-2026',
    gid: '1740620273',
    sheetName: 'SEPT2026',
    monthName: 'September 2026',
    shortLabel: 'SEP',
    quarter: 'TW III',
    order: 9,
  },
  {
    id: 'okt-2026',
    gid: '410640151',
    sheetName: 'OKT2026',
    monthName: 'Oktober 2026',
    shortLabel: 'OKT',
    quarter: 'TW IV',
    order: 10,
  },
  {
    id: 'nov-2026',
    gid: '2039754835',
    sheetName: 'NOV2026',
    monthName: 'November 2026',
    shortLabel: 'NOV',
    quarter: 'TW IV',
    order: 11,
  },
  {
    id: 'des-2026',
    gid: '1944571660',
    sheetName: 'DES2026',
    monthName: 'Desember 2026',
    shortLabel: 'DES',
    quarter: 'TW IV',
    order: 12,
  },
];

export type MaterialCategoryGroup = 'APP' | 'HAR';

export interface DailyMaterialFlow {
  day: number;
  masuk: number;
  keluar: number;
}

export interface PemakaianMaterialRow {
  id: string;
  no: number;
  kode: string;
  nama: string;
  satuan: string;
  group: MaterialCategoryGroup;
  saldoAwal: number;
  jumlahMasuk: number;
  jumlahKeluar: number;
  saldoAkhir: number;
  daily: DailyMaterialFlow[];
  activeDaysMasuk: number;
  activeDaysKeluar: number;
}

export interface PemakaianDailyMutation {
  id: string;
  day: number;
  group: MaterialCategoryGroup;
  kode: string;
  nama: string;
  satuan: string;
  type: 'masuk' | 'keluar';
  qty: number;
  runningSaldoAfter: number;
}

export interface PemakaianSheetSummary {
  totalItems: number;
  appCount: number;
  harCount: number;
  activeCount: number;
  totalAwal: number;
  totalMasuk: number;
  totalKeluar: number;
  totalAkhir: number;
  appMasuk: number;
  appKeluar: number;
  appAkhir: number;
  harMasuk: number;
  harKeluar: number;
  harAkhir: number;
}

export interface PemakaianSheetData {
  tab: PemakaianSheetTab;
  up3Label: string;
  unitLabel: string;
  titleLabel: string;
  periodLabel: string;
  saldoAwalLabel: string;
  saldoAkhirLabel: string;
  items: PemakaianMaterialRow[];
  dailyMutations: PemakaianDailyMutation[];
  summary: PemakaianSheetSummary;
  fetchedAt: Date;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows;
}

function parseNum(raw: string | undefined): number {
  if (!raw) return 0;
  let cleaned = String(raw).trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return 0;
  cleaned = cleaned.replace(/[^\d.,-]/g, '');
  if (!cleaned || cleaned === '-') return 0;

  if (cleaned.includes('.') && cleaned.includes(',')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (
      parts.length === 2 &&
      parts[1] &&
      parts[1].length === 3 &&
      parts[0].length <= 3
    ) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (
      parts.length > 2 ||
      (parts[1] && parts[1].length === 3 && parts[0].length <= 3)
    ) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function detectCategoryGroup(row: string[]): MaterialCategoryGroup | null {
  const col0 = (row[0] || '').trim();
  const col1 = (row[1] || '').trim();
  if (col0 || col1) return null;
  const joined = row
    .slice(0, 5)
    .join(' ')
    .replace(/\s+/g, '')
    .toUpperCase();
  if (joined === 'APP') return 'APP';
  if (joined === 'HAR') return 'HAR';
  return null;
}

export function parsePemakaianSheetCsv(
  csvText: string,
  tab: PemakaianSheetTab
): PemakaianSheetData {
  const rows = parseCsvRows(csvText);

  let up3Label = 'UP3 MAKASSAR SELATAN';
  let unitLabel = 'ULP KALEBAJENG';
  let titleLabel = 'DAFTAR PEMAKAIAN MATERIAL GUDANG ULP KALEBAJENG';
  let periodLabel = `BULAN ${tab.monthName.toUpperCase()}`;
  let saldoAwalLabel = 'SALDO AWAL';
  let saldoAkhirLabel = `SALDO AKHIR ${tab.monthName.toUpperCase()}`;

  let headerIdx = -1;
  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const row = rows[r] || [];
    const c0 = (row[0] || '').trim().toUpperCase();
    const c1 = (row[1] || '').trim().toUpperCase();
    const c2 = (row[2] || '').trim().toUpperCase();

    if (c0 === 'NO' && c1 === 'KODE' && c2.includes('NAMA')) {
      headerIdx = r;
      if (row[4]) saldoAwalLabel = row[4].trim();
      break;
    }

    if (c0.includes('UP3')) up3Label = (row[0] || '').trim();
    if (c0.includes('ULP')) unitLabel = (row[0] || '').trim();
    if (c0.includes('DAFTAR PEMAKAIAN')) titleLabel = (row[0] || '').trim();
    if (c0.startsWith('BULAN ')) periodLabel = (row[0] || '').trim();
  }

  const emptySummary: PemakaianSheetSummary = {
    totalItems: 0,
    appCount: 0,
    harCount: 0,
    activeCount: 0,
    totalAwal: 0,
    totalMasuk: 0,
    totalKeluar: 0,
    totalAkhir: 0,
    appMasuk: 0,
    appKeluar: 0,
    appAkhir: 0,
    harMasuk: 0,
    harKeluar: 0,
    harAkhir: 0,
  };

  if (headerIdx === -1) {
    return {
      tab,
      up3Label,
      unitLabel,
      titleLabel,
      periodLabel,
      saldoAwalLabel,
      saldoAkhirLabel,
      items: [],
      dailyMutations: [],
      summary: emptySummary,
      fetchedAt: new Date(),
    };
  }

  const headerRow = rows[headerIdx] || [];
  let totalMasukCol = headerRow.findIndex((c) =>
    c.toUpperCase().includes('JUMLAH MASUK')
  );
  let totalKeluarCol = headerRow.findIndex((c) =>
    c.toUpperCase().includes('JUMLAH PEMAKAIAN')
  );
  let saldoAkhirCol = headerRow.findIndex((c) =>
    c.toUpperCase().includes('SALDO AKHIR')
  );

  if (totalMasukCol === -1) totalMasukCol = 67;
  if (totalKeluarCol === -1) totalKeluarCol = 68;
  if (saldoAkhirCol === -1) saldoAkhirCol = 69;

  if (headerRow[saldoAkhirCol]) {
    saldoAkhirLabel = headerRow[saldoAkhirCol].trim();
  }

  const dayColsStart = 5; // Day 1 Masuk=5, Keluar=6 ... Day 31 Masuk=65, Keluar=66
  const items: PemakaianMaterialRow[] = [];
  const dailyMutations: PemakaianDailyMutation[] = [];
  let currentGroup: MaterialCategoryGroup = 'APP';

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const col0 = (row[0] || '').trim();
    const col0Upper = col0.toUpperCase();

    // Stop before archived 2024 template tables lower down in the sheet
    if (
      col0Upper.includes('PT.PLN') ||
      col0Upper.includes('WILAYAH SULSELRABAR') ||
      col0Upper.includes('DAFTAR PEMAKAIAN MATERIAL') ||
      (col0Upper === 'NO' && (row[1] || '').trim().toUpperCase() === 'KODE')
    ) {
      break;
    }

    const sec = detectCategoryGroup(row);
    if (sec) {
      currentGroup = sec;
      continue;
    }

    const kode = (row[1] || '').trim();
    const nama = (row[2] || '').trim();
    const satuan = (row[3] || '').trim() || 'BH';
    if (!kode || !nama) continue;

    const no = Number(col0) || items.length + 1;
    const saldoAwal = parseNum(row[4]);

    const daily: DailyMaterialFlow[] = [];
    let sumMasukDays = 0;
    let sumKeluarDays = 0;
    let activeDaysMasuk = 0;
    let activeDaysKeluar = 0;
    let runningSaldo = saldoAwal;

    for (let d = 0; d < 31; d++) {
      const mCol = dayColsStart + d * 2;
      const kCol = mCol + 1;
      const masuk = parseNum(row[mCol]);
      const keluar = parseNum(row[kCol]);
      daily.push({ day: d + 1, masuk, keluar });

      sumMasukDays += masuk;
      sumKeluarDays += keluar;
      if (masuk > 0) activeDaysMasuk++;
      if (keluar > 0) activeDaysKeluar++;

      if (masuk > 0) {
        runningSaldo += masuk;
        dailyMutations.push({
          id: `${tab.id}-${kode}-${r}-d${d + 1}-m`,
          day: d + 1,
          group: currentGroup,
          kode,
          nama,
          satuan,
          type: 'masuk',
          qty: masuk,
          runningSaldoAfter: runningSaldo,
        });
      }

      if (keluar > 0) {
        runningSaldo -= keluar;
        dailyMutations.push({
          id: `${tab.id}-${kode}-${r}-d${d + 1}-k`,
          day: d + 1,
          group: currentGroup,
          kode,
          nama,
          satuan,
          type: 'keluar',
          qty: keluar,
          runningSaldoAfter: runningSaldo,
        });
      }
    }

    const sheetMasuk = parseNum(row[totalMasukCol]);
    const sheetKeluar = parseNum(row[totalKeluarCol]);
    const jumlahMasuk =
      sheetMasuk > 0 || sumMasukDays === 0 ? sheetMasuk : sumMasukDays;
    const jumlahKeluar =
      sheetKeluar > 0 || sumKeluarDays === 0 ? sheetKeluar : sumKeluarDays;

    const rawSaldoAkhir = row[saldoAkhirCol];
    const saldoAkhir =
      rawSaldoAkhir !== undefined && rawSaldoAkhir.trim() !== ''
        ? parseNum(rawSaldoAkhir)
        : Math.max(0, saldoAwal + jumlahMasuk - jumlahKeluar);

    items.push({
      id: `${tab.id}-${currentGroup}-${kode}-${r}`,
      no,
      kode,
      nama,
      satuan,
      group: currentGroup,
      saldoAwal,
      jumlahMasuk,
      jumlahKeluar,
      saldoAkhir,
      daily,
      activeDaysMasuk,
      activeDaysKeluar,
    });
  }

  dailyMutations.sort(
    (a, b) => a.day - b.day || (a.type === 'masuk' ? -1 : 1)
  );

  const summary = items.reduce<PemakaianSheetSummary>(
    (acc, item) => {
      acc.totalItems++;
      if (item.group === 'APP') {
        acc.appCount++;
        acc.appMasuk += item.jumlahMasuk;
        acc.appKeluar += item.jumlahKeluar;
        acc.appAkhir += item.saldoAkhir;
      } else {
        acc.harCount++;
        acc.harMasuk += item.jumlahMasuk;
        acc.harKeluar += item.jumlahKeluar;
        acc.harAkhir += item.saldoAkhir;
      }
      if (item.jumlahMasuk > 0 || item.jumlahKeluar > 0) {
        acc.activeCount++;
      }
      acc.totalAwal += item.saldoAwal;
      acc.totalMasuk += item.jumlahMasuk;
      acc.totalKeluar += item.jumlahKeluar;
      acc.totalAkhir += item.saldoAkhir;
      return acc;
    },
    { ...emptySummary }
  );

  return {
    tab,
    up3Label,
    unitLabel,
    titleLabel,
    periodLabel,
    saldoAwalLabel,
    saldoAkhirLabel,
    items,
    dailyMutations,
    summary,
    fetchedAt: new Date(),
  };
}

export async function fetchPemakaianSheetTab(
  tab: PemakaianSheetTab
): Promise<PemakaianSheetData> {
  const csvText = await fetchPublicGoogleSheetCsv(
    PEMAKAIAN_SPREADSHEET_ID,
    tab.gid,
    tab.sheetName
  );
  return parsePemakaianSheetCsv(csvText, tab);
}

export async function fetchAllPemakaianSheets(): Promise<
  Record<string, PemakaianSheetData>
> {
  const results = await Promise.allSettled(
    PEMAKAIAN_SHEET_TABS.map((tab) => fetchPemakaianSheetTab(tab))
  );
  const byGid: Record<string, PemakaianSheetData> = {};
  for (const res of results) {
    if (res.status === 'fulfilled') {
      byGid[res.value.tab.gid] = res.value;
    }
  }
  return byGid;
}
