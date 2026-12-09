import { fetchPublicGoogleSheetCsv, parseDelimitedText } from './sheetsService';

export const BPBL_PUSAT_SPREADSHEET_ID =
  '1yOAIhNvgfI7fhs5_adrznVPYvp6A9hpG8UyN6uhHgeQ';
export const BPBL_PUSAT_GID = '0';
export const BPBL_PUSAT_SPREADSHEET_EDIT_URL = `https://docs.google.com/spreadsheets/d/${BPBL_PUSAT_SPREADSHEET_ID}/edit?gid=${BPBL_PUSAT_GID}#gid=${BPBL_PUSAT_GID}`;

export interface BpblPusatRecord {
  id: string;
  no: string;
  namaPelanggan: string;
  kabupatenKota: string;
  kodeKecamatan: string;
  kecamatan: string;
  kodeKelurahan: string;
  desaKelurahan: string;
  alamat: string;
  nik: string;
  namaKk: string;
  nomorKk: string;
  kodeUiw: string;
  namaUiw: string;
  kodeUp3: string;
  namaUp3: string;
  kodeUlp: string;
  namaUlp: string;
  pemasanganInstalasi: string;
  dokumentasiInstalasi: string;
  pengesahanMulp: string;
  noAgenda: string;
  flaggingUid: string;
  cells: string[];
}

export type BpblPusatGroupBy =
  | 'kecamatan'
  | 'desa'
  | 'alamat'
  | 'pemasangan'
  | 'pengesahanMulp'
  | 'noAgenda'
  | 'flaggingUid'
  | 'dokumentasi'
  | 'unitPln'
  | 'kabupaten';

export interface BpblPusatGroupSummary {
  key: string;
  label: string;
  code?: string;
  parentLabel?: string;
  count: number;
  percentage: number;
  subBreakdown: Array<{ label: string; count: number }>;
  dokumentasiTerisi: number;
  records: BpblPusatRecord[];
}

export interface BpblPusatDataset {
  title: string;
  spreadsheetId: string;
  gid: string;
  fetchedAt: Date;
  headers: string[];
  records: BpblPusatRecord[];
}

function cleanIdentifierCell(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^'+/, '').trim();
}

