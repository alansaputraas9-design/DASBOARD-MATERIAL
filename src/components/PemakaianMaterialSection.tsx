import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  Layers,
  Package,
  PackageCheck,
  RefreshCw,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchAllPemakaianSheets,
  fetchPemakaianSheetTab,
  MaterialCategoryGroup,
  PEMAKAIAN_SHEET_TABS,
  PemakaianMaterialRow,
  PemakaianSheetData,
  SheetQuarter,
} from '../services/pemakaianMaterialService';
import {
  DonutChart,
  GroupedBarChart,
  HorizontalBarChart,
  VerticalBarChart,
} from './Charts';

type ViewModeTab = 'sheet-table' | 'all-sheets' | 'charts-logs';
type GroupFilter = 'ALL' | MaterialCategoryGroup;
type RowFilter = 'all' | 'mutated' | 'in-stock';
type LogTypeFilter = 'all' | 'masuk' | 'keluar';

const QUARTERS: Array<{ id: SheetQuarter; label: string }> = [
  { id: 'TW I', label: 'Triwulan I (JAN–MAR)' },
  { id: 'TW II', label: 'Triwulan II (APR–JUNI)' },
  { id: 'TW III', label: 'Triwulan III (JULI–SEPT)' },
  { id: 'TW IV', label: 'Triwulan IV (OKT–DES)' },
];

function fmt(val: number, maxDecimals = 2): string {
  return val.toLocaleString('id-ID', { maximumFractionDigits: maxDecimals });
}

