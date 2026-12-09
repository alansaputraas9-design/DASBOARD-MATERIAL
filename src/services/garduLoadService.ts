import {
  fetchPublicGoogleSheetCsv,
  parseDelimitedText,
  parseNumericCell,
} from './sheetsService';

export const GARDU_SPREADSHEET_ID =
  '1zejo6rpXNohREwOklClNjYJh56IHM0FtwJtRFljKMmM';

export interface GarduSheetConfig {
  id: string;
  gid: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const GARDU_SHEETS: GarduSheetConfig[] = [
  {
    id: 'sheet1',
    gid: '416006643',
    label: 'Sheet1 · Monitoring Beban Gardu',
    shortLabel: 'Sheet1 (gid=416006643)',
    description: 'Data pengukuran beban, kapasitas (Kolom D), dan % pembebanan (Kolom M) trafo distribusi',
  },
];

export const GARDU_SPREADSHEET_EDIT_URL = `https://docs.google.com/spreadsheets/d/${GARDU_SPREADSHEET_ID}/edit?gid=416006643#gid=416006643`;

export type GarduLoadIndex = 'UNDERLOAD' | 'NORMAL' | 'OVERLOAD' | 'LAINNYA';

export interface GarduLoadRecord {
  id: string;
  no: string;
  tanggal: string;
  bulanLabel: string;
  namaGardu: string;
  /** Kolom D: Kapasitas Trafo (kVA) */
  kapasitasKva: number;
  kapasitasLabel: string;
  fasa: number;
  ir: number;
  is: number;
  it: number;
  inCurrent: number;
  vfn: number;
  vff: number;
  pembilangPembebanan: number;
  /** Kolom M: Persentase Pembebanan (%) */
  persenPembebanan: number;
  persenPembebananText: string;
  avgIrst: number;
  irx: number;
  isx: number;
  itx: number;
  pembilangUnbalance: number;
  persenUnbalance: number;
  indexPembebanan: GarduLoadIndex;
  indexPembebananRaw: string;
  kebocoranMinyak: string;
  kondisiFisik: string;
  pembumian: string;
  khususUmum: string;
  longlat: string;
  cells: string[];
}

export interface GarduSheetDataset {
  sheet: GarduSheetConfig;
  fetchedAt: Date;
  headers: string[];
  records: GarduLoadRecord[];
}

export type GarduGroupBy =
  | 'indexBeban'
  | 'kapasitas'
  | 'rentangBeban'
  | 'fasa'
  | 'khususUmum'
  | 'pembumian'
  | 'bulan';

export interface GarduGroupSummary {
  key: string;
  label: string;
  subLabel?: string;
  count: number;
  percentage: number;
  totalKapasitasKva: number;
  avgPembebananPct: number;
  overloadCount: number;
  normalCount: number;
  underloadCount: number;
  records: GarduLoadRecord[];
}

export interface GarduSimulationInput {
  kapasitasKva: number;
  fasa: number;
  vfn: number;
  ir: number;
  is: number;
  it: number;
  extraLoadKva: number;
  extraLoadTarget: 'balanced' | 'R' | 'S' | 'T' | 'lowest';
}

export interface GarduSimulationResult {
  kapasitasKva: number;
  vfn: number;
  irSim: number;
  isSim: number;
  itSim: number;
  avgIrst: number;
  irx: number;
  isx: number;
  itx: number;
  pembilangPembebananKva: number;
  persenPembebanan: number;
  pembilangUnbalance: number;
  persenUnbalance: number;
  indexPembebanan: Exclude<GarduLoadIndex, 'LAINNYA'>;
  sisaKapasitasKva: number;
  batasAman80Kva: number;
  rekomendasiKapasitasBerikutnya: number | null;
  persenJikaUprating: number | null;
  capacityOptionsComparison: Array<{
    kapasitasKva: number;
    persenPembebanan: number;
    status: Exclude<GarduLoadIndex, 'LAINNYA'>;
  }>;
}

export const STANDARD_TRAFO_CAPACITIES = [
  15, 25, 50, 100, 160, 200, 250, 315, 400, 630, 1000, 1250,
];

function cleanCell(raw: string | undefined): string {
  return (raw || '').trim();
}

function normalizeHeader(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function parseBulanLabel(tanggal: string): string {
  const parts = tanggal.split('/');
  if (parts.length !== 3) return 'Tanpa Tanggal';
  const monthNum = Number(parts[0]);
  const yearNum = Number(parts[2]);
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  if (
    Number.isFinite(monthNum) &&
    monthNum >= 1 &&
    monthNum <= 12 &&
    Number.isFinite(yearNum)
  ) {
    return `${months[monthNum - 1]} ${yearNum}`;
  }
  return 'Tanpa Tanggal';
}

function normalizeIndex(raw: string, pct: number): GarduLoadIndex {
  const up = raw.toUpperCase();
  if (up.includes('OVER')) return 'OVERLOAD';
  if (up.includes('NORM')) return 'NORMAL';
  if (up.includes('UNDER')) return 'UNDERLOAD';
  if (pct >= 80) return 'OVERLOAD';
  if (pct >= 40) return 'NORMAL';
  if (pct >= 0) return 'UNDERLOAD';
  return 'LAINNYA';
}

export function parseGarduCsv(csvText: string): {
  headers: string[];
  records: GarduLoadRecord[];
} {
  const rows = parseDelimitedText(csvText);
  if (rows.length === 0) return { headers: [], records: [] };

  let headerIdx = 0;
  for (let i = 0; i < Math.min(6, rows.length); i++) {
    const joined = rows[i].map(normalizeHeader).join(' ');
    if (joined.includes('NAMAGARDU') && joined.includes('KAPASITAS')) {
      headerIdx = i;
      break;
    }
  }

  const rawHeaders = rows[headerIdx];
  let maxCols = rawHeaders.length;
  for (let r = headerIdx + 1; r < rows.length; r++) {
    if (rows[r].length > maxCols) maxCols = rows[r].length;
  }

  const headers = Array.from({ length: maxCols }, (_, i) => {
    const h = cleanCell(rawHeaders[i]);
    return h || `Kolom ${i + 1}`;
  });

  const records: GarduLoadRecord[] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const cells = Array.from({ length: maxCols }, (_, i) => cleanCell(row[i]));
    const namaGardu = cells[2] || '';
    const kapasitasRaw = cells[3] || '';
    if (!namaGardu && !kapasitasRaw) continue;

    const no = cells[0] || String(records.length + 1);
    if (no.toUpperCase() === 'TOTAL' || namaGardu.toUpperCase() === 'TOTAL') {
      continue;
    }

    const tanggal = cells[1] || '';
    const kapasitasKva = parseNumericCell(cells[3]);
    const fasa = parseNumericCell(cells[4]) || 3;
    const ir = parseNumericCell(cells[5]);
    const is = parseNumericCell(cells[6]);
    const it = parseNumericCell(cells[7]);
    const inCurrent = parseNumericCell(cells[8]);
    const vfn = parseNumericCell(cells[9]);
    const vff = parseNumericCell(cells[10]);
    const pembilangPembebanan = parseNumericCell(cells[11]);
    const persenPembebanan = parseNumericCell(cells[12]);
    const avgIrst = parseNumericCell(cells[13]);
    const irx = parseNumericCell(cells[14]);
    const isx = parseNumericCell(cells[15]);
    const itx = parseNumericCell(cells[16]);
    const pembilangUnbalance = parseNumericCell(cells[17]);
    const persenUnbalance = parseNumericCell(cells[18]);
    const indexRaw = cells[19] || '';

    records.push({
      id: `gardu-${r}-${namaGardu || no}`,
      no,
      tanggal,
      bulanLabel: parseBulanLabel(tanggal),
      namaGardu: namaGardu || '—',
      kapasitasKva,
      kapasitasLabel: kapasitasKva > 0 ? `${kapasitasKva} kVA` : '—',
      fasa,
      ir,
      is,
      it,
      inCurrent,
      vfn,
      vff,
      pembilangPembebanan,
      persenPembebanan,
      persenPembebananText:
        cells[12] || `${persenPembebanan.toFixed(2).replace('.', ',')}%`,
      avgIrst,
      irx,
      isx,
      itx,
      pembilangUnbalance,
      persenUnbalance,
      indexPembebanan: normalizeIndex(indexRaw, persenPembebanan),
      indexPembebananRaw: indexRaw || '—',
      kebocoranMinyak: cells[20] || '—',
      kondisiFisik: cells[21] || '—',
      pembumian: cells[22] || '—',
      khususUmum: cells[23] || '—',
      longlat: cells[24] || '',
      cells,
    });
  }

  return { headers, records };
}

export async function fetchGarduSheet(
  sheet: GarduSheetConfig = GARDU_SHEETS[0]
): Promise<GarduSheetDataset> {
  const csvText = await fetchPublicGoogleSheetCsv(
    GARDU_SPREADSHEET_ID,
    sheet.gid,
    sheet.label
  );
  const { headers, records } = parseGarduCsv(csvText);

  return {
    sheet,
    fetchedAt: new Date(),
    headers,
    records,
  };
}

export function groupGarduRecords(
  records: GarduLoadRecord[],
  groupBy: GarduGroupBy
): GarduGroupSummary[] {
  const total = records.length;
  const map = new Map<
    string,
    {
      label: string;
      subLabel?: string;
      records: GarduLoadRecord[];
      sortOrder?: number;
    }
  >();

  for (const r of records) {
    let key = '';
    let label = '';
    let subLabel: string | undefined;
    let sortOrder: number | undefined;

    switch (groupBy) {
      case 'indexBeban': {
        key = r.indexPembebanan;
        label = r.indexPembebanan;
        if (r.indexPembebanan === 'OVERLOAD') {
          subLabel = 'Kolom M ≥ 80%';
          sortOrder = 0;
        } else if (r.indexPembebanan === 'NORMAL') {
          subLabel = 'Kolom M 40% – 79,9%';
          sortOrder = 1;
        } else if (r.indexPembebanan === 'UNDERLOAD') {
          subLabel = 'Kolom M < 40%';
          sortOrder = 2;
        } else {
          sortOrder = 3;
        }
        break;
      }
      case 'kapasitas': {
        key = String(r.kapasitasKva);
        label = `${r.kapasitasKva} kVA`;
        subLabel = 'Kolom D · Kapasitas Trafo';
        sortOrder = r.kapasitasKva;
        break;
      }
      case 'rentangBeban': {
        if (r.persenPembebanan >= 100) {
          key = 'kritis-100';
          label = '≥ 100% (Melebihi Kapasitas)';
          subLabel = 'Kolom M · Perlu Penanganan Segera';
          sortOrder = 0;
        } else if (r.persenPembebanan >= 80) {
          key = 'overload-80';
          label = '80% – 99,9% (Overload)';
          subLabel = 'Kolom M · Siaga Beban Puncak';
          sortOrder = 1;
        } else if (r.persenPembebanan >= 60) {
          key = 'tinggi-60';
          label = '60% – 79,9% (Normal Tinggi)';
          subLabel = 'Kolom M · Optimal Mendekati Batas';
          sortOrder = 2;
        } else if (r.persenPembebanan >= 40) {
          key = 'normal-40';
          label = '40% – 59,9% (Normal)';
          subLabel = 'Kolom M · Beban Sehat';
          sortOrder = 3;
        } else {
          key = 'underload-0';
          label = '< 40% (Underload)';
          subLabel = 'Kolom M · Kapasitas Masih Longgar';
          sortOrder = 4;
        }
        break;
      }
      case 'fasa': {
        key = String(r.fasa);
        label = `${r.fasa} Fasa`;
        subLabel = r.fasa === 3 ? 'Sistem R-S-T (3 Phasa)' : 'Sistem 2 Phasa';
        sortOrder = -r.fasa;
        break;
      }
      case 'khususUmum': {
        key = r.khususUmum || 'LAINNYA';
        label = key;
        subLabel = 'Kolom KHUSUS / UMUM';
        break;
      }
      case 'pembumian': {
        key = r.pembumian || 'Belum Diisi';
        label = key;
        subLabel = 'Kolom (3) PEMBUMIAN TRAFO';
        break;
      }
      case 'bulan': {
        key = r.bulanLabel;
        label = r.bulanLabel;
        subLabel = 'Berdasarkan Kolom TANGGAL';
        break;
      }
    }

    const entry = map.get(key) || {
      label,
      subLabel,
      records: [],
      sortOrder,
    };
    entry.records.push(r);
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, entry]) => {
      const count = entry.records.length;
      const totalKapasitasKva = entry.records.reduce(
        (s, x) => s + x.kapasitasKva,
        0
      );
      const sumPct = entry.records.reduce(
        (s, x) => s + x.persenPembebanan,
        0
      );
      return {
        key,
        label: entry.label,
        subLabel: entry.subLabel,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0,
        totalKapasitasKva,
        avgPembebananPct: count > 0 ? sumPct / count : 0,
        overloadCount: entry.records.filter(
          (x) => x.indexPembebanan === 'OVERLOAD'
        ).length,
        normalCount: entry.records.filter(
          (x) => x.indexPembebanan === 'NORMAL'
        ).length,
        underloadCount: entry.records.filter(
          (x) => x.indexPembebanan === 'UNDERLOAD'
        ).length,
        records: entry.records,
        _sortOrder: entry.sortOrder,
      };
    })
    .sort((a, b) => {
      if (a._sortOrder !== undefined && b._sortOrder !== undefined) {
        return a._sortOrder - b._sortOrder;
      }
      return b.count - a.count || a.label.localeCompare(b.label, 'id-ID');
    })
    .map(({ _sortOrder: _, ...rest }) => rest);
}