function normalizeHeaderName(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normalizeHeaderName);
  for (const candidate of candidates) {
    const idx = normalized.indexOf(normalizeHeaderName(candidate));
    if (idx !== -1) return idx;
  }
  for (const candidate of candidates) {
    const target = normalizeHeaderName(candidate);
    const idx = normalized.findIndex((h) => h.includes(target));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseBpblPusatCsv(csvText: string): {
  headers: string[];
  records: BpblPusatRecord[];
} {
  const rows = parseDelimitedText(csvText);
  if (rows.length === 0) return { headers: [], records: [] };

  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(8, rows.length); i++) {
    const joined = rows[i].map(normalizeHeaderName).join(' ');
    if (joined.includes('NAMAPELANGGAN') || joined.includes('KECAMATAN')) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaders = rows[headerRowIdx];
  let maxCols = rawHeaders.length;
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    if (rows[r].length > maxCols) {
      maxCols = rows[r].length;
    }
  }

  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const h = (rawHeaders[idx] || '').trim();
    return h || `Kolom ${idx + 1}`;
  });

  const idxNo = findColumnIndex(headers, ['NO']);
  const idxNama = findColumnIndex(headers, ['NAMA_PELANGGAN', 'NAMAPELANGGAN']);
  const idxKab = findColumnIndex(headers, ['KABUPATENKOTA', 'KABUPATEN']);
  const idxKdKec = findColumnIndex(headers, ['KD_KEC', 'KODEKECAMATAN']);
  const idxKec = findColumnIndex(headers, ['KECAMATAN']);
  const idxKdKel = findColumnIndex(headers, ['KD_KEL', 'KODEKELURAHAN']);
  const idxDesa = findColumnIndex(headers, ['DESAKELURAHAN', 'DESA']);
  const idxAlamat = findColumnIndex(headers, ['ALAMAT']);
  const idxNik = findColumnIndex(headers, ['NIK']);
  const idxNamaKk = findColumnIndex(headers, ['NAMAKK']);
  const idxNoKk = findColumnIndex(headers, ['NOMORKK', 'NOKK']);
  const idxKdUiw = findColumnIndex(headers, ['UIW/UID', 'UIWUID']);
  const idxNamaUiw = findColumnIndex(headers, ['NAMA UIW/UID', 'NAMAUIWUID']);
  const idxKdUp3 = findColumnIndex(headers, ['UP3']);
  const idxNamaUp3 = findColumnIndex(headers, ['NAMA UP3', 'NAMAUP3']);
  const idxKdUlp = findColumnIndex(headers, ['ULP']);
  const idxNamaUlp = findColumnIndex(headers, ['NAMA ULP', 'NAMAULP']);
  const idxPemasangan = findColumnIndex(headers, [
    'PEMASANGAN INSTALASI',
    'PEMASANGANINSTALASI',
  ]);
  const idxDok = findColumnIndex(headers, [
    'DOKUMENTASI PEMASANGAN INSTALASI',
    'DOKUMENTASIPEMASANGANINSTALASI',
    'DOKUMENTASI',
  ]);
  const idxPengesahan = findColumnIndex(headers, [
    'PENGESAHAN MULP',
    'PENGESAHANMULP',
  ]);
  const idxNoAgenda = findColumnIndex(headers, ['NO AGENDA', 'NOAGENDA']);
  const idxFlagging = findColumnIndex(headers, ['FLAGGING UID', 'FLAGGINGUID']);

  const readCol = (row: string[], colIdx: number, fallbackIdx?: number) => {
    if (colIdx >= 0) return cleanIdentifierCell(row[colIdx]);
    if (fallbackIdx !== undefined) return cleanIdentifierCell(row[fallbackIdx]);
    return '';
  };

  const records: BpblPusatRecord[] = [];
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    const cells = Array.from({ length: maxCols }, (_, cIdx) =>
      cleanIdentifierCell(row[cIdx])
    );

    const namaPelanggan = readCol(row, idxNama, 1);
    const nik = readCol(row, idxNik, 8);
    const kecamatan = readCol(row, idxKec, 4);
    const desaKelurahan = readCol(row, idxDesa, 6);

    if (!namaPelanggan && !nik && !kecamatan && !desaKelurahan) continue;

    const no = readCol(row, idxNo, 0);
    if (no.toUpperCase() === 'TOTAL' || namaPelanggan.toUpperCase() === 'TOTAL') {
      continue;
    }

    records.push({
      id: `bpbl-pusat-${r}-${no || records.length + 1}`,
      no: no || String(records.length + 1),
      namaPelanggan: namaPelanggan || '—',
      kabupatenKota: readCol(row, idxKab, 2) || '—',
      kodeKecamatan: readCol(row, idxKdKec, 3),
      kecamatan: kecamatan || 'Tidak Tercantum',
      kodeKelurahan: readCol(row, idxKdKel, 5),
      desaKelurahan: desaKelurahan || 'Tidak Tercantum',
      alamat: readCol(row, idxAlamat, 7) || '—',
      nik,
      namaKk: readCol(row, idxNamaKk, 9),
      nomorKk: readCol(row, idxNoKk, 10),
      kodeUiw: readCol(row, idxKdUiw, 11),
      namaUiw: readCol(row, idxNamaUiw, 12),
      kodeUp3: readCol(row, idxKdUp3, 13),
      namaUp3: readCol(row, idxNamaUp3, 14),
      kodeUlp: readCol(row, idxKdUlp, 15),
      namaUlp: readCol(row, idxNamaUlp, 16),
      pemasanganInstalasi: readCol(row, idxPemasangan) || 'Belum Terisi',
      dokumentasiInstalasi: readCol(row, idxDok),
      pengesahanMulp: readCol(row, idxPengesahan),
      noAgenda: readCol(row, idxNoAgenda),
      flaggingUid: readCol(row, idxFlagging),
      cells,
    });
  }

  return { headers, records };
}

export async function fetchBpblPusatData(): Promise<BpblPusatDataset> {
  const csvText = await fetchPublicGoogleSheetCsv(
    BPBL_PUSAT_SPREADSHEET_ID,
    BPBL_PUSAT_GID,
    'BPBL Anggaran Pusat 2026'
  );
  const { headers, records } = parseBpblPusatCsv(csvText);

  return {
    title: 'BPBL ULP KBJ Anggaran Pusat Tahun 2026 (Sheet1 · gid=0)',
    spreadsheetId: BPBL_PUSAT_SPREADSHEET_ID,
    gid: BPBL_PUSAT_GID,
    fetchedAt: new Date(),
    headers,
    records,
  };
}

