import {
  fetchPublicGoogleSheetCsv,
  parseDelimitedText,
  parseNumericCell,
} from './sheetsService';

export const PB_PD_SPREADSHEET_ID = '18uq8OvIzkWZi20tFkYGEtHA9sOLezEmY';

export type PbPdSheetId = '2026' | 'lsp' | 'ket';

export interface PbPdSheetMeta {
  id: PbPdSheetId;
  sheetName: string;
  gid: string;
  label: string;
  description: string;
  editUrl: string;
}

export const PB_PD_SHEETS: PbPdSheetMeta[] = [
  {
    id: '2026',
    sheetName: '2026',
    gid: '140481099',
    label: 'Sheet 2026 (PB/PD & Perluasan)',
    description:
      'Data permohonan pasang baru, perubahan daya, survey, gambar teknik, KKP UP3, SPBJ & progres perluasan (62 kolom)',
    editUrl: `https://docs.google.com/spreadsheets/d/${PB_PD_SPREADSHEET_ID}/edit?gid=140481099#gid=140481099`,
  },
  {
    id: 'lsp',
    sheetName: 'LSP',
    gid: '396912429',
    label: 'Sheet LSP (AP2T & SLO)',
    description:
      'Monitoring permohonan pasang baru AP2T Online, paket SAR, pembayaran, status LSP & penerbit NIDI/SLO (46 kolom)',
    editUrl: `https://docs.google.com/spreadsheets/d/${PB_PD_SPREADSHEET_ID}/edit?gid=396912429#gid=396912429`,
  },
  {
    id: 'ket',
    sheetName: 'Ket.',
    gid: '1185478735',
    label: 'Sheet Ket. (Keterangan & Libur)',
    description:
      'Keterangan tahapan warna status permohonan serta daftar hari libur acuan perhitungan durasi kerja',
    editUrl: `https://docs.google.com/spreadsheets/d/${PB_PD_SPREADSHEET_ID}/edit?gid=1185478735#gid=1185478735`,
  },
];

export interface SheetColumnDef {
  index: number;
  groupLabel: string;
  subGroupLabel: string;
  label: string;
  fullLabel: string;
}

export interface PbPd2026Record {
  id: string;
  no: string;
  picTelepon: string;
  namaPelanggan: string;
  dusun: string;
  desaKelurahan: string;
  kecamatan: string;
  idPelanggan: string;
  nomorAgenda: string;
  mutasi: string;
  tarifSebelum: string;
  dayaSebelum: string;
  tarifSesudah: string;
  dayaSesudah: string;
  jumlahPlg: number;
  peruntukan: string;
  tanggalMohon: string;
  statusPermohonan: string;
  tanggalUpdate: string;
  statusSurvey: string;
  tanggalSurvey: string;
  statusGambar: string;
  linkGambar: string;
  tanggalBayar: string;
  durasiKalender: string;
  durasiKerja: string;
  statusSuratAms: string;
  nomorSuratKkp: string;
  tanggalSuratKkp: string;
  statusPersetujuanUp3: string;
  progressPerluasan: string;
  nomorSpbj: string;
  tanggalSpbj: string;
  vendorTiang: string;
  jumlahTiangJtm: number;
  jumlahTiangJtr: number;
  izinLahan: string;
  progressTiang: string;
  vendorJaringan: string;
  jumlahJtmMeter: number;
  kapasitasTrafoKva: number;
  jumlahJtrMeter: number;
  progresTotalPct: string;
  tanggalPasang: string;
  petugasPasang: string;
  ketGambar: string;
  solusi: string;
  cells: string[];
}

export interface PbPdLspRecord {
  id: string;
  noAgenda: string;
  noRegister: string;
  tglMohon: string;
  idPel: string;
  nama: string;
  alamat: string;
  noHp: string;
  asalMohon: string;
  tarif: string;
  daya: string;
  jenisTransaksi: string;
  paketSar: string;
  totalBiaya: string;
  tglBayar: string;
  durasiHariKerja: string;
  durasiHariKalender: string;
  statusPenangguhan: string;
  statusPermohonan: string;
  tglUpdate: string;
  tglPk: string;
  tglNyala: string;
  tglPeremajaan: string;
  paketSlo: string;
  penerbitNidi: string;
  penerbitSlo: string;
  kategoriSloLsp: string;
  cells: string[];
}

