import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Columns3,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  LayoutList,
  RefreshCw,
  RotateCcw,
  Search,
  Wrench,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  exportPbPd2026ToCSV,
  exportPbPdLspToCSV,
  fetchPbPdFullDataset,
  groupPbPd2026Records,
  groupPbPdLspRecords,
  PB_PD_SHEETS,
  PB_PD_SPREADSHEET_ID,
  PbPd2026GroupBy,
  PbPd2026Record,
  PbPdFullDataset,
  PbPdLspGroupBy,
  PbPdLspRecord,
  PbPdSheetId,
  SheetColumnDef,
} from '../services/pbPdPerluasanService';
import { DonutChart, HorizontalBarChart } from './Charts';

type ActiveSheetTab = 'all' | PbPdSheetId;
type TableDisplayMode = 'all-columns' | 'compact';

const CHART_PALETTE = [
  '#0284c7',
  '#059669',
  '#d97706',
  '#4f46e5',
  '#0d9488',
  '#e11d48',
  '#2563eb',
  '#65a30d',
  '#64748b',
];

const GROUP_2026_MODES: Array<{ id: PbPd2026GroupBy; label: string }> = [
  { id: 'statusPermohonan', label: 'Status Permohonan' },
  { id: 'mutasi', label: 'Mutasi (PB/PD)' },
  { id: 'kecamatan', label: 'Kecamatan' },
  { id: 'statusSuratAms', label: 'Surat AMS / KKP' },
  { id: 'progressPerluasan', label: 'Progres Perluasan' },
  { id: 'vendorJaringan', label: 'Vendor Jaringan' },
  { id: 'dayaSesudah', label: 'Daya Sesudah' },
];

const GROUP_LSP_MODES: Array<{ id: PbPdLspGroupBy; label: string }> = [
  { id: 'kategoriSloLsp', label: 'Status SLO / LSP' },
  { id: 'paketSar', label: 'Paket SAR' },
  { id: 'daya', label: 'Daya' },
  { id: 'statusBayar', label: 'Status Pembayaran' },
  { id: 'statusPermohonan', label: 'Status Permohonan' },
];

function isHttpUrl(v: string): boolean {
  return v.startsWith('http://') || v.startsWith('https://');
}

function getStatusBadgeClass(status: string): string {
  const s = status.toUpperCase();
  if (s.includes('PEREMAJAAN') || s.includes('SELESAI') || s.includes('DISETUJUI')) {
    return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
  }
  if (s.includes('BAYAR') || s.includes('CETAK PK') || s.includes('PEMBANGUNAN')) {
    return 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800';
  }
  if (s.includes('BATAL') || s.includes('BELUM TERBIT')) {
    return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
  }
  if (s.includes('PROBING') || s.includes('MENUNGGU') || s.includes('KKP')) {
    return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
  }
  return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
}

interface FullColumnTableProps {
  columns: SheetColumnDef[];
  rows: Array<{ id: string; cells: string[] }>;
  stickyColIndices: number[];
  statusColIndices: number[];
  emptyText: string;
}