export function PemakaianMaterialSection() {
  // Default to JAN 2026 (gid=998488260) from user's spreadsheet URL
  const [selectedGid, setSelectedGid] = useState<string>('998488260');
  const [sheetsByGid, setSheetsByGid] = useState<
    Record<string, PemakaianSheetData>
  >({});
  const [loadingPrimary, setLoadingPrimary] = useState<boolean>(true);
  const [loadingAll, setLoadingAll] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewModeTab>('sheet-table');
  const [quarterFilter, setQuarterFilter] = useState<'ALL' | SheetQuarter>(
    'ALL'
  );
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('ALL');
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDailyColumns, setShowDailyColumns] = useState(false);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const [logTypeFilter, setLogTypeFilter] = useState<LogTypeFilter>('all');
  const [logDayFilter, setLogDayFilter] = useState<number | 'ALL'>('ALL');

  const loadSingleSheet = useCallback(async (gid: string, silent = false) => {
    const tab =
      PEMAKAIAN_SHEET_TABS.find((t) => t.gid === gid) ||
      PEMAKAIAN_SHEET_TABS[0];
    if (!silent) {
      setLoadingPrimary(true);
      setError(null);
    }
    try {
      const data = await fetchPemakaianSheetTab(tab);
      setSheetsByGid((prev) => ({
        ...prev,
        [data.tab.gid]: data,
      }));
      return data;
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data sheet dari spreadsheet.'
        );
      }
      return null;
    } finally {
      if (!silent) {
        setLoadingPrimary(false);
      }
    }
  }, []);

  const loadRemainingSheets = useCallback(async () => {
    setLoadingAll(true);
    try {
      const allMap = await fetchAllPemakaianSheets();
      setSheetsByGid((prev) => ({ ...prev, ...allMap }));
    } finally {
      setLoadingAll(false);
    }
  }, []);

  useEffect(() => {
    loadSingleSheet('998488260').then(() => {
      loadRemainingSheets();
    });
  }, [loadSingleSheet, loadRemainingSheets]);

  useEffect(() => {
    const syncActive = () => {
      if (document.visibilityState === 'visible') {
        loadSingleSheet(selectedGid, true);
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
  }, [selectedGid, loadSingleSheet]);

  const activeSheet: PemakaianSheetData | null =
    sheetsByGid[selectedGid] || null;

  function handleSelectSheet(gid: string, switchToTable = false) {
    setSelectedGid(gid);
    setExpandedRowId(null);
    setLogDayFilter('ALL');
    if (switchToTable) setViewMode('sheet-table');
    if (!sheetsByGid[gid]) {
      loadSingleSheet(gid, false);
    }
  }

  const visibleSheetTabs = useMemo(() => {
    if (quarterFilter === 'ALL') return PEMAKAIAN_SHEET_TABS;
    return PEMAKAIAN_SHEET_TABS.filter((t) => t.quarter === quarterFilter);
  }, [quarterFilter]);

  const filteredItems = useMemo<PemakaianMaterialRow[]>(() => {
    if (!activeSheet) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeSheet.items.filter((item) => {
      if (groupFilter !== 'ALL' && item.group !== groupFilter) return false;
      if (
        rowFilter === 'mutated' &&
        item.jumlahMasuk === 0 &&
        item.jumlahKeluar === 0
      ) {
        return false;
      }
      if (rowFilter === 'in-stock' && item.saldoAkhir <= 0) return false;
      if (q) {
        const hay = `${item.kode} ${item.nama} ${item.satuan} ${item.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSheet, groupFilter, rowFilter, searchQuery]);

  const groupedDisplaySections = useMemo(() => {
    const appRows = filteredItems.filter((i) => i.group === 'APP');
    const harRows = filteredItems.filter((i) => i.group === 'HAR');
    const sections: Array<{
      group: MaterialCategoryGroup;
      title: string;
      rows: PemakaianMaterialRow[];
      masuk: number;
      keluar: number;
      akhir: number;
    }> = [];
    if (appRows.length > 0) {
      sections.push({
        group: 'APP',
        title: 'Kelompok APP (Alat Pengukur & Pembatas)',
        rows: appRows,
        masuk: appRows.reduce((s, r) => s + r.jumlahMasuk, 0),
        keluar: appRows.reduce((s, r) => s + r.jumlahKeluar, 0),
        akhir: appRows.reduce((s, r) => s + r.saldoAkhir, 0),
      });
    }
    if (harRows.length > 0) {
      sections.push({
        group: 'HAR',
        title: 'Kelompok HAR (Pemeliharaan Jaringan & Distribusi)',
        rows: harRows,
        masuk: harRows.reduce((s, r) => s + r.jumlahMasuk, 0),
        keluar: harRows.reduce((s, r) => s + r.jumlahKeluar, 0),
        akhir: harRows.reduce((s, r) => s + r.saldoAkhir, 0),
      });
    }
    return sections;
  }, [filteredItems]);

  const allSheetsOverview = useMemo(() => {
    let loadedCount = 0;
    let totalMasukYear = 0;
    let totalKeluarYear = 0;
    let latestSaldoAkhir = 0;
    let latestSheetName = 'JAN 2026';

    const rows = PEMAKAIAN_SHEET_TABS.map((tab) => {
      const sheet = sheetsByGid[tab.gid] || null;
      if (sheet) {
        loadedCount++;
        totalMasukYear += sheet.summary.totalMasuk;
        totalKeluarYear += sheet.summary.totalKeluar;
        latestSaldoAkhir = sheet.summary.totalAkhir;
        latestSheetName = tab.sheetName;
      }
      return { tab, sheet };
    });

    return {
      rows,
      loadedCount,
      totalMasukYear,
      totalKeluarYear,
      latestSaldoAkhir,
      latestSheetName,
    };
  }, [sheetsByGid]);

  const yearlyComparisonChartData = useMemo(() => {
    return PEMAKAIAN_SHEET_TABS.map((tab) => {
      const s = sheetsByGid[tab.gid];
      return {
        category: tab.shortLabel,
        subLabel: tab.sheetName,
        values: {
          masuk: s ? s.summary.totalMasuk : 0,
          keluar: s ? s.summary.totalKeluar : 0,
        },
      };
    });
  }, [sheetsByGid]);

  const dailyFlowChartData = useMemo(() => {
    if (!activeSheet) return [];
    const items =
      groupFilter === 'ALL'
        ? activeSheet.items
        : activeSheet.items.filter((i) => i.group === groupFilter);

    return Array.from({ length: 31 }, (_, idx) => {
      let masuk = 0;
      let keluar = 0;
      for (const item of items) {
        const pt = item.daily[idx];
        if (pt) {
          masuk += pt.masuk;
          keluar += pt.keluar;
        }
      }
      return {
        label: String(idx + 1),
        value: masuk,
        secondaryValue: keluar,
      };
    });
  }, [activeSheet, groupFilter]);

  const topUsedMaterialsData = useMemo(() => {
    if (!activeSheet) return [];
    return [...activeSheet.items]
      .filter((i) => i.jumlahKeluar > 0)
      .filter((i) => groupFilter === 'ALL' || i.group === groupFilter)
      .sort((a, b) => b.jumlahKeluar - a.jumlahKeluar)
      .slice(0, 10)
      .map((item) => ({
        label: item.nama,
        subLabel: `${item.group} · ${item.kode}`,
        value: item.jumlahKeluar,
        unit: item.satuan,
        color: item.group === 'APP' ? '#0284c7' : '#d97706',
      }));
  }, [activeSheet, groupFilter]);

  const filteredDailyMutations = useMemo(() => {
    if (!activeSheet) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeSheet.dailyMutations.filter((m) => {
      if (groupFilter !== 'ALL' && m.group !== groupFilter) return false;
      if (logTypeFilter !== 'all' && m.type !== logTypeFilter) return false;
      if (logDayFilter !== 'ALL' && m.day !== logDayFilter) return false;
      if (q) {
        const hay = `${m.kode} ${m.nama} ${m.satuan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSheet, groupFilter, logTypeFilter, logDayFilter, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 font-display uppercase">
                  PEMAKAIAN MATERIAL GUDANG
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-semibold font-mono rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200">
                  12 Sheet · 2026
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {activeSheet?.up3Label || 'UP3 MAKASSAR SELATAN'} ·{' '}
                {activeSheet?.unitLabel || 'ULP KALEBAJENG'} · Dikelompokkan per sheet bulanan (JAN 2026 – DES2026)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode, nama material, satuan..."
                className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={loadingPrimary || loadingAll}
              onClick={() => {
                loadSingleSheet(selectedGid).then(() => loadRemainingSheets());
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-xl disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loadingPrimary || loadingAll ? 'animate-spin' : ''
                }`}
              />
              <span>
                {loadingPrimary || loadingAll
                  ? 'Menyinkronkan...'
                  : 'Sinkron Semua Sheet'}
              </span>
            </button>
          </div>
        </div>

        {/* Mode Switcher Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200/70">
            <button
              type="button"
              onClick={() => setViewMode('sheet-table')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'sheet-table'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5 shrink-0" />
              <span>Data Sheet ({activeSheet?.tab.shortLabel || 'JAN'})</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('all-sheets')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'all-sheets'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Rekap 12 Sheet</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('charts-logs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'charts-logs'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Grafik &amp; Mutasi</span>
            </button>
          </div>

          {/* Triwulan Filter for Sheet Tabs */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setQuarterFilter('ALL')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                quarterFilter === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Semua (12)
            </button>
            {QUARTERS.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setQuarterFilter(q.id)}
                title={q.label}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                  quarterFilter === q.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {q.id}
              </button>
            ))}
          </div>
        </div>

        {/* All 12 Sheet Selector Tabs */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CalendarRange className="w-3.5 h-3.5 text-cyan-600" />
              <span>
                Pilih Sheet Lembar Kerja ({visibleSheetTabs.length} sheet)
              </span>
            </span>
            <span className="font-mono tabular-nums">
              {allSheetsOverview.loadedCount}/12 sheet tersinkron
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-1.5">
            {visibleSheetTabs.map((tab) => {
              const sheetData = sheetsByGid[tab.gid];
              const isSelected = tab.gid === selectedGid;
              return (
                <button
                  key={tab.gid}
                  type="button"
                  onClick={() => handleSelectSheet(tab.gid)}
                  className={`px-2.5 py-2 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs'
                      : 'bg-slate-50/90 hover:bg-cyan-50/70 text-slate-800 border-slate-200 hover:border-cyan-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold tracking-tight truncate">
                      {tab.sheetName}
                    </span>
                    <span
                      className={`text-[10px] font-mono tabular-nums font-semibold ${
                        isSelected ? 'text-cyan-100' : 'text-slate-500'
                      }`}
                    >
                      {sheetData ? `${sheetData.summary.totalItems} item` : '…'}
                    </span>
                  </div>
                  <div
                    className={`mt-0.5 text-[10px] font-mono tabular-nums truncate ${
                      isSelected ? 'text-cyan-50' : 'text-slate-500'
                    }`}
                  >
                    {sheetData
                      ? `M:${fmt(sheetData.summary.totalMasuk, 0)} · K:${fmt(
                          sheetData.summary.totalKeluar,
                          0
                        )}`
                      : tab.quarter}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Loading Skeleton */}
      {loadingPrimary && !activeSheet ? (
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 bg-white border border-slate-200 rounded-xl"
            />
          ))}
        </section>
      ) : activeSheet ? (
        <>
          {/* 5-Card KPI Strip for Active Sheet */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                Sheet Aktif ({activeSheet.tab.sheetName})
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {activeSheet.summary.totalItems} Item
              </div>
              <div className="mt-0.5 text-[11px] text-slate-600 font-mono tabular-nums">
                APP {activeSheet.summary.appCount} · HAR{' '}
                {activeSheet.summary.harCount}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500 truncate">
                {activeSheet.saldoAwalLabel}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {fmt(activeSheet.summary.totalAwal, 0)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Saldo unit awal bulan
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Jumlah Masuk Material</span>
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
                +{fmt(activeSheet.summary.totalMasuk, 0)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                APP +{fmt(activeSheet.summary.appMasuk, 0)} · HAR +
                {fmt(activeSheet.summary.harMasuk, 0)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-amber-700 flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Jumlah Pemakaian</span>
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
                -{fmt(activeSheet.summary.totalKeluar, 0)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                APP -{fmt(activeSheet.summary.appKeluar, 0)} · HAR -
                {fmt(activeSheet.summary.harKeluar, 0)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5 col-span-2 md:col-span-1">
              <div className="text-[11px] font-medium text-cyan-700 flex items-center gap-1 truncate">
                <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{activeSheet.saldoAkhirLabel}</span>
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-cyan-700">
                {fmt(activeSheet.summary.totalAkhir, 0)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                {activeSheet.summary.activeCount} item bermutasi
              </div>
            </div>
          </section>

          {/* TAB 1: GROUPED SHEET TABLE (APP & HAR) */}
          {viewMode === 'sheet-table' && (
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {activeSheet.titleLabel} — {activeSheet.periodLabel}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Menampilkan {filteredItems.length} dari{' '}
                    {activeSheet.items.length} item (dikelompokkan APP &amp; HAR). Klik baris untuk rincian tanggal 1–31.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* APP / HAR Filter */}
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
                    {(['ALL', 'APP', 'HAR'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGroupFilter(g)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                          groupFilter === g
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {g === 'ALL' ? 'Semua' : g}
                      </button>
                    ))}
                  </div>

                  {/* Condition Filter */}
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
                    {[
                      { id: 'all' as const, label: 'Semua' },
                      { id: 'mutated' as const, label: 'Bermutasi' },
                      { id: 'in-stock' as const, label: 'Ada Saldo' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRowFilter(opt.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                          rowFilter === opt.id
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowDailyColumns((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      showDailyColumns
                        ? 'bg-cyan-600 text-white border-cyan-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {showDailyColumns
                      ? 'Ringkas Kolom'
                      : 'Tampilkan Harian 1–31'}
                  </button>
                </div>
              </div>

              {groupedDisplaySections.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Tidak ada material yang cocok dengan pencarian atau filter pada sheet{' '}
                  <strong>{activeSheet.tab.sheetName}</strong>.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                        <th className="py-2.5 px-3 text-left w-10">No</th>
                        <th className="py-2.5 px-3 text-left whitespace-nowrap">
                          Kode
                        </th>
                        <th className="py-2.5 px-3 text-left min-w-[240px]">
                          Nama Material
                        </th>
                        <th className="py-2.5 px-2.5 text-center">Stn</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          Saldo Awal
                        </th>
                        {showDailyColumns &&
                          Array.from({ length: 31 }, (_, i) => (
                            <th
                              key={`d-col-${i + 1}`}
                              colSpan={2}
                              className="py-1.5 px-1 text-center border-l border-slate-200 bg-slate-100/60 font-mono"
                            >
                              Tgl {i + 1}
                            </th>
                          ))}
                        <th className="py-2.5 px-3 text-right whitespace-nowrap text-emerald-700 border-l border-slate-200">
                          Jumlah Masuk
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap text-amber-700">
                          Jumlah Pemakaian
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap text-cyan-800">
                          Saldo Akhir
                        </th>
                      </tr>
                      {showDailyColumns && (
                        <tr className="bg-slate-100/70 border-b border-slate-200 text-[10px] font-semibold text-slate-500">
                          <th colSpan={5} className="py-1 px-3 text-left">
                            M = Masuk · K = Keluar
                          </th>
                          {Array.from({ length: 31 }, (_, i) => (
                            <Fragment key={`sub-d-${i + 1}`}>
                              <th className="py-1 px-1 text-right text-emerald-700 border-l border-slate-200">
                                M
                              </th>
                              <th className="py-1 px-1 text-right text-amber-700">
                                K
                              </th>
                            </Fragment>
                          ))}
                          <th colSpan={3} />
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {groupedDisplaySections.map((sec) => (
                        <Fragment key={sec.group}>
                          <tr className="bg-slate-100/80 border-y border-slate-200">
                            <td
                              colSpan={showDailyColumns ? 70 : 8}
                              className="py-2 px-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold font-mono ${
                                      sec.group === 'APP'
                                        ? 'bg-sky-100 text-sky-800 border border-sky-200'
                                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    {sec.group}
                                  </span>
                                  <span className="font-bold text-slate-800 text-xs">
                                    {sec.title} ({sec.rows.length} item)
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-600">
                                  Masuk: +{fmt(sec.masuk, 0)} · Pemakaian: -
                                  {fmt(sec.keluar, 0)} · Saldo Akhir:{' '}
                                  <strong className="text-slate-900">
                                    {fmt(sec.akhir, 0)}
                                  </strong>
                                </div>
                              </div>
                            </td>
                          </tr>

                          {sec.rows.map((item) => {
                            const isExpanded = expandedRowId === item.id;
                            const activeDays = item.daily.filter(
                              (d) => d.masuk > 0 || d.keluar > 0
                            );
                            return (
                              <Fragment key={item.id}>
                                <tr
                                  onClick={() =>
                                    setExpandedRowId((prev) =>
                                      prev === item.id ? null : item.id
                                    )
                                  }
                                  className={`cursor-pointer transition-colors ${
                                    isExpanded
                                      ? 'bg-cyan-50/70'
                                      : 'hover:bg-slate-50/90'
                                  }`}
                                >
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                                    <div className="inline-flex items-center gap-1">
                                      {isExpanded ? (
                                        <ChevronDown className="w-3 h-3 text-cyan-600" />
                                      ) : (
                                        <ChevronRight className="w-3 h-3 text-slate-400" />
                                      )}
                                      <span>{item.no}</span>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                    {item.kode}
                                  </td>
                                  <td className="py-2.5 px-3 font-medium text-slate-900">
                                    {item.nama}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-center font-mono text-slate-500">
                                    {item.satuan}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {fmt(item.saldoAwal)}
                                  </td>

                                  {showDailyColumns &&
                                    item.daily.map((d) => (
                                      <Fragment key={`${item.id}-d-${d.day}`}>
                                        <td
                                          className={`py-2 px-1 text-right font-mono tabular-nums border-l border-slate-100 ${
                                            d.masuk > 0
                                              ? 'text-emerald-700 font-semibold bg-emerald-50/40'
                                              : 'text-slate-300'
                                          }`}
                                        >
                                          {d.masuk > 0 ? fmt(d.masuk) : '·'}
                                        </td>
                                        <td
                                          className={`py-2 px-1 text-right font-mono tabular-nums ${
                                            d.keluar > 0
                                              ? 'text-amber-700 font-semibold bg-amber-50/40'
                                              : 'text-slate-300'
                                          }`}
                                        >
                                          {d.keluar > 0 ? fmt(d.keluar) : '·'}
                                        </td>
                                      </Fragment>
                                    ))}

                                  <td
                                    className={`py-2.5 px-3 text-right font-mono tabular-nums border-l border-slate-100 ${
                                      item.jumlahMasuk > 0
                                        ? 'text-emerald-700 font-bold'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {item.jumlahMasuk > 0
                                      ? `+${fmt(item.jumlahMasuk)}`
                                      : '0'}
                                  </td>
                                  <td
                                    className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                      item.jumlahKeluar > 0
                                        ? 'text-amber-700 font-bold'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {item.jumlahKeluar > 0
                                      ? `-${fmt(item.jumlahKeluar)}`
                                      : '0'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                                    {fmt(item.saldoAkhir)}
                                  </td>
                                </tr>

                                {isExpanded && (
                                  <tr className="bg-cyan-50/40">
                                    <td
                                      colSpan={showDailyColumns ? 70 : 8}
                                      className="px-4 py-3 border-b border-cyan-100"
                                    >
                                      <div className="space-y-2">
                                        <div className="text-[11px] font-bold text-slate-800">
                                          Rincian Mutasi Harian ({activeSheet.tab.sheetName}) —{' '}
                                          <span className="font-mono text-cyan-800">
                                            {item.kode}
                                          </span>{' '}
                                          · {item.nama}
                                        </div>
                                        {activeDays.length === 0 ? (
                                          <div className="text-xs text-slate-500">
                                            Tidak ada transaksi masuk maupun keluar selama bulan{' '}
                                            {activeSheet.tab.monthName}.
                                          </div>
                                        ) : (
                                          <div className="flex flex-wrap gap-2">
                                            {activeDays.map((d) => (
                                              <div
                                                key={`${item.id}-pill-${d.day}`}
                                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-mono tabular-nums"
                                              >
                                                <span className="font-bold text-slate-700">
                                                  Tgl {d.day}:
                                                </span>{' '}
                                                {d.masuk > 0 && (
                                                  <span className="text-emerald-700 font-semibold">
                                                    +{fmt(d.masuk)}{' '}
                                                  </span>
                                                )}
                                                {d.keluar > 0 && (
                                                  <span className="text-amber-700 font-semibold">
                                                    -{fmt(d.keluar)}
                                                  </span>
                                                )}
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: ALL 12 SHEETS GROUPED SUMMARY */}
          {viewMode === 'all-sheets' && (
            <section className="space-y-4">
              {/* Annual Aggregate Bar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-emerald-700">
                    Akumulasi Masuk 12 Sheet (JAN–DES 2026)
                  </div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                    +{fmt(allSheetsOverview.totalMasukYear, 0)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Tersinkron {allSheetsOverview.loadedCount} dari 12 sheet
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-amber-700">
                    Akumulasi Pemakaian 12 Sheet (JAN–DES 2026)
                  </div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                    -{fmt(allSheetsOverview.totalKeluarYear, 0)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Total material keluar APP &amp; HAR
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-medium text-cyan-700">
                    Saldo Akhir Sheet Terakhir ({allSheetsOverview.latestSheetName})
                  </div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-cyan-700">
                    {fmt(allSheetsOverview.latestSaldoAkhir, 0)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Posisi stok gudang terkini
                  </div>
                </div>
              </div>

              {/* Grouped Table by Triwulan & Sheet */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <div className="p-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">
                    Pengelompokan Seluruh Sheet Spreadsheet (JAN 2026 – DES2026)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Klik tombol <strong>Buka Sheet</strong> pada baris bulan manapun untuk melihat rincian material APP, HAR, dan transaksi hariannya.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                        <th className="py-2.5 px-3 text-left">Sheet Tab</th>
                        <th className="py-2.5 px-3 text-left">Periode</th>
                        <th className="py-2.5 px-3 text-center">Item (APP / HAR)</th>
                        <th className="py-2.5 px-3 text-right">Saldo Awal</th>
                        <th className="py-2.5 px-3 text-right text-emerald-700">
                          Jumlah Masuk
                        </th>
                        <th className="py-2.5 px-3 text-right text-amber-700">
                          Jumlah Pemakaian
                        </th>
                        <th className="py-2.5 px-3 text-right text-cyan-800">
                          Saldo Akhir
                        </th>
                        <th className="py-2.5 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {QUARTERS.filter(
                        (q) => quarterFilter === 'ALL' || quarterFilter === q.id
                      ).map((q) => {
                        const qRows = allSheetsOverview.rows.filter(
                          (r) => r.tab.quarter === q.id
                        );
                        return (
                          <Fragment key={q.id}>
                            <tr className="bg-slate-100/80 border-y border-slate-200">
                              <td
                                colSpan={8}
                                className="py-2 px-3 font-bold text-slate-800 text-xs"
                              >
                                {q.label}
                              </td>
                            </tr>
                            {qRows.map(({ tab, sheet }) => {
                              const isCurrent = tab.gid === selectedGid;
                              return (
                                <tr
                                  key={tab.gid}
                                  className={
                                    isCurrent
                                      ? 'bg-cyan-50/70'
                                      : 'hover:bg-slate-50'
                                  }
                                >
                                  <td className="py-2.5 px-3 font-bold text-slate-900">
                                    <span className="inline-flex items-center gap-1.5">
                                      <span>{tab.sheetName}</span>
                                      {isCurrent && (
                                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-cyan-600 text-white">
                                          Aktif
                                        </span>
                                      )}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600">
                                    {sheet?.periodLabel || tab.monthName}
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700">
                                    {sheet
                                      ? `${sheet.summary.totalItems} (${sheet.summary.appCount}/${sheet.summary.harCount})`
                                      : 'Memuat...'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {sheet
                                      ? fmt(sheet.summary.totalAwal, 0)
                                      : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                                    {sheet
                                      ? `+${fmt(sheet.summary.totalMasuk, 0)}`
                                      : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                                    {sheet
                                      ? `-${fmt(sheet.summary.totalKeluar, 0)}`
                                      : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-cyan-800">
                                    {sheet
                                      ? fmt(sheet.summary.totalAkhir, 0)
                                      : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSelectSheet(tab.gid, true)
                                      }
                                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors"
                                    >
                                      Buka Sheet
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* TAB 3: CHARTS & DAILY LOGS */}
          {viewMode === 'charts-logs' && (
            <section className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Perbandingan Masuk vs Pemakaian (12 Sheet 2026)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Rekapitulasi antar-sheet JAN 2026 hingga DES2026
                    </p>
                  </div>
                  <GroupedBarChart
                    data={yearlyComparisonChartData}
                    series={[
                      { key: 'masuk', label: 'Masuk', color: '#16a34a' },
                      { key: 'keluar', label: 'Pemakaian', color: '#d97706' },
                    ]}
                    height={230}
                    ariaLabel="Perbandingan masuk dan pemakaian per sheet 2026"
                  />
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Arus Masuk vs Pemakaian Harian ({activeSheet.tab.sheetName})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Distribusi mutasi harian tanggal 1 s.d. 31
                    </p>
                  </div>
                  <VerticalBarChart
                    data={dailyFlowChartData}
                    primaryLabel="Masuk"
                    secondaryLabel="Pemakaian"
                    primaryColor="#16a34a"
                    secondaryColor="#d97706"
                    height={230}
                    ariaLabel="Grafik arus masuk dan pemakaian harian"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Top 10 Material Terbanyak Dipakai ({activeSheet.tab.sheetName})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Berdasarkan kolom JUMLAH PEMAKAIAN
                    </p>
                  </div>
                  <HorizontalBarChart
                    data={topUsedMaterialsData}
                    emptyText="Belum ada pemakaian material pada sheet ini."
                  />
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col justify-between">
                  <div className="mb-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Komposisi Pemakaian APP vs HAR
                    </h3>
                    <p className="text-xs text-slate-500">
                      Proporsi pemakaian sheet {activeSheet.tab.sheetName}
                    </p>
                  </div>
                  <DonutChart
                    segments={[
                      {
                        label: 'Kelompok APP',
                        value: activeSheet.summary.appKeluar,
                        color: '#0284c7',
                      },
                      {
                        label: 'Kelompok HAR',
                        value: activeSheet.summary.harKeluar,
                        color: '#d97706',
                      },
                    ]}
                    centerTitle="Total Pakai"
                    centerValue={fmt(activeSheet.summary.totalKeluar, 0)}
                  />
                </div>
              </div>

              {/* Daily Mutation Log Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Log Transaksi Harian ({activeSheet.tab.sheetName})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Menampilkan {filteredDailyMutations.length} catatan mutasi tanggal 1–31
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
                      {[
                        { id: 'all' as const, label: 'Semua' },
                        { id: 'masuk' as const, label: 'Masuk' },
                        { id: 'keluar' as const, label: 'Pemakaian' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setLogTypeFilter(t.id)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                            logTypeFilter === t.id
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={logDayFilter}
                      onChange={(e) =>
                        setLogDayFilter(
                          e.target.value === 'ALL'
                            ? 'ALL'
                            : Number(e.target.value)
                        )
                      }
                      aria-label="Filter tanggal mutasi"
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value="ALL">Semua Tanggal (1–31)</option>
                      {Array.from({ length: 31 }, (_, i) => (
                        <option key={i + 1} value={i + 1}>
                          Tanggal {i + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {filteredDailyMutations.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    Tidak ada transaksi harian pada filter yang dipilih.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[420px]">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                        <tr>
                          <th className="py-2 px-3 text-left">Tgl</th>
                          <th className="py-2 px-3 text-left">Kelompok</th>
                          <th className="py-2 px-3 text-left">Kode</th>
                          <th className="py-2 px-3 text-left">Nama Material</th>
                          <th className="py-2 px-3 text-center">Jenis</th>
                          <th className="py-2 px-3 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Saldo Setelah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDailyMutations.map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono tabular-nums font-semibold text-slate-800">
                              Tgl {m.day}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-600">
                              {m.group}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700">
                              {m.kode}
                            </td>
                            <td className="py-2 px-3 text-slate-900 font-medium">
                              {m.nama}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  m.type === 'masuk'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {m.type === 'masuk' ? 'Masuk' : 'Pemakaian'}
                              </span>
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${
                                m.type === 'masuk'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {m.type === 'masuk' ? '+' : '-'}
                              {fmt(m.qty)} {m.satuan}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {fmt(m.runningSaldoAfter)} {m.satuan}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