export interface PbPdKetNote {
  id: string;
  urutan: number;
  keterangan: string;
}

export interface PbPdHolidayItem {
  id: string;
  deskripsi: string;
  tanggal: string;
}

export interface PbPdFullDataset {
  title: string;
  fetchedAt: Date;
  columns2026: SheetColumnDef[];
  sheet2026: PbPd2026Record[];
  columnsLsp: SheetColumnDef[];
  sheetLsp: PbPdLspRecord[];
  sheetKetNotes: PbPdKetNote[];
  sheetKetHolidays: PbPdHolidayItem[];
}

export type PbPd2026GroupBy =
  | 'statusPermohonan'
  | 'mutasi'
  | 'kecamatan'
  | 'statusSuratAms'
  | 'progressPerluasan'
  | 'vendorJaringan'
  | 'dayaSesudah';

export type PbPdLspGroupBy =
  | 'kategoriSloLsp'
  | 'paketSar'
  | 'daya'
  | 'statusBayar'
  | 'statusPermohonan';

export interface PbPdGroupBucket<T> {
  key: string;
  label: string;
  count: number;
  percentage: number;
  subBreakdown: Array<{ label: string; count: number }>;
  records: T[];
}

function cleanCell(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^'+/, '').replace(/\s+/g, ' ').trim();
}

function cleanDash(raw: string | undefined): string {
  const val = cleanCell(raw);
  if (!val || val === '-') return '';
  return val;
}

function build2026ColumnDefs(rows: string[][], dataStartIdx: number): SheetColumnDef[] {
  const r4 = rows[4] || [];
  const r5 = rows[5] || [];
  const r6 = rows[6] || [];
  const colCount = Math.max(
    r4.length,
    r5.length,
    r6.length,
    rows[dataStartIdx]?.length || 0,
    62
  );

  // Explicit merged parent spans matching the spreadsheet layout (R4 & R5)
  const r4Groups: Array<[number, number, string]> = [
    [3, 5, 'ALAMAT PELANGGAN'],
    [9, 10, 'TARIF / DAYA SEBELUM'],
    [11, 12, 'TARIF / DAYA SESUDAH'],
    [18, 19, 'SURVEY PETUGAS'],
    [20, 21, 'GAMBAR TEKNIK'],
    [26, 27, 'PERHITUNGAN KKP'],
    [28, 30, 'BALASAN KONFIRMASI PERSETUJUAN UP3'],
    [31, 32, 'SURAT PEMBANGUNAN JARINGAN'],
    [34, 35, 'SPBJ PERLUASAN JARINGAN'],
    [36, 41, 'TIANG'],
    [42, 54, 'PERLUASAN JARINGAN'],
    [56, 57, 'RENCANA PADAM'],
    [58, 59, 'PEMASANGAN KWH METER'],
  ];

  const r5SubGroups: Array<[number, number, string]> = [
    [43, 45, 'JTM'],
    [46, 48, 'TRAFO'],
    [49, 51, 'PANEL DISTRIBUSI'],
    [52, 54, 'JTR'],
  ];

  const findSpanLabel = (spans: Array<[number, number, string]>, idx: number) => {
    const hit = spans.find(([s, e]) => idx >= s && idx <= e);
    return hit ? hit[2] : '';
  };

  const defs: SheetColumnDef[] = [];
  for (let c = 0; c < colCount; c++) {
    const v4 = cleanCell(r4[c]);
    const v5 = cleanCell(r5[c]);
    const v6 = cleanCell(r6[c]);

    const groupLabel = v4 || findSpanLabel(r4Groups, c);
    const subGroupLabel = v5 || findSpanLabel(r5SubGroups, c);
    const leaf = v6 || v5 || v4 || `Kolom ${c + 1}`;

    const parts = Array.from(
      new Set([groupLabel, subGroupLabel, leaf].filter(Boolean))
    );
    const fullLabel = parts.join(' · ');

    defs.push({
      index: c,
      groupLabel,
      subGroupLabel,
      label: leaf,
      fullLabel,
    });
  }

  return defs;
}