function FullColumnSpreadsheetTable({
  columns,
  rows,
  stickyColIndices,
  statusColIndices,
  emptyText,
}: FullColumnTableProps) {
  const hasGroupHeaders = columns.some(
    (c) => c.groupLabel || c.subGroupLabel
  );

  const groupSpans = useMemo(() => {
    if (!hasGroupHeaders) return [];
    const spans: Array<{ label: string; colSpan: number; startIdx: number }> = [];
    for (const col of columns) {
      const top = [col.groupLabel, col.subGroupLabel]
        .filter(Boolean)
        .join(' · ');
      const last = spans[spans.length - 1];
      if (last && last.label === top) {
        last.colSpan += 1;
      } else {
        spans.push({ label: top, colSpan: 1, startIdx: col.index });
      }
    }
    return spans;
  }, [columns, hasGroupHeaders]);

  const firstSticky = stickyColIndices[0];
  const secondSticky = stickyColIndices[1];

  const getStickyClass = (colIdx: number, isHeader = false) => {
    const bg = isHeader
      ? 'bg-slate-100 dark:bg-slate-800'
      : 'bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/80';
    if (colIdx === firstSticky) {
      return `sticky left-0 ${isHeader ? 'z-20' : 'z-10'} ${bg} border-r border-slate-200 dark:border-slate-800 min-w-[64px]`;
    }
    if (colIdx === secondSticky) {
      return `sticky left-[64px] ${isHeader ? 'z-20' : 'z-10'} ${bg} border-r border-slate-200 dark:border-slate-700 min-w-[180px] max-w-[240px]`;
    }
    return '';
  };

  return (
    <div className="overflow-x-auto max-h-[580px] border border-slate-200 dark:border-slate-800 rounded-lg">
      <table className="w-max min-w-full text-left border-collapse text-xs">
        <thead className="bg-slate-50 dark:bg-slate-800/95 sticky top-0 z-20 text-slate-700 dark:text-slate-200">
          {hasGroupHeaders && (
            <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800">
              {groupSpans.map((sp) => (
                <th
                  key={`${sp.startIdx}-${sp.label}`}
                  colSpan={sp.colSpan}
                  className="py-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300 border-r border-slate-200 dark:border-slate-700 whitespace-nowrap"
                >
                  {sp.label || '—'}
                </th>
              ))}
            </tr>
          )}
          <tr className="border-b border-slate-200 dark:border-slate-700">
            {columns.map((col) => (
              <th
                key={col.index}
                title={col.fullLabel}
                className={`py-2 px-2.5 font-semibold text-[11px] whitespace-nowrap border-r border-slate-200/70 dark:border-slate-700/70 ${getStickyClass(
                  col.index,
                  true
                )}`}
              >
                <span className="font-mono text-[10px] text-slate-400 mr-1">
                  {col.index + 1}.
                </span>
                <span>{col.label}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={Math.max(1, columns.length)}
                className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={row.id}
                className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/60 align-top"
              >
                {columns.map((col) => {
                  const val = row.cells[col.index] || '';
                  const isStatusCol = statusColIndices.includes(col.index);
                  const isNumericLike =
                    col.index === 0 ||
                    /^(\d+([.,]\d+)?\s*%?|-)$/.test(val) ||
                    /^\d{10,}$/.test(val);

                  return (
                    <td
                      key={col.index}
                      className={`py-2 px-2.5 border-r border-slate-100 dark:border-slate-800/70 ${getStickyClass(
                        col.index,
                        false
                      )} ${
                        isNumericLike ? 'font-mono tabular-nums' : ''
                      } ${
                        val.length > 55
                          ? 'min-w-[220px] max-w-[320px] whitespace-normal leading-snug'
                          : 'whitespace-nowrap'
                      }`}
                    >
                      {!val ? (
                        <span className="text-slate-300 dark:text-slate-600">—</span>
                      ) : isHttpUrl(val) ? (
                        <a
                          href={val}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline font-medium whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>Buka Link</span>
                        </a>
                      ) : isStatusCol ? (
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded whitespace-nowrap ${getStatusBadgeClass(
                            val
                          )}`}
                        >
                          {val}
                        </span>
                      ) : (
                        <span
                          className={
                            col.index === secondSticky
                              ? 'font-semibold text-slate-900 dark:text-slate-100'
                              : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          {val}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PbPdPerluasanSection() {
  const [dataset, setDataset] = useState<PbPdFullDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [activeSheet, setActiveSheet] = useState<ActiveSheetTab>('all');
  const [overviewTableSheet, setOverviewTableSheet] =
    useState<'2026' | 'lsp'>('2026');

  // Sheet 2026 controls
  const [group2026By, setGroup2026By] =
    useState<PbPd2026GroupBy>('statusPermohonan');
  const [selected2026Key, setSelected2026Key] = useState<string | null>(null);
  const [search2026, setSearch2026] = useState('');
  const [filter2026Mutasi, setFilter2026Mutasi] = useState('ALL');
  const [filter2026Status, setFilter2026Status] = useState('ALL');
  const [filter2026Kec, setFilter2026Kec] = useState('ALL');
  const [mode2026, setMode2026] = useState<TableDisplayMode>('all-columns');

  // Sheet LSP controls
  const [groupLspBy, setGroupLspBy] = useState<PbPdLspGroupBy>('kategoriSloLsp');
  const [selectedLspKey, setSelectedLspKey] = useState<string | null>(null);
  const [searchLsp, setSearchLsp] = useState('');
  const [modeLsp, setModeLsp] = useState<TableDisplayMode>('all-columns');

  // Sheet Ket. controls
  const [searchKet, setSearchKet] = useState('');

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const next = await fetchPbPdFullDataset();
      setDataset(next);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data spreadsheet PB/PD Perluasan.'
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadData();
    const syncActive = () => {
      if (document.visibilityState === 'visible') {
        loadData(true);
      }
    };
    const interval = window.setInterval(syncActive, 60_000);
    document.addEventListener('visibilitychange', syncActive);
    window.addEventListener('focus', syncActive);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', syncActive);
      window.removeEventListener('focus', syncActive);
    };
  }, [loadData]);

  const columns2026 = useMemo(() => dataset?.columns2026 || [], [dataset]);
  const sheet2026 = useMemo(() => dataset?.sheet2026 || [], [dataset]);
  const columnsLsp = useMemo(() => dataset?.columnsLsp || [], [dataset]);
  const sheetLsp = useMemo(() => dataset?.sheetLsp || [], [dataset]);
  const sheetKetNotes = useMemo(() => dataset?.sheetKetNotes || [], [dataset]);
  const sheetKetHolidays = useMemo(
    () => dataset?.sheetKetHolidays || [],
    [dataset]
  );

  // Overview aggregations across all 3 sheets
  const workbookSummary = useMemo(() => {
    const pbCount = sheet2026.filter((r) =>
      r.mutasi.toUpperCase().includes('PASANG BARU')
    ).length;
    const pdCount = sheet2026.filter((r) =>
      r.mutasi.toUpperCase().includes('PERUBAHAN DAYA')
    ).length;
    const peremajaanCount = sheet2026.filter((r) =>
      r.statusPermohonan.toUpperCase().includes('PEREMAJAAN')
    ).length;
    const lspBatalCount = sheetLsp.filter(
      (r) => r.kategoriSloLsp === 'Batal LSP'
    ).length;
    const lspBayarCount = sheetLsp.filter((r) => Boolean(r.tglBayar)).length;

    return {
      totalAllPermohonan: sheet2026.length + sheetLsp.length,
      pbCount,
      pdCount,
      peremajaanCount,
      lspBatalCount,
      lspBayarCount,
      ketTotal: sheetKetNotes.length + sheetKetHolidays.length,
    };
  }, [sheet2026, sheetLsp, sheetKetNotes, sheetKetHolidays]);

  // Sheet 2026 groupings & filtering
  const groups2026 = useMemo(
    () => groupPbPd2026Records(sheet2026, group2026By),
    [sheet2026, group2026By]
  );

  const selectedGroup2026 = useMemo(
    () =>
      selected2026Key
        ? groups2026.find((g) => g.key === selected2026Key) || null
        : null,
    [groups2026, selected2026Key]
  );

  const filtered2026 = useMemo<PbPd2026Record[]>(() => {
    const base = selectedGroup2026 ? selectedGroup2026.records : sheet2026;
    const q = search2026.trim().toLowerCase();
    return base.filter((r) => {
      if (filter2026Mutasi !== 'ALL' && r.mutasi !== filter2026Mutasi) {
        return false;
      }
      if (
        filter2026Status !== 'ALL' &&
        r.statusPermohonan !== filter2026Status
      ) {
        return false;
      }
      if (filter2026Kec !== 'ALL' && r.kecamatan !== filter2026Kec) {
        return false;
      }
      if (!q) return true;
      return r.cells.some((c) => c.toLowerCase().includes(q));
    });
  }, [
    selectedGroup2026,
    sheet2026,
    search2026,
    filter2026Mutasi,
    filter2026Status,
    filter2026Kec,
  ]);

  // Sheet LSP groupings & filtering
  const groupsLsp = useMemo(
    () => groupPbPdLspRecords(sheetLsp, groupLspBy),
    [sheetLsp, groupLspBy]
  );

  const selectedGroupLsp = useMemo(
    () =>
      selectedLspKey ? groupsLsp.find((g) => g.key === selectedLspKey) || null : null,
    [groupsLsp, selectedLspKey]
  );

  const filteredLsp = useMemo<PbPdLspRecord[]>(() => {
    const base = selectedGroupLsp ? selectedGroupLsp.records : sheetLsp;
    const q = searchLsp.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) => r.cells.some((c) => c.toLowerCase().includes(q)));
  }, [selectedGroupLsp, sheetLsp, searchLsp]);

  const filteredHolidays = useMemo(() => {
    const q = searchKet.trim().toLowerCase();
    if (!q) return sheetKetHolidays;
    return sheetKetHolidays.filter(
      (h) =>
        h.deskripsi.toLowerCase().includes(q) ||
        h.tanggal.toLowerCase().includes(q)
    );
  }, [sheetKetHolidays, searchKet]);

  const activeSheetMeta =
    PB_PD_SHEETS.find((s) => s.id === activeSheet) || PB_PD_SHEETS[0];

  const sheetDistributionDonut = useMemo(
    () => [
      { label: 'Sheet 2026 (PB/PD)', value: sheet2026.length, color: '#0284c7' },
      { label: 'Sheet LSP (AP2T/SLO)', value: sheetLsp.length, color: '#059669' },
      {
        label: 'Sheet Ket. (Referensi)',
        value: workbookSummary.ketTotal,
        color: '#d97706',
      },
    ],
    [sheet2026.length, sheetLsp.length, workbookSummary.ketTotal]
  );

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Monitoring PB PD Perluasan &amp; Potensial · 3 Sheet Live</span>
            </div>
            <h1 className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 font-display">
              Monitoring PB, PD, Perluasan &amp; Potensial ULP Kalebajeng
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
              {dataset?.title || 'Memuat seluruh sheet dari spreadsheet terlampir...'}
              {dataset
                ? ` · ${columns2026.length} kolom (2026) · ${columnsLsp.length} kolom (LSP) · Disinkronkan ${dataset.fetchedAt.toLocaleTimeString(
                    'id-ID',
                    {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    }
                  )}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={
                activeSheet === 'all'
                  ? `https://docs.google.com/spreadsheets/d/${PB_PD_SPREADSHEET_ID}/edit?gid=140481099#gid=140481099`
                  : activeSheetMeta.editUrl
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Buka Spreadsheet</span>
            </a>

            <button
              type="button"
              disabled={loading}
              onClick={() => loadData()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Menyinkronkan...' : 'Muat Ulang Live'}</span>
            </button>

            {(activeSheet === '2026' ||
              (activeSheet === 'all' && overviewTableSheet === '2026')) &&
              filtered2026.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    exportPbPd2026ToCSV(
                      filtered2026,
                      columns2026,
                      selectedGroup2026 ? selectedGroup2026.label : group2026By
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-amber-300/90 hover:bg-amber-400 border border-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor CSV ({filtered2026.length})</span>
                </button>
              )}

            {(activeSheet === 'lsp' ||
              (activeSheet === 'all' && overviewTableSheet === 'lsp')) &&
              filteredLsp.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    exportPbPdLspToCSV(
                      filteredLsp,
                      columnsLsp,
                      selectedGroupLsp ? selectedGroupLsp.label : groupLspBy
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-amber-300/90 hover:bg-amber-400 border border-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor CSV ({filteredLsp.length})</span>
                </button>
              )}
          </div>
        </div>

        {/* Sheet Selector Tabs (All Sheets + Individual Sheets) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSheet('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              activeSheet === 'all'
                ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 hover:border-cyan-200 dark:hover:border-cyan-700'
            }`}
          >
            Semua Sheet ({PB_PD_SHEETS.length})
          </button>

          {PB_PD_SHEETS.map((sh) => {
            const isActive = activeSheet === sh.id;
            const count =
              sh.id === '2026'
                ? sheet2026.length
                : sh.id === 'lsp'
                ? sheetLsp.length
                : workbookSummary.ketTotal;
            return (
              <button
                key={sh.id}
                type="button"
                onClick={() => setActiveSheet(sh.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 hover:border-cyan-200 dark:hover:border-cyan-700'
                }`}
              >
                {sh.label} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !dataset ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <div className="h-5 w-72 bg-slate-100 dark:bg-slate-800 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 bg-slate-100 dark:bg-slate-800 rounded-lg"
              />
            ))}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
            Menghubungkan dan membaca 3 sheet (2026, LSP, Ket.) dari Google Sheets...
          </div>
        </div>
      ) : (
        <>
          {/* ALL SHEETS OVERVIEW */}
          {activeSheet === 'all' && (
            <div className="space-y-6">
              {/* Top KPI Strip */}
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>Total Permohonan</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {workbookSummary.totalAllPermohonan}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                    {sheet2026.length} (2026) + {sheetLsp.length} (LSP)
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-cyan-200 dark:border-cyan-800/80 shadow-2xs">
                  <div className="text-[11px] font-medium text-cyan-800 dark:text-cyan-400 uppercase flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Sheet 2026 (PB / PD)</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                    {sheet2026.length}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                    {workbookSummary.pbCount} PB · {workbookSummary.pdCount} PD ·{' '}
                    {columns2026.length} Kolom
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 shadow-2xs">
                  <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-400 uppercase flex items-center gap-1">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Sheet LSP (AP2T)</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {sheetLsp.length}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-300 font-mono">
                    {workbookSummary.lspBayarCount} Bayar ·{' '}
                    {workbookSummary.lspBatalCount} Batal · {columnsLsp.length} Kolom
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 shadow-2xs">
                  <div className="text-[11px] font-medium text-amber-800 dark:text-amber-400 uppercase flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Sheet Ket. (Referensi)</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-800 dark:text-amber-400">
                    {workbookSummary.ketTotal}
                  </div>
                  <div className="mt-1 text-[11px] text-amber-800 dark:text-amber-300 font-mono">
                    {sheetKetNotes.length} status · {sheetKetHolidays.length} hari libur
                  </div>
                </div>
              </section>

              {/* Grouped Cards Per Sheet */}
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono font-semibold text-cyan-700 dark:text-cyan-400 uppercase">
                          Sheet 1 · gid=140481099 · {columns2026.length} Kolom
                        </span>
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          Sheet 2026 — PB/PD &amp; Perluasan
                        </h2>
                      </div>
                      <span className="text-xl font-bold font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                        {sheet2026.length}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {PB_PD_SHEETS[0].description}
                    </p>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Kelompok Status Permohonan
                      </div>
                      {groupPbPd2026Records(sheet2026, 'statusPermohonan').map(
                        (grp) => (
                          <div
                            key={grp.key}
                            className="flex items-center justify-between text-xs py-0.5"
                          >
                            <span className="text-slate-700 dark:text-slate-200 font-medium">
                              {grp.label}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {grp.count} ({grp.percentage.toFixed(0)}%)
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSheet('2026')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>Buka Pengelompokan Sheet 2026</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 uppercase">
                          Sheet 2 · gid=396912429 · {columnsLsp.length} Kolom
                        </span>
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          Sheet LSP — AP2T &amp; Penerbit SLO
                        </h2>
                      </div>
                      <span className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {sheetLsp.length}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {PB_PD_SHEETS[1].description}
                    </p>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Kelompok Status SLO / LSP
                      </div>
                      {groupPbPdLspRecords(sheetLsp, 'kategoriSloLsp').map(
                        (grp) => (
                          <div
                            key={grp.key}
                            className="flex items-center justify-between text-xs py-0.5"
                          >
                            <span className="text-slate-700 dark:text-slate-200 font-medium truncate pr-2">
                              {grp.label}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                              {grp.count} ({grp.percentage.toFixed(0)}%)
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSheet('lsp')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>Buka Pengelompokan Sheet LSP</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-400 uppercase">
                          Sheet 3 · gid=1185478735
                        </span>
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          Sheet Ket. — Status &amp; Libur
                        </h2>
                      </div>
                      <span className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {workbookSummary.ketTotal}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {PB_PD_SHEETS[2].description}
                    </p>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Keterangan Status Warna Sheet
                      </div>
                      {sheetKetNotes.slice(0, 4).map((n) => (
                        <div
                          key={n.id}
                          className="text-xs text-slate-700 dark:text-slate-300 leading-snug"
                        >
                          <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                            {n.urutan}.
                          </span>{' '}
                          {n.keterangan}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSheet('ket')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-amber-300/90 hover:bg-amber-400 border border-amber-400 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>Lihat Referensi &amp; Libur ({sheetKetHolidays.length})</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </section>

              {/* Cross-Sheet Visual Charts */}
              <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Proporsi Baris Data per Sheet Spreadsheet
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Perbandingan isi data di seluruh 3 sheet (2026, LSP, dan Ket.).
                    </p>
                  </div>
                  <DonutChart
                    segments={sheetDistributionDonut}
                    centerTitle="Total Entri"
                    centerValue={String(
                      sheet2026.length + sheetLsp.length + workbookSummary.ketTotal
                    )}
                    ariaLabel="Proporsi data per sheet"
                  />
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Sebaran Kecamatan Teratas (Sheet 2026)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pengelompokan wilayah permohonan PB/PD &amp; perluasan tahun 2026.
                    </p>
                  </div>
                  <HorizontalBarChart
                    data={groupPbPd2026Records(sheet2026, 'kecamatan')
                      .slice(0, 8)
                      .map((g, idx) => ({
                        label: g.label,
                        value: g.count,
                        unit: 'plg',
                        color: CHART_PALETTE[idx % CHART_PALETTE.length],
                      }))}
                    emptyText="Belum ada data kecamatan."
                  />
                </div>
              </section>

              {/* Direct Full-Column Spreadsheet Data Explorer in Overview */}
              <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                      <Columns3 className="w-4 h-4 shrink-0" />
                      <span>Tampilan Semua Kolom Spreadsheet Live</span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {overviewTableSheet === '2026'
                        ? `Sheet 2026 — Seluruh ${columns2026.length} Kolom (${filtered2026.length} Baris)`
                        : `Sheet LSP — Seluruh ${columnsLsp.length} Kolom (${filteredLsp.length} Baris)`}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Menampilkan seluruh kolom asli dari Google Spreadsheet secara berurutan. Geser ke kanan untuk melihat kolom lanjutan.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOverviewTableSheet('2026')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        overviewTableSheet === '2026'
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Sheet 2026 ({columns2026.length} Kolom)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverviewTableSheet('lsp')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        overviewTableSheet === 'lsp'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Sheet LSP ({columnsLsp.length} Kolom)
                    </button>
                  </div>
                </div>

                {overviewTableSheet === '2026' ? (
                  <>
                    <div className="relative max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search2026}
                        onChange={(e) => setSearch2026(e.target.value)}
                        placeholder="Cari di seluruh 62 kolom Sheet 2026..."
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                      />
                    </div>
                    <FullColumnSpreadsheetTable
                      columns={columns2026}
                      rows={filtered2026}
                      stickyColIndices={[0, 2]}
                      statusColIndices={[16, 25, 28, 33]}
                      emptyText="Tidak ada baris pada Sheet 2026 yang cocok dengan pencarian."
                    />
                  </>
                ) : (
                  <>
                    <div className="relative max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchLsp}
                        onChange={(e) => setSearchLsp(e.target.value)}
                        placeholder="Cari di seluruh 46 kolom Sheet LSP..."
                        className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                      />
                    </div>
                    <FullColumnSpreadsheetTable
                      columns={columnsLsp}
                      rows={filteredLsp}
                      stickyColIndices={[0, 4]}
                      statusColIndices={[25, 33]}
                      emptyText="Tidak ada baris pada Sheet LSP yang cocok dengan pencarian."
                    />
                  </>
                )}
              </section>
            </div>
          )}

          {/* SHEET 2026 VIEW */}
          {activeSheet === '2026' && (
            <div className="space-y-6">
              {/* Grouping Selector + Group Cards */}
              <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                      <FolderKanban className="w-4 h-4 shrink-0" />
                      <span>
                        Pengelompokan Sheet 2026 (gid=140481099 · {columns2026.length}{' '}
                        Kolom)
                      </span>
                    </div>
                    <h2 className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {groups2026.length} Kelompok · {sheet2026.length} Permohonan PB/PD
                    </h2>
                  </div>

                  {(selected2026Key ||
                    search2026 ||
                    filter2026Mutasi !== 'ALL' ||
                    filter2026Status !== 'ALL' ||
                    filter2026Kec !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected2026Key(null);
                        setSearch2026('');
                        setFilter2026Mutasi('ALL');
                        setFilter2026Status('ALL');
                        setFilter2026Kec('ALL');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {GROUP_2026_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setGroup2026By(m.id);
                        setSelected2026Key(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        group2026By === m.id
                          ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[380px] overflow-y-auto pr-1">
                  {groups2026.map((grp, idx) => {
                    const isSelected = selected2026Key === grp.key;
                    const color = CHART_PALETTE[idx % CHART_PALETTE.length];
                    return (
                      <button
                        key={grp.key}
                        type="button"
                        onClick={() =>
                          setSelected2026Key((prev) =>
                            prev === grp.key ? null : grp.key
                          )
                        }
                        className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-cyan-50/90 dark:bg-cyan-950/50 border-cyan-500 ring-1 ring-cyan-500/30'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-cyan-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 break-words">
                            {grp.label}
                          </span>
                          <span className="text-sm font-bold font-mono tabular-nums text-cyan-700 dark:text-cyan-400 shrink-0">
                            {grp.count}
                          </span>
                        </div>

                        {grp.subBreakdown.length > 0 && (
                          <div className="space-y-0.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                            {grp.subBreakdown.slice(0, 3).map((sub) => (
                              <div
                                key={sub.label}
                                className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                <span className="truncate pr-2">{sub.label}</span>
                                <span className="font-mono tabular-nums font-semibold shrink-0">
                                  {sub.count}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>Porsi</span>
                            <span>{grp.percentage.toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded overflow-hidden">
                            <div
                              className="h-full rounded"
                              style={{
                                width: `${Math.max(4, grp.percentage)}%`,
                                backgroundColor: color,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Charts */}
              <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Proporsi Kelompok Aktif (Sheet 2026)
                  </h2>
                  <DonutChart
                    segments={groups2026.slice(0, 7).map((g, idx) => ({
                      label: g.label,
                      value: g.count,
                      color: CHART_PALETTE[idx % CHART_PALETTE.length],
                    }))}
                    centerTitle="Total"
                    centerValue={String(sheet2026.length)}
                  />
                </div>

                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Peringkat Terbanyak (Sheet 2026)
                  </h2>
                  <HorizontalBarChart
                    data={groups2026.slice(0, 10).map((g, idx) => ({
                      label: g.label,
                      value: g.count,
                      unit: 'plg',
                      color: CHART_PALETTE[idx % CHART_PALETTE.length],
                    }))}
                  />
                </div>
              </section>

              {/* Sheet 2026 Table (All 62 Columns Default + Compact Mode) */}
              <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Daftar Permohonan Sheet 2026
                      {selectedGroup2026
                        ? ` — Grup: ${selectedGroup2026.label}`
                        : ''}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Menampilkan seluruh {columns2026.length} kolom asli spreadsheet secara lengkap atau mode ringkas.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-xs font-mono tabular-nums font-semibold text-cyan-700 dark:text-cyan-400 mr-1">
                      {filtered2026.length} / {sheet2026.length} data
                    </span>

                    <button
                      type="button"
                      onClick={() => setMode2026('all-columns')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        mode2026 === 'all-columns'
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                      <span>Semua Kolom ({columns2026.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode2026('compact')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        mode2026 === 'compact'
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <LayoutList className="w-3.5 h-3.5" />
                      <span>Ringkas</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2">
                  <div className="xl:col-span-5 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search2026}
                      onChange={(e) => setSearch2026(e.target.value)}
                      placeholder="Cari nilai di seluruh 62 kolom Sheet 2026..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </div>
                  <div className="xl:col-span-2">
                    <select
                      aria-label="Filter mutasi"
                      value={filter2026Mutasi}
                      onChange={(e) => setFilter2026Mutasi(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                    >
                      <option value="ALL">Semua Mutasi</option>
                      {Array.from(new Set(sheet2026.map((r) => r.mutasi))).map(
                        (m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="xl:col-span-2">
                    <select
                      aria-label="Filter status permohonan"
                      value={filter2026Status}
                      onChange={(e) => setFilter2026Status(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                    >
                      <option value="ALL">Semua Status</option>
                      {Array.from(
                        new Set(sheet2026.map((r) => r.statusPermohonan))
                      ).map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="xl:col-span-3">
                    <select
                      aria-label="Filter kecamatan"
                      value={filter2026Kec}
                      onChange={(e) => setFilter2026Kec(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                    >
                      <option value="ALL">Semua Kecamatan</option>
                      {Array.from(
                        new Set(sheet2026.map((r) => r.kecamatan))
                      )
                        .sort()
                        .map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {mode2026 === 'all-columns' ? (
                  <FullColumnSpreadsheetTable
                    columns={columns2026}
                    rows={filtered2026}
                    stickyColIndices={[0, 2]}
                    statusColIndices={[16, 25, 28, 33]}
                    emptyText="Tidak ada permohonan yang cocok dengan filter saat ini."
                  />
                ) : (
                  <div className="overflow-x-auto max-h-[540px] border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/90 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">No</th>
                          <th className="py-2.5 px-3 font-semibold">Pelanggan &amp; PIC</th>
                          <th className="py-2.5 px-3 font-semibold">Lokasi (Dusun/Desa/Kec)</th>
                          <th className="py-2.5 px-3 font-semibold">Agenda · Mutasi · Daya</th>
                          <th className="py-2.5 px-3 font-semibold">Status Permohonan</th>
                          <th className="py-2.5 px-3 font-semibold">Teknik · KKP · SPBJ</th>
                          <th className="py-2.5 px-3 font-semibold">Catatan / Solusi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filtered2026.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                            >
                              Tidak ada permohonan yang cocok dengan filter saat ini.
                            </td>
                          </tr>
                        ) : (
                          filtered2026.map((r) => (
                            <tr
                              key={r.id}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60 align-top"
                            >
                              <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                                {r.no}
                              </td>
                              <td className="py-2.5 px-3 min-w-[180px]">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {r.namaPelanggan}
                                </div>
                                {r.picTelepon && (
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                    PIC: {r.picTelepon}
                                  </div>
                                )}
                                {r.peruntukan && (
                                  <div className="text-[11px] text-cyan-700 dark:text-cyan-400 mt-0.5">
                                    {r.peruntukan}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 min-w-[170px]">
                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                  {r.kecamatan}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {[r.dusun, r.desaKelurahan]
                                    .filter(Boolean)
                                    .join(', ') || '—'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 min-w-[190px] font-mono tabular-nums text-[11px]">
                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                  {r.mutasi}
                                </div>
                                <div className="text-slate-600 dark:text-slate-400">
                                  {r.tarifSebelum || '—'} {r.dayaSebelum || ''} →{' '}
                                  <strong className="text-slate-900 dark:text-slate-100">
                                    {r.tarifSesudah} {r.dayaSesudah} VA
                                  </strong>
                                </div>
                                {r.nomorAgenda && (
                                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                                    Agenda: {r.nomorAgenda}
                                  </div>
                                )}
                                {r.idPelanggan && (
                                  <div className="text-slate-500 dark:text-slate-400">
                                    IDPel: {r.idPelanggan}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 min-w-[160px]">
                                <span
                                  className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded ${getStatusBadgeClass(
                                    r.statusPermohonan
                                  )}`}
                                >
                                  {r.statusPermohonan}
                                </span>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 space-y-0.5">
                                  {r.tanggalMohon && <div>Mohon: {r.tanggalMohon}</div>}
                                  {r.tanggalBayar && <div>Bayar: {r.tanggalBayar}</div>}
                                  {(r.durasiKalender || r.durasiKerja) && (
                                    <div>
                                      Durasi: {r.durasiKalender || '—'} kal /{' '}
                                      {r.durasiKerja || '—'} kerja
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 min-w-[200px] text-[11px] space-y-0.5">
                                <div>
                                  Survey: <strong>{r.statusSurvey}</strong> · Gambar:{' '}
                                  <strong>{r.statusGambar}</strong>
                                </div>
                                {r.linkGambar && isHttpUrl(r.linkGambar) && (
                                  <div>
                                    <a
                                      href={r.linkGambar}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline font-medium"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Link Gambar Teknik</span>
                                    </a>
                                  </div>
                                )}
                                <div className="text-slate-600 dark:text-slate-300">
                                  AMS: {r.statusSuratAms}
                                  {r.statusPersetujuanUp3 !== 'Belum Disetujui'
                                    ? ` · UP3: ${r.statusPersetujuanUp3}`
                                    : ''}
                                </div>
                                {(r.progressPerluasan !== 'Belum Diisi' ||
                                  r.vendorJaringan !== 'Belum Ditunjuk') && (
                                  <div className="text-slate-600 dark:text-slate-300">
                                    Perluasan: {r.progressPerluasan} ·{' '}
                                    {r.vendorJaringan}
                                  </div>
                                )}
                                {r.nomorSpbj && (
                                  <div className="font-mono text-slate-500 dark:text-slate-400">
                                    SPBJ: {r.nomorSpbj}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 min-w-[180px] text-[11px] text-slate-600 dark:text-slate-300">
                                {r.ketGambar && <div>{r.ketGambar}</div>}
                                {r.solusi && (
                                  <div className="font-medium text-cyan-700 dark:text-cyan-400 mt-0.5">
                                    Solusi: {r.solusi}
                                  </div>
                                )}
                                {!r.ketGambar && !r.solusi && (
                                  <span className="text-slate-400 dark:text-slate-500">
                                    —
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SHEET LSP VIEW */}
          {activeSheet === 'lsp' && (
            <div className="space-y-6">
              <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <FolderKanban className="w-4 h-4 shrink-0" />
                      <span>
                        Pengelompokan Sheet LSP (gid=396912429 · {columnsLsp.length}{' '}
                        Kolom)
                      </span>
                    </div>
                    <h2 className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {groupsLsp.length} Kelompok · {sheetLsp.length} Permohonan AP2T / LSP
                    </h2>
                  </div>

                  {(selectedLspKey || searchLsp) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLspKey(null);
                        setSearchLsp('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {GROUP_LSP_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setGroupLspBy(m.id);
                        setSelectedLspKey(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        groupLspBy === m.id
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {groupsLsp.map((grp, idx) => {
                    const isSelected = selectedLspKey === grp.key;
                    const color = CHART_PALETTE[idx % CHART_PALETTE.length];
                    return (
                      <button
                        key={grp.key}
                        type="button"
                        onClick={() =>
                          setSelectedLspKey((prev) =>
                            prev === grp.key ? null : grp.key
                          )
                        }
                        className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-500 ring-1 ring-emerald-500/30'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {grp.label}
                          </span>
                          <span className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                            {grp.count}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>Porsi</span>
                            <span>{grp.percentage.toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded overflow-hidden">
                            <div
                              className="h-full rounded"
                              style={{
                                width: `${Math.max(5, grp.percentage)}%`,
                                backgroundColor: color,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Proporsi Sheet LSP
                  </h2>
                  <DonutChart
                    segments={groupsLsp.map((g, idx) => ({
                      label: g.label,
                      value: g.count,
                      color: CHART_PALETTE[idx % CHART_PALETTE.length],
                    }))}
                    centerTitle="Total LSP"
                    centerValue={String(sheetLsp.length)}
                  />
                </div>
                <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Jumlah per Kelompok LSP
                  </h2>
                  <HorizontalBarChart
                    data={groupsLsp.map((g, idx) => ({
                      label: g.label,
                      value: g.count,
                      unit: 'plg',
                      color: CHART_PALETTE[idx % CHART_PALETTE.length],
                    }))}
                  />
                </div>
              </section>

              <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Rincian Data Sheet LSP
                      {selectedGroupLsp ? ` — ${selectedGroupLsp.label}` : ''}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Menampilkan seluruh {columnsLsp.length} kolom AP2T &amp; LSP secara lengkap atau mode ringkas.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 mr-1">
                      {filteredLsp.length} / {sheetLsp.length} data
                    </span>

                    <button
                      type="button"
                      onClick={() => setModeLsp('all-columns')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        modeLsp === 'all-columns'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                      <span>Semua Kolom ({columnsLsp.length})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setModeLsp('compact')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        modeLsp === 'compact'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <LayoutList className="w-3.5 h-3.5" />
                      <span>Ringkas</span>
                    </button>
                  </div>
                </div>

                <div className="relative max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchLsp}
                    onChange={(e) => setSearchLsp(e.target.value)}
                    placeholder="Cari di seluruh 46 kolom Sheet LSP..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>

                {modeLsp === 'all-columns' ? (
                  <FullColumnSpreadsheetTable
                    columns={columnsLsp}
                    rows={filteredLsp}
                    stickyColIndices={[0, 4]}
                    statusColIndices={[25, 33]}
                    emptyText="Tidak ada data Sheet LSP yang cocok dengan filter."
                  />
                ) : (
                  <div className="overflow-x-auto max-h-[500px] border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/90 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">No Agenda &amp; ID</th>
                          <th className="py-2.5 px-3 font-semibold">Pemohon &amp; Alamat</th>
                          <th className="py-2.5 px-3 font-semibold">Tarif / Daya &amp; Paket</th>
                          <th className="py-2.5 px-3 font-semibold">Biaya &amp; Tgl Bayar</th>
                          <th className="py-2.5 px-3 font-semibold">Status &amp; SLO/LSP</th>
                          <th className="py-2.5 px-3 font-semibold">Penerbit NIDI / SLO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredLsp.map((r) => (
                          <tr
                            key={r.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60 align-top"
                          >
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] min-w-[155px]">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {r.noAgenda}
                              </div>
                              {r.idPel && (
                                <div className="text-slate-500 dark:text-slate-400">
                                  IDPel: {r.idPel}
                                </div>
                              )}
                              {r.tglMohon && (
                                <div className="text-slate-500 dark:text-slate-400">
                                  Mohon: {r.tglMohon}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 min-w-[200px]">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {r.nama}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                {r.alamat || '—'}
                              </div>
                              {r.noHp && (
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                  HP: {r.noHp}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 min-w-[155px] text-[11px]">
                              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {r.tarif} · {r.daya} VA
                              </div>
                              <div className="text-slate-600 dark:text-slate-300">
                                {r.paketSar}
                              </div>
                              <div className="text-slate-500 dark:text-slate-400">
                                {r.asalMohon}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] min-w-[130px]">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {r.totalBiaya ? `Rp ${r.totalBiaya}` : '—'}
                              </div>
                              <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                                Bayar: {r.tglBayar || 'Belum'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 min-w-[170px] space-y-1">
                              <span
                                className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded ${getStatusBadgeClass(
                                  r.kategoriSloLsp
                                )}`}
                              >
                                {r.kategoriSloLsp}
                              </span>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                AP2T: {r.statusPermohonan}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 min-w-[210px] text-[11px] text-slate-600 dark:text-slate-300">
                              {r.penerbitNidi && <div>NIDI: {r.penerbitNidi}</div>}
                              {r.penerbitSlo && <div>SLO: {r.penerbitSlo}</div>}
                              {!r.penerbitNidi && !r.penerbitSlo && (
                                <span className="text-slate-400 dark:text-slate-500">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SHEET KET. VIEW */}
          {activeSheet === 'ket' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Grup 1 · Keterangan Status Tahapan (Sheet Ket.)</span>
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Pedoman Status Monitoring Spreadsheet
                </h2>
                <div className="space-y-2">
                  {sheetKetNotes.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2.5"
                    >
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400 shrink-0">
                        {n.urutan}.
                      </span>
                      <span>{n.keterangan}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                      <CalendarDays className="w-4 h-4 shrink-0" />
                      <span>Grup 2 · Daftar Hari Libur Nasional (Sheet Ket.)</span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      Acuan Perhitungan Hari Kerja ({filteredHolidays.length} entri)
                    </h2>
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchKet}
                      onChange={(e) => setSearchKet(e.target.value)}
                      placeholder="Cari hari libur..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[420px] border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/90 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2 px-3 font-semibold">No</th>
                        <th className="py-2 px-3 font-semibold">Keterangan Hari Libur</th>
                        <th className="py-2 px-3 font-semibold">Tanggal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredHolidays.map((h, idx) => (
                        <tr
                          key={h.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                        >
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                            {h.deskripsi}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                            {h.tanggal}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