/**
 * Menghitung simulasi pembebanan & ketakseimbangan fasa gardu sesuai rumus spreadsheet PLN:
 * - Pembilang Pembebanan (kVA) = ((IR + IS + IT) * VFN) / 1000
 * - % Pembebanan (Kolom M) = (Pembilang / Kapasitas Kolom D) * 100%
 * - AVG Irst = (IR + IS + IT) / 3
 * - irx/isx/itx = I_fasa / AVG Irst
 * - %Unbalance = ((|irx - 1| + |isx - 1| + |itx - 1|) / 3) * 100%
 */
export function calculateGarduSimulation(
  input: GarduSimulationInput
): GarduSimulationResult {
  const kapasitasKva = Math.max(1, input.kapasitasKva || 1);
  const vfn = Math.max(100, input.vfn || 230);
  const extraKva = Math.max(0, input.extraLoadKva || 0);
  const extraTotalAmps = (extraKva * 1000) / vfn;

  let irSim = Math.max(0, input.ir || 0);
  let isSim = Math.max(0, input.is || 0);
  let itSim = Math.max(0, input.it || 0);

  if (extraTotalAmps > 0) {
    if (input.extraLoadTarget === 'balanced') {
      const share = extraTotalAmps / 3;
      irSim += share;
      isSim += share;
      itSim += share;
    } else if (input.extraLoadTarget === 'R') {
      irSim += extraTotalAmps;
    } else if (input.extraLoadTarget === 'S') {
      isSim += extraTotalAmps;
    } else if (input.extraLoadTarget === 'T') {
      itSim += extraTotalAmps;
    } else if (input.extraLoadTarget === 'lowest') {
      if (irSim <= isSim && irSim <= itSim) irSim += extraTotalAmps;
      else if (isSim <= irSim && isSim <= itSim) isSim += extraTotalAmps;
      else itSim += extraTotalAmps;
    }
  }

  const pembilangPembebananKva = ((irSim + isSim + itSim) * vfn) / 1000;
  const persenPembebanan = (pembilangPembebananKva / kapasitasKva) * 100;

  const avgIrst = (irSim + isSim + itSim) / 3;
  const irx = avgIrst > 0 ? irSim / avgIrst : 0;
  const isx = avgIrst > 0 ? isSim / avgIrst : 0;
  const itx = avgIrst > 0 ? itSim / avgIrst : 0;
  const pembilangUnbalance =
    avgIrst > 0
      ? Math.abs(irx - 1) + Math.abs(isx - 1) + Math.abs(itx - 1)
      : 0;
  const persenUnbalance = (pembilangUnbalance / 3) * 100;

  const classifyPct = (pct: number): Exclude<GarduLoadIndex, 'LAINNYA'> =>
    pct >= 80 ? 'OVERLOAD' : pct >= 40 ? 'NORMAL' : 'UNDERLOAD';

  const indexPembebanan = classifyPct(persenPembebanan);
  const batasAman80Kva = kapasitasKva * 0.8;
  const sisaKapasitasKva = batasAman80Kva - pembilangPembebananKva;

  const nextHealthyCap =
    STANDARD_TRAFO_CAPACITIES.find(
      (cap) => cap > kapasitasKva && (pembilangPembebananKva / cap) * 100 < 80
    ) ||
    STANDARD_TRAFO_CAPACITIES.find((cap) => cap > kapasitasKva) ||
    null;

  const capacityOptionsComparison = STANDARD_TRAFO_CAPACITIES.filter(
    (c) => c >= 25 && c <= 630
  ).map((cap) => {
    const pct = (pembilangPembebananKva / cap) * 100;
    return {
      kapasitasKva: cap,
      persenPembebanan: pct,
      status: classifyPct(pct),
    };
  });

  return {
    kapasitasKva,
    vfn,
    irSim,
    isSim,
    itSim,
    avgIrst,
    irx,
    isx,
    itx,
    pembilangPembebananKva,
    persenPembebanan,
    pembilangUnbalance,
    persenUnbalance,
    indexPembebanan,
    sisaKapasitasKva,
    batasAman80Kva,
    rekomendasiKapasitasBerikutnya: nextHealthyCap,
    persenJikaUprating: nextHealthyCap
      ? (pembilangPembebananKva / nextHealthyCap) * 100
      : null,
    capacityOptionsComparison,
  };
}

export function exportGarduToCSV(
  records: GarduLoadRecord[],
  headers: string[],
  label = 'semua-gardu'
): void {
  const effectiveHeaders =
    headers.length > 0
      ? headers
      : [
          'NO',
          'TANGGAL',
          'NAMA GARDU',
          'KAPASITAS',
          'FASA',
          'IR',
          'IS',
          'IT',
          'IN',
          'VFN',
          'VFF',
          'PEMBILANG PEMBEBANAN',
          '% PEMBEBANAN',
          'AVG Irst',
          'irx',
          'isx',
          'itx',
          'PEMBILANG UNBALANCE',
          '%UNBALANCE',
          'INDEX PEMBEBANAN TRAFO',
          '(1) KEBOCORAN MINYAK TRAFO',
          '(2) KONDISI FISIK TRAFO',
          '(3) PEMBUMIAN TRAFO',
          'KHUSUS / UMUM',
          'LONGLAT',
        ];

  const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const lines = [
    effectiveHeaders.map(escapeCsv).join(','),
    ...records.map((r) =>
      effectiveHeaders.map((_, idx) => r.cells[idx] ?? '').map(escapeCsv).join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.setAttribute('download', `monitoring-beban-gardu-${safeName}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