export function parsePbPd2026Sheet(csvText: string): {
  columns: SheetColumnDef[];
  records: PbPd2026Record[];
} {
  const rows = parseDelimitedText(csvText);
  if (rows.length === 0) return { columns: [], records: [] };

  let dataStartIdx = 8;
  for (let i = 0; i < Math.min(12, rows.length); i++) {
    const first = cleanCell(rows[i][0]);
    const third = cleanCell(rows[i][2]);
    if (
      first === '1' &&
      third.length > 0 &&
      !/^\d+$/.test(third) &&
      !third.toUpperCase().includes('NAMA PELANGGAN')
    ) {
      dataStartIdx = i;
      break;
    }
  }

  const columns = build2026ColumnDefs(rows, dataStartIdx);
  const colCount = columns.length;
  const records: PbPd2026Record[] = [];

  for (let i = dataStartIdx; i < rows.length; i++) {
    const row = rows[i];
    const no = cleanCell(row[0]);
    const namaPelanggan = cleanCell(row[2]);
    const nomorAgenda = cleanCell(row[7]);

    if (!namaPelanggan && !nomorAgenda) continue;
    if (no === '1' && namaPelanggan === '3' && nomorAgenda === '8') continue;
    if (namaPelanggan.toUpperCase() === 'TOTAL' || no.toUpperCase() === 'TOTAL') {
      continue;
    }

    const cells: string[] = [];
    for (let c = 0; c < colCount; c++) {
      cells.push(cleanCell(row[c]));
    }

    records.push({
      id: `2026-${i}-${no || records.length + 1}`,
      no: no || String(records.length + 1),
      picTelepon: cleanCell(row[1]),
      namaPelanggan: namaPelanggan || '—',
      dusun: cleanCell(row[3]),
      desaKelurahan: cleanCell(row[4]),
      kecamatan: cleanCell(row[5]) || 'Belum Terisi',
      idPelanggan: cleanDash(row[6]),
      nomorAgenda: cleanDash(row[7]),
      mutasi: cleanCell(row[8]) || 'Belum Terisi',
      tarifSebelum: cleanDash(row[9]),
      dayaSebelum: cleanDash(row[10]),
      tarifSesudah: cleanDash(row[11]),
      dayaSesudah: cleanDash(row[12]),
      jumlahPlg: parseNumericCell(row[13]) || 1,
      peruntukan: cleanCell(row[14]),
      tanggalMohon: cleanDash(row[15]),
      statusPermohonan: cleanCell(row[16]) || 'Belum Terisi',
      tanggalUpdate: cleanDash(row[17]),
      statusSurvey: cleanCell(row[18]) || 'Belum Diisi',
      tanggalSurvey: cleanDash(row[19]),
      statusGambar: cleanCell(row[20]) || 'Belum Diisi',
      linkGambar: cleanCell(row[21]),
      tanggalBayar: cleanDash(row[22]),
      durasiKalender: cleanDash(row[23]),
      durasiKerja: cleanDash(row[24]),
      statusSuratAms: cleanCell(row[25]) || 'Belum Ada Surat',
      nomorSuratKkp: cleanDash(row[26]),
      tanggalSuratKkp: cleanDash(row[27]),
      statusPersetujuanUp3: cleanCell(row[28]) || 'Belum Disetujui',
      progressPerluasan: cleanCell(row[33]) || 'Belum Diisi',
      nomorSpbj: cleanDash(row[34]),
      tanggalSpbj: cleanDash(row[35]),
      vendorTiang: cleanDash(row[36]),
      jumlahTiangJtm: parseNumericCell(row[37]),
      jumlahTiangJtr: parseNumericCell(row[38]),
      izinLahan: cleanCell(row[39]),
      progressTiang: cleanCell(row[40]),
      vendorJaringan: cleanCell(row[42]) || 'Belum Ditunjuk',
      jumlahJtmMeter: parseNumericCell(row[43]),
      kapasitasTrafoKva: parseNumericCell(row[46]),
      jumlahJtrMeter: parseNumericCell(row[52]),
      progresTotalPct: cleanCell(row[55]),
      tanggalPasang: cleanDash(row[58]),
      petugasPasang: cleanDash(row[59]),
      ketGambar: cleanCell(row[60]),
      solusi: cleanCell(row[61]),
      cells,
    });
  }

  return { columns, records };
}