export function groupBpblPusatRecords(
  records: BpblPusatRecord[],
  groupBy: BpblPusatGroupBy
): BpblPusatGroupSummary[] {
  const total = records.length;
  const map = new Map<
    string,
    {
      label: string;
      code?: string;
      parentLabel?: string;
      records: BpblPusatRecord[];
      subCounts: Map<string, number>;
      dokumentasiTerisi: number;
    }
  >();

  for (const r of records) {
    let key = '';
    let label = '';
    let code: string | undefined;
    let parentLabel: string | undefined;
    let subKey = '';

    switch (groupBy) {
      case 'kecamatan':
        key = r.kecamatan || 'Tidak Tercantum';
        label = key;
        code = r.kodeKecamatan ? `KD_KEC ${r.kodeKecamatan}` : undefined;
        parentLabel = r.kabupatenKota !== '—' ? r.kabupatenKota : undefined;
        subKey = r.desaKelurahan || 'Tanpa Desa';
        break;
      case 'desa':
        key = `${r.kecamatan}::${r.desaKelurahan}`;
        label = r.desaKelurahan || 'Tidak Tercantum';
        code = r.kodeKelurahan ? `KD_KEL ${r.kodeKelurahan}` : undefined;
        parentLabel = `Kec. ${r.kecamatan}`;
        subKey = r.alamat && r.alamat !== '—' ? r.alamat : 'Tanpa Alamat';
        break;
      case 'alamat':
        key = `${r.desaKelurahan}::${r.alamat}`;
        label = r.alamat || '—';
        parentLabel = `${r.desaKelurahan} · Kec. ${r.kecamatan}`;
        subKey = r.pengesahanMulp ? `MULP: ${r.pengesahanMulp}` : 'MULP: Belum';
        break;
      case 'pemasangan':
        key = r.pemasanganInstalasi || 'Belum Terisi';
        label = key;
        parentLabel = 'Kolom PEMASANGAN INSTALASI';
        subKey = r.kecamatan;
        break;
      case 'pengesahanMulp':
        key = r.pengesahanMulp || 'Belum Disahkan';
        label = r.pengesahanMulp ? `MULP: ${r.pengesahanMulp}` : 'Belum Disahkan MULP';
        parentLabel = 'Kolom PENGESAHAN MULP';
        subKey = r.kecamatan;
        break;
      case 'noAgenda':
        key = r.noAgenda ? 'Sudah Terbit No Agenda' : 'Belum Ada No Agenda';
        label = key;
        parentLabel = 'Kolom NO AGENDA';
        subKey = r.kecamatan;
        break;
      case 'flaggingUid':
        key = r.flaggingUid || 'Belum Flagging UID';
        label = r.flaggingUid ? `UID: ${r.flaggingUid}` : 'Belum Flagging UID';
        parentLabel = 'Kolom FLAGGING UID';
        subKey = r.kecamatan;
        break;
      case 'dokumentasi':
        key = r.dokumentasiInstalasi
          ? 'Sudah Ada Dokumentasi'
          : 'Belum Ada Dokumentasi';
        label = key;
        parentLabel = 'Kolom DOKUMENTASI PEMASANGAN INSTALASI';
        subKey = r.kecamatan;
        break;
      case 'unitPln':
        key = `${r.kodeUlp || ''} ${r.namaUlp || 'Belum Terisi'}`.trim();
        label = r.namaUlp || 'Belum Terisi';
        code = [r.kodeUiw, r.kodeUp3, r.kodeUlp].filter(Boolean).join(' · ');
        parentLabel = [r.namaUiw, r.namaUp3].filter(Boolean).join(' · ');
        subKey = r.kecamatan;
        break;
      case 'kabupaten':
        key = r.kabupatenKota || '—';
        label = key;
        parentLabel = r.namaUp3 || 'UP3 MAKASSAR SELATAN';
        subKey = r.kecamatan;
        break;
    }

    const entry = map.get(key) || {
      label,
      code,
      parentLabel,
      records: [],
      subCounts: new Map<string, number>(),
      dokumentasiTerisi: 0,
    };

    entry.records.push(r);
    if (r.dokumentasiInstalasi) {
      entry.dokumentasiTerisi += 1;
    }
    if (subKey) {
      entry.subCounts.set(subKey, (entry.subCounts.get(subKey) || 0) + 1);
    }
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, entry]) => ({
      key,
      label: entry.label,
      code: entry.code,
      parentLabel: entry.parentLabel,
      count: entry.records.length,
      percentage: total > 0 ? (entry.records.length / total) * 100 : 0,
      subBreakdown: Array.from(entry.subCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([subLabel, count]) => ({ label: subLabel, count })),
      dokumentasiTerisi: entry.dokumentasiTerisi,
      records: entry.records,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id-ID'));
}

export function exportBpblPusatToCSV(
  records: BpblPusatRecord[],
  headers: string[],
  label = 'semua-data'
): void {
  const effectiveHeaders =
    headers.length > 0
      ? headers
      : [
          'NO',
          'NAMA_PELANGGAN',
          'KABUPATENKOTA',
          'KD_KEC',
          'KECAMATAN',
          'KD_KEL',
          'DESAKELURAHAN',
          'ALAMAT',
          'NIK',
          'NAMAKK',
          'NOMORKK',
          'UIW/UID',
          'NAMA UIW/UID',
          'UP3',
          'NAMA UP3',
          'ULP',
          'NAMA ULP',
          'PEMASANGAN INSTALASI',
          'DOKUMENTASI PEMASANGAN INSTALASI',
          'PENGESAHAN MULP',
          'NO AGENDA',
          'FLAGGING UID',
        ];

  const longNumericHeaders = new Set(['NIK', 'NOMORKK', 'NOAGENDA']);

  const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const lines = [
    effectiveHeaders.map(escapeCsv).join(','),
    ...records.map((r) =>
      effectiveHeaders
        .map((h, idx) => {
          const val = r.cells[idx] ?? '';
          if (val && longNumericHeaders.has(normalizeHeaderName(h))) {
            return `'${val}`;
          }
          return val;
        })
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.setAttribute('download', `bpbl-anggaran-pusat-2026-${safeName}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