export function parsePbPd2026Csv(csvText: string): PbPd2026Record[] {
  return parsePbPd2026Sheet(csvText).records;
}

function classifyLspSloStatus(
  penerbitSlo: string,
  penerbitNidi: string,
  tglBayar: string
): string {
  const upperSlo = penerbitSlo.toUpperCase();
  if (upperSlo.includes('BATAL')) return 'Batal LSP';
  if (upperSlo.includes('SLO BELUM TERBIT')) return 'SLO Belum Terbit';
  if (penerbitSlo || penerbitNidi) return 'Penerbit NIDI / SLO Terdaftar';
  if (tglBayar) return 'Sudah Bayar (Menunggu NIDI/SLO)';
  return 'Belum Bayar / Menunggu Proses';
}

export function parsePbPdLspSheet(csvText: string): {
  columns: SheetColumnDef[];
  records: PbPdLspRecord[];
} {
  const rows = parseDelimitedText(csvText);
  if (rows.length === 0) return { columns: [], records: [] };

  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const joined = rows[i].join(' ').toUpperCase();
    if (joined.includes('NO AGENDA') && joined.includes('NAMA')) {
      headerIdx = i;
      break;
    }
  }

  const headerRow = rows[headerIdx] || [];
  const colCount = Math.max(headerRow.length, 46);
  const columns: SheetColumnDef[] = [];
  for (let c = 0; c < colCount; c++) {
    const label = cleanCell(headerRow[c]) || `Kolom ${c + 1}`;
    columns.push({
      index: c,
      groupLabel: '',
      subGroupLabel: '',
      label,
      fullLabel: label,
    });
  }

  const records: PbPdLspRecord[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const noAgenda = cleanCell(r[0]);
    const nama = cleanCell(r[4]);
    if (!noAgenda && !nama) continue;

    const cells: string[] = [];
    for (let c = 0; c < colCount; c++) {
      cells.push(cleanCell(r[c]));
    }

    const tglBayar = cleanDash(r[18]);
    const penerbitNidi = cleanCell(r[44]);
    const penerbitSlo = cleanCell(r[45]);

    records.push({
      id: `lsp-${i}-${noAgenda || records.length + 1}`,
      noAgenda: noAgenda || '—',
      noRegister: cleanDash(r[1]),
      tglMohon: cleanDash(r[2]),
      idPel: cleanDash(r[3]),
      nama: nama || '—',
      alamat: cleanCell(r[5]),
      noHp: cleanDash(r[7]) || cleanDash(r[6]),
      asalMohon: cleanCell(r[8]),
      tarif: cleanDash(r[13]),
      daya: cleanDash(r[14]),
      jenisTransaksi: cleanCell(r[15]),
      paketSar: cleanCell(r[16]) || 'Belum Terisi',
      totalBiaya: cleanDash(r[17]),
      tglBayar,
      durasiHariKerja: cleanDash(r[19]),
      durasiHariKalender: cleanDash(r[20]),
      statusPenangguhan: cleanCell(r[25]),
      statusPermohonan: cleanCell(r[33]) || 'Belum Terisi',
      tglUpdate: cleanDash(r[34]),
      tglPk: cleanDash(r[35]),
      tglNyala: cleanDash(r[36]),
      tglPeremajaan: cleanDash(r[37]),
      paketSlo: cleanCell(r[42]),
      penerbitNidi,
      penerbitSlo,
      kategoriSloLsp: classifyLspSloStatus(penerbitSlo, penerbitNidi, tglBayar),
      cells,
    });
  }

  return { columns, records };
}

export function parsePbPdLspCsv(csvText: string): PbPdLspRecord[] {
  return parsePbPdLspSheet(csvText).records;
}

export function parsePbPdKetCsv(csvText: string): {
  notes: PbPdKetNote[];
  holidays: PbPdHolidayItem[];
} {
  const rows = parseDelimitedText(csvText);
  const notes: PbPdKetNote[] = [];
  const holidays: PbPdHolidayItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const cells = rows[i].map(cleanCell).filter(Boolean);
    if (cells.length === 0) continue;

    const first = cells[0];
    if (first.toLowerCase() === 'keterangan') continue;

    if (cells.length >= 2 && /^\d{2}\/\d{2}\/\d{4}$/.test(cells[cells.length - 1])) {
      holidays.push({
        id: `ket-hol-${i}`,
        deskripsi: cells[0],
        tanggal: cells[cells.length - 1],
      });
    } else if (
      first.includes(':') &&
      cells.length === 1 &&
      /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/i.test(
        first
      )
    ) {
      holidays.push({
        id: `ket-hol-${i}`,
        deskripsi: first,
        tanggal: '—',
      });
    } else {
      notes.push({
        id: `ket-note-${i}`,
        urutan: notes.length + 1,
        keterangan: cells.join(' — '),
      });
    }
  }

  return { notes, holidays };
}

export async function fetchPbPdFullDataset(): Promise<PbPdFullDataset> {
  const [meta2026, metaLsp, metaKet] = PB_PD_SHEETS;
  const [csv2026, csvLsp, csvKet] = await Promise.all([
    fetchPublicGoogleSheetCsv(PB_PD_SPREADSHEET_ID, meta2026.gid, 'PB/PD Sheet 2026'),
    fetchPublicGoogleSheetCsv(PB_PD_SPREADSHEET_ID, metaLsp.gid, 'PB/PD Sheet LSP'),
    fetchPublicGoogleSheetCsv(PB_PD_SPREADSHEET_ID, metaKet.gid, 'PB/PD Sheet Ket.'),
  ]);

  const parsed2026 = parsePbPd2026Sheet(csv2026);
  const parsedLsp = parsePbPdLspSheet(csvLsp);
  const parsedKet = parsePbPdKetCsv(csvKet);

  return {
    title: 'Monitoring PB PD Perluasan & Potensial ULP Kalebajeng (3 Sheet Live)',
    fetchedAt: new Date(),
    columns2026: parsed2026.columns,
    sheet2026: parsed2026.records,
    columnsLsp: parsedLsp.columns,
    sheetLsp: parsedLsp.records,
    sheetKetNotes: parsedKet.notes,
    sheetKetHolidays: parsedKet.holidays,
  };
}

export function groupPbPd2026Records(
  records: PbPd2026Record[],
  groupBy: PbPd2026GroupBy
): PbPdGroupBucket<PbPd2026Record>[] {
  const total = records.length;
  const map = new Map<
    string,
    { label: string; records: PbPd2026Record[]; sub: Map<string, number> }
  >();

  for (const r of records) {
    let label = '';
    let subVal = '';
    switch (groupBy) {
      case 'statusPermohonan':
        label = r.statusPermohonan || 'Belum Terisi';
        subVal = r.mutasi;
        break;
      case 'mutasi':
        label = r.mutasi || 'Belum Terisi';
        subVal = r.statusPermohonan;
        break;
      case 'kecamatan':
        label = r.kecamatan || 'Belum Terisi';
        subVal = r.statusPermohonan;
        break;
      case 'statusSuratAms':
        label = r.statusSuratAms || 'Belum Ada Surat';
        subVal = r.statusPermohonan;
        break;
      case 'progressPerluasan':
        label = r.progressPerluasan || 'Belum Diisi';
        subVal =
          r.vendorJaringan !== 'Belum Ditunjuk'
            ? r.vendorJaringan
            : r.statusPermohonan;
        break;
      case 'vendorJaringan':
        label = r.vendorJaringan || 'Belum Ditunjuk';
        subVal = r.progressPerluasan;
        break;
      case 'dayaSesudah':
        label = r.dayaSesudah ? `${r.dayaSesudah} VA` : 'Belum Terisi';
        subVal = r.mutasi;
        break;
    }

    const entry = map.get(label) || {
      label,
      records: [],
      sub: new Map<string, number>(),
    };
    entry.records.push(r);
    if (subVal) {
      entry.sub.set(subVal, (entry.sub.get(subVal) || 0) + 1);
    }
    map.set(label, entry);
  }

  return Array.from(map.entries())
    .map(([key, entry]) => ({
      key,
      label: entry.label,
      count: entry.records.length,
      percentage: total > 0 ? (entry.records.length / total) * 100 : 0,
      subBreakdown: Array.from(entry.sub.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([subLabel, count]) => ({ label: subLabel, count })),
      records: entry.records,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id-ID'));
}

export function groupPbPdLspRecords(
  records: PbPdLspRecord[],
  groupBy: PbPdLspGroupBy
): PbPdGroupBucket<PbPdLspRecord>[] {
  const total = records.length;
  const map = new Map<
    string,
    { label: string; records: PbPdLspRecord[]; sub: Map<string, number> }
  >();

  for (const r of records) {
    let label = '';
    let subVal = '';
    switch (groupBy) {
      case 'kategoriSloLsp':
        label = r.kategoriSloLsp;
        subVal = r.paketSar;
        break;
      case 'paketSar':
        label = r.paketSar || 'Belum Terisi';
        subVal = r.kategoriSloLsp;
        break;
      case 'daya':
        label = r.daya ? `${r.daya} VA` : 'Belum Terisi';
        subVal = r.paketSar;
        break;
      case 'statusBayar':
        label = r.tglBayar ? 'Sudah Bayar' : 'Belum Bayar';
        subVal = r.kategoriSloLsp;
        break;
      case 'statusPermohonan':
        label = r.statusPermohonan || 'Belum Terisi';
        subVal = r.kategoriSloLsp;
        break;
    }

    const entry = map.get(label) || {
      label,
      records: [],
      sub: new Map<string, number>(),
    };
    entry.records.push(r);
    if (subVal) {
      entry.sub.set(subVal, (entry.sub.get(subVal) || 0) + 1);
    }
    map.set(label, entry);
  }

  return Array.from(map.entries())
    .map(([key, entry]) => ({
      key,
      label: entry.label,
      count: entry.records.length,
      percentage: total > 0 ? (entry.records.length / total) * 100 : 0,
      subBreakdown: Array.from(entry.sub.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([subLabel, count]) => ({ label: subLabel, count })),
      records: entry.records,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id-ID'));
}

export function exportPbPd2026ToCSV(
  records: PbPd2026Record[],
  columns: SheetColumnDef[],
  label = 'sheet-2026'
): void {
  const headers = columns.map((c) => c.fullLabel);
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const lines = [
    headers.map(esc).join(','),
    ...records.map((r) =>
      columns
        .map((col) => {
          const val = r.cells[col.index] || '';
          if ((col.index === 6 || col.index === 7) && val) return `'${val}`;
          return val;
        })
        .map(esc)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safe = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.setAttribute('download', `monitoring-pb-pd-2026-semua-kolom-${safe}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportPbPdLspToCSV(
  records: PbPdLspRecord[],
  columns: SheetColumnDef[],
  label = 'sheet-lsp'
): void {
  const headers = columns.map((c) => c.fullLabel);
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const lines = [
    headers.map(esc).join(','),
    ...records.map((r) =>
      columns
        .map((col) => {
          const val = r.cells[col.index] || '';
          if ((col.index === 0 || col.index === 3 || col.index === 7) && val) {
            return `'${val}`;
          }
          return val;
        })
        .map(esc)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safe = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  link.href = url;
  link.setAttribute('download', `monitoring-pb-pd-lsp-semua-kolom-${safe}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
