import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Database,
  Filter,
  Flame,
  FolderKanban,
  Gauge,
  Layers,
  ListFilter,
  MapPin,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Tag,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  calculateGarduSimulation,
  fetchGarduSheet,
  GARDU_SHEETS,
  GarduGroupBy,
  GarduLoadIndex,
  GarduLoadRecord,
  GarduSheetDataset,
  GarduSimulationInput,
  groupGarduRecords,
} from '../services/garduLoadService';
import { DonutChart, HorizontalBarChart } from './Charts';

type MasterGarduTab = 'daftar' | 'simulasi' | 'rekap';
type TableSortMode = 'pct-desc' | 'pct-asc' | 'cap-desc' | 'no-asc';

const GROUP_MODES: Array<{
  id: GarduGroupBy;
  label: string;
  description: string;
}> = [
  {
    id: 'indexBeban',
    label: 'Index Pembebanan',
    description: 'Klasifikasi beban trafo (OVERLOAD, NORMAL, UNDERLOAD)',
  },
  {
    id: 'kapasitas',
    label: 'Kolom D · Kapasitas (kVA)',
    description: 'Pengelompokan berdasarkan kapasitas terpasang trafo pada Kolom D',
  },
  {
    id: 'rentangBeban',
    label: 'Kolom M · Rentang % Beban',
    description: 'Pengelompokan tingkat pembebanan (%) pada Kolom M',
  },
  {
    id: 'fasa',
    label: 'Fasa Trafo',
    description: 'Pengelompokan sistem 3 Fasa dan 2 Fasa',
  },
  {
    id: 'khususUmum',
    label: 'Khusus / Umum',
    description: 'Pengelompokan peruntukan gardu UMUM dan KHUSUS',
  },
  {
    id: 'pembumian',
    label: 'Pembumian Trafo',
    description: 'Kondisi nilai tahanan pembumian pada kolom (3) PEMBUMIAN TRAFO',
  },
  {
    id: 'bulan',
    label: 'Bulan Ukur',
    description: 'Rekapitulasi berdasarkan bulan tanggal pengukuran gardu',
  },
];

const CHART_PALETTE = [
  '#dc2626',
  '#0284c7',
  '#059669',
  '#d97706',
  '#4f46e5',
  '#0891b2',
  '#65a30d',
  '#64748b',
];

const QUICK_CAPACITIES = [25, 50, 100, 160, 200, 250, 400, 630];

function extractGarduCodePrefix(namaGardu: string): string {
  const clean = namaGardu.trim().toUpperCase();
  if (!clean || clean === '—') return 'LAINNYA';
  const afterDot = clean.includes('.')
    ? clean.split('.').pop() || clean
    : clean;
  const match = afterDot.match(/^([A-Z]+\d{2})/);
  if (match) return match[1];
  const letters = afterDot.match(/^([A-Z]{2,5})/);
  return letters ? letters[1] : afterDot.slice(0, 4);
}

function formatShortGarduCode(namaGardu: string): string {
  const clean = namaGardu.trim();
  if (!clean || clean === '—') return '—';
  return clean.includes('.') ? clean.split('.').pop() || clean : clean;
}

function getIndexBadgeClasses(idx: GarduLoadIndex): string {
  switch (idx) {
    case 'OVERLOAD':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    case 'NORMAL':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'UNDERLOAD':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

function getLoadBarColor(pct: number): string {
  if (pct >= 80) return 'bg-rose-500';
  if (pct >= 40) return 'bg-emerald-500';
  return 'bg-sky-500';
}

function formatNum(val: number, decimals = 2): string {
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function isZeroCurrentGardu(r: GarduLoadRecord): boolean {
  return (
    r.ir === 0 &&
    r.is === 0 &&
    r.it === 0 &&
    r.pembilangPembebanan === 0
  );
}

export function GarduLoadSection() {
  const [activeSheetId, setActiveSheetId] = useState<string>(GARDU_SHEETS[0].id);
  const [datasetsBySheet, setDatasetsBySheet] = useState<
    Record<string, GarduSheetDataset>
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Master 3-tab state (matches attached reference layout)
  const [activeTab, setActiveTab] = useState<MasterGarduTab>('daftar');

  // Rekap grouping state
  const [groupBy, setGroupBy] = useState<GarduGroupBy>('indexBeban');
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);

  // Daftar Gardu filter & sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [indexFilter, setIndexFilter] = useState<'ALL' | GarduLoadIndex>('ALL');
  const [kapasitasFilter, setKapasitasFilter] = useState<string>('ALL');
  const [prefixFilter, setPrefixFilter] = useState<string>('ALL');
  const [fasaFilter, setFasaFilter] = useState<string>('ALL');
  const [khususFilter, setKhususFilter] = useState<string>('ALL');
  const [hideZeroCurrent, setHideZeroCurrent] = useState<boolean>(false);
  const [sortMode, setSortMode] = useState<TableSortMode>('pct-desc');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [tableViewMode, setTableViewMode] = useState<'dm-focus' | 'all-columns'>(
    'dm-focus'
  );

  // Simulator state
  const [simGarduId, setSimGarduId] = useState<string>('');
  const [manualExtraLoadText, setManualExtraLoadText] = useState<string>('');
  const [simInput, setSimInput] = useState<GarduSimulationInput>({
    kapasitasKva: 100,
    fasa: 3,
    vfn: 230,
    ir: 120,
    is: 110,
    it: 130,
    extraLoadKva: 0,
    extraLoadTarget: 'balanced',
  });

  const loadAllSheets = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const results = await Promise.all(
        GARDU_SHEETS.map((sheet) => fetchGarduSheet(sheet))
      );
      const nextMap: Record<string, GarduSheetDataset> = {};
      for (const ds of results) {
        nextMap[ds.sheet.id] = ds;
      }
      setDatasetsBySheet(nextMap);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data monitoring beban gardu dari Google Sheets.'
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadAllSheets();
    const syncActive = () => {
      if (document.visibilityState === 'visible') {
        loadAllSheets(true);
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
  }, [loadAllSheets]);

  const activeDataset = datasetsBySheet[activeSheetId] || null;
  const headers = useMemo(() => activeDataset?.headers || [], [activeDataset]);
  const records = useMemo(() => activeDataset?.records || [], [activeDataset]);

  // Preload first overloaded (or highest load) transformer when dataset arrives
  useEffect(() => {
    if (records.length === 0) return;
    if (simGarduId && records.some((r) => r.id === simGarduId)) return;
    const sorted = [...records].sort(
      (a, b) => b.persenPembebanan - a.persenPembebanan
    );
    const defaultGardu = sorted[0];
    if (defaultGardu) {
      setSimGarduId(defaultGardu.id);
      setManualExtraLoadText('');
      setSimInput({
        kapasitasKva: defaultGardu.kapasitasKva || 100,
        fasa: defaultGardu.fasa || 3,
        vfn: defaultGardu.vfn || 230,
        ir: defaultGardu.ir,
        is: defaultGardu.is,
        it: defaultGardu.it,
        extraLoadKva: 0,
        extraLoadTarget: 'balanced',
      });
    }
  }, [records, simGarduId]);

  const selectedBaselineGardu = useMemo(
    () => records.find((r) => r.id === simGarduId) || null,
    [records, simGarduId]
  );

  const handleLoadGarduIntoCalculator = (
    gardu: GarduLoadRecord,
    switchToSimTab = false
  ) => {
    setSimGarduId(gardu.id);
    setManualExtraLoadText('');
    setSimInput({
      kapasitasKva: gardu.kapasitasKva || 100,
      fasa: gardu.fasa || 3,
      vfn: gardu.vfn || 230,
      ir: gardu.ir,
      is: gardu.is,
      it: gardu.it,
      extraLoadKva: 0,
      extraLoadTarget: 'balanced',
    });
    if (switchToSimTab) {
      setActiveTab('simulasi');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const simResult = useMemo(
    () => calculateGarduSimulation(simInput),
    [simInput]
  );

  const summary = useMemo(() => {
    let totalKapasitas = 0;
    let totalPembilang = 0;
    let sumPct = 0;
    let overloadCount = 0;
    let normalCount = 0;
    let underloadCount = 0;
    let zeroCurrentCount = 0;
    let maxGardu: GarduLoadRecord | null = null;

    for (const r of records) {
      totalKapasitas += r.kapasitasKva;
      totalPembilang += r.pembilangPembebanan;
      sumPct += r.persenPembebanan;
      if (isZeroCurrentGardu(r)) zeroCurrentCount += 1;
      if (r.indexPembebanan === 'OVERLOAD') overloadCount += 1;
      else if (r.indexPembebanan === 'NORMAL') normalCount += 1;
      else if (r.indexPembebanan === 'UNDERLOAD') underloadCount += 1;
      if (!maxGardu || r.persenPembebanan > maxGardu.persenPembebanan) {
        maxGardu = r;
      }
    }

    const avgPct = records.length > 0 ? sumPct / records.length : 0;

    return {
      totalGardu: records.length,
      totalKapasitas,
      totalPembilang,
      avgPct,
      overloadCount,
      normalCount,
      underloadCount,
      zeroCurrentCount,
      maxGardu,
    };
  }, [records]);

  const groups = useMemo(
    () => groupGarduRecords(records, groupBy),
    [records, groupBy]
  );

  const selectedGroup = useMemo(
    () =>
      selectedGroupKey
        ? groups.find((g) => g.key === selectedGroupKey) || null
        : null,
    [groups, selectedGroupKey]
  );

  const kapasitasOptions = useMemo(() => {
    const counts = new Map<number, number>();
    for (const r of records) {
      counts.set(r.kapasitasKva, (counts.get(r.kapasitasKva) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([cap, count]) => ({ cap, count }))
      .sort((a, b) => a.cap - b.cap);
  }, [records]);

  const prefixOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      const p = extractGarduCodePrefix(r.namaGardu);
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([prefix, count]) => ({ prefix, count }))
      .sort((a, b) => b.count - a.count || a.prefix.localeCompare(b.prefix));
  }, [records]);

  const fasaOptions = useMemo(() => {
    return Array.from(new Set(records.map((r) => r.fasa))).sort((a, b) => b - a);
  }, [records]);

  const khususOptions = useMemo(() => {
    return Array.from(new Set(records.map((r) => r.khususUmum))).sort((a, b) =>
      a.localeCompare(b, 'id-ID')
    );
  }, [records]);

  // Base filtered set (before status pill filter) so ALL/OVERLOAD/NORMAL/UNDERLOAD counts match active filters
  const recordsMatchingNonStatusFilters = useMemo(() => {
    const base = selectedGroup ? selectedGroup.records : records;
    const q = searchQuery.trim().toLowerCase();

    return base.filter((r) => {
      if (hideZeroCurrent && isZeroCurrentGardu(r)) {
        return false;
      }
      if (
        kapasitasFilter !== 'ALL' &&
        String(r.kapasitasKva) !== kapasitasFilter
      ) {
        return false;
      }
      if (
        prefixFilter !== 'ALL' &&
        extractGarduCodePrefix(r.namaGardu) !== prefixFilter
      ) {
        return false;
      }
      if (fasaFilter !== 'ALL' && String(r.fasa) !== fasaFilter) {
        return false;
      }
      if (khususFilter !== 'ALL' && r.khususUmum !== khususFilter) {
        return false;
      }
      if (!q) return true;
      return r.cells.some((c) => c.toLowerCase().includes(q));
    });
  }, [
    selectedGroup,
    records,
    hideZeroCurrent,
    kapasitasFilter,
    prefixFilter,
    fasaFilter,
    khususFilter,
    searchQuery,
  ]);

  const statusCounts = useMemo(() => {
    let OVERLOAD = 0;
    let NORMAL = 0;
    let UNDERLOAD = 0;
    for (const r of recordsMatchingNonStatusFilters) {
      if (r.indexPembebanan === 'OVERLOAD') OVERLOAD += 1;
      else if (r.indexPembebanan === 'NORMAL') NORMAL += 1;
      else if (r.indexPembebanan === 'UNDERLOAD') UNDERLOAD += 1;
    }
    return {
      ALL: recordsMatchingNonStatusFilters.length,
      OVERLOAD,
      NORMAL,
      UNDERLOAD,
    };
  }, [recordsMatchingNonStatusFilters]);

  const filteredRecords = useMemo(() => {
    const filtered = recordsMatchingNonStatusFilters.filter((r) => {
      if (indexFilter !== 'ALL' && r.indexPembebanan !== indexFilter) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'pct-desc') {
        return b.persenPembebanan - a.persenPembebanan;
      }
      if (sortMode === 'pct-asc') {
        return a.persenPembebanan - b.persenPembebanan;
      }
      if (sortMode === 'cap-desc') {
        return (
          b.kapasitasKva - a.kapasitasKva ||
          b.persenPembebanan - a.persenPembebanan
        );
      }
      return Number(a.no) - Number(b.no);
    });
  }, [recordsMatchingNonStatusFilters, indexFilter, sortMode]);

  const donutSegments = useMemo(() => {
    return groups.slice(0, 8).map((g, idx) => {
      let color = CHART_PALETTE[idx % CHART_PALETTE.length];
      if (g.label === 'OVERLOAD') color = '#dc2626';
      else if (g.label === 'NORMAL') color = '#059669';
      else if (g.label === 'UNDERLOAD') color = '#0284c7';
      return {
        label: g.label,
        value: g.count,
        color,
      };
    });
  }, [groups]);

  const topLoadBars = useMemo(() => {
    return [...records]
      .sort((a, b) => b.persenPembebanan - a.persenPembebanan)
      .slice(0, 12)
      .map((r) => ({
        label: formatShortGarduCode(r.namaGardu),
        subLabel: `Kolom D: ${r.kapasitasKva} kVA · ${r.indexPembebanan}`,
        value: Number(r.persenPembebanan.toFixed(2)),
        unit: '%',
        color:
          r.persenPembebanan >= 80
            ? '#dc2626'
            : r.persenPembebanan >= 40
            ? '#059669'
            : '#0284c7',
      }));
  }, [records]);

  const activeGroupMeta =
    GROUP_MODES.find((m) => m.id === groupBy) || GROUP_MODES[0];

  const hasActiveFilters =
    Boolean(selectedGroupKey) ||
    Boolean(searchQuery.trim()) ||
    indexFilter !== 'ALL' ||
    kapasitasFilter !== 'ALL' ||
    prefixFilter !== 'ALL' ||
    fasaFilter !== 'ALL' ||
    khususFilter !== 'ALL' ||
    hideZeroCurrent;

  const resetAllFilters = () => {
    setSelectedGroupKey(null);
    setSearchQuery('');
    setIndexFilter('ALL');
    setKapasitasFilter('ALL');
    setPrefixFilter('ALL');
    setFasaFilter('ALL');
    setKhususFilter('ALL');
    setHideZeroCurrent(false);
  };

  const garduSelectorOptions = useMemo(() => {
    return [...records].sort(
      (a, b) => b.persenPembebanan - a.persenPembebanan
    );
  }, [records]);

  const deltaPct = selectedBaselineGardu
    ? simResult.persenPembebanan - selectedBaselineGardu.persenPembebanan
    : null;

  return (
    <div className="space-y-4">
      {/* 1. TOP MASTER GARDU HEADER BAR (Matches Screenshot) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200/80 dark:border-cyan-800 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 font-display uppercase">
                  MASTER GARDU
                </h1>
                {activeDataset && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    · {records.length} gardu · {headers.length} kolom · Sync{' '}
                    {activeDataset.fetchedAt.toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inventaris gardu distribusi, kalkulator simulasi tambahan beban
                trafo (Kolom D &amp; M) &amp; rekap statistik jaringan
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'daftar' && e.target.value.trim()) {
                    setActiveTab('daftar');
                  }
                }}
                placeholder="Cari Gardu, Kapasitas, Tanggal..."
                aria-label="Cari gardu, kapasitas, atau lokasi"
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => loadAllSheets()}
                title="Muat ulang data live dari Google Sheets"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-xl disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                <span>{loading ? 'Sync...' : 'Muat Ulang'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sheet Selector Row (when multiple sheets exist or showing active source sheet) */}
        {GARDU_SHEETS.length > 1 && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Sheet:
            </span>
            {GARDU_SHEETS.map((sheet) => {
              const isActive = sheet.id === activeSheetId;
              const ds = datasetsBySheet[sheet.id];
              return (
                <button
                  key={sheet.id}
                  type="button"
                  onClick={() => {
                    setActiveSheetId(sheet.id);
                    setSelectedGroupKey(null);
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-cyan-600 text-white border-cyan-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/50'
                  }`}
                >
                  {sheet.label}
                  {ds ? ` (${ds.records.length})` : ''}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. PRIMARY 3-TAB NAVIGATION BAR (Daftar Gardu | Simulasi Beban | Rekap Gardu) */}
      <nav
        aria-label="Navigasi Master Gardu"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 shadow-2xs grid grid-cols-1 md:grid-cols-3 gap-1.5"
      >
        <button
          type="button"
          onClick={() => setActiveTab('daftar')}
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'daftar'
              ? 'bg-cyan-700 text-white shadow-2xs'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <ListFilter className="w-4 h-4 shrink-0" />
            <span>Daftar Gardu</span>
          </span>
          <span
            className={`font-mono text-xs tabular-nums font-bold ${
              activeTab === 'daftar'
                ? 'text-cyan-100'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {records.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('simulasi')}
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'simulasi'
              ? 'bg-cyan-700 text-white shadow-2xs'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Calculator className="w-4 h-4 shrink-0" />
            <span>Simulasi Beban</span>
          </span>
          <span
            className={`font-mono text-xs tabular-nums font-bold truncate max-w-[130px] ${
              activeTab === 'simulasi'
                ? 'text-cyan-100'
                : 'text-cyan-700 dark:text-cyan-400'
            }`}
          >
            {selectedBaselineGardu
              ? formatShortGarduCode(selectedBaselineGardu.namaGardu)
              : '—'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rekap')}
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
            activeTab === 'rekap'
              ? 'bg-cyan-700 text-white shadow-2xs'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Rekap Gardu</span>
          </span>
          <span
            className={`font-mono text-xs tabular-nums font-bold ${
              activeTab === 'rekap'
                ? 'text-rose-100'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {summary.overloadCount} OL
          </span>
        </button>
      </nav>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !activeDataset ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
          <div className="h-5 w-64 bg-slate-100 dark:bg-slate-800 rounded" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-20 bg-slate-100 dark:bg-slate-800 rounded-xl"
              />
            ))}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            Membaca data beban gardu dari Google Sheets...
          </div>
        </div>
      ) : (
        <>
          {/* ================= TAB 1: DAFTAR GARDU ================= */}
          {activeTab === 'daftar' && (
            <div className="space-y-4">
              {/* Filter Arus & Status Beban Strip (Matches Screenshot) */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                    <Filter className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-1.5">
                      <span className="uppercase tracking-wide font-mono text-[11px]">
                        FILTER ARUS &amp; STATUS BEBAN
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          hideZeroCurrent
                            ? 'text-cyan-700 dark:text-cyan-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }
                      >
                        {hideZeroCurrent
                          ? 'Aktif (Menyembunyikan Arus Bernilai 0)'
                          : 'Nonaktif (Menampilkan Semua Termasuk Nilai 0)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {hideZeroCurrent
                        ? `Menyaring ${summary.zeroCurrentCount} unit dengan arus R/S/T = 0 agar fokus pada trafo berbeban.`
                        : `Menampilkan seluruh ${summary.totalGardu} data gardu master termasuk ${summary.zeroCurrentCount} unit bernilai arus 0.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSortMode('pct-desc')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                      sortMode === 'pct-desc'
                        ? 'bg-rose-50/70 dark:bg-rose-950/40 text-slate-900 dark:text-slate-100 border-rose-200 dark:border-rose-800'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 text-rose-500" />
                    <span>Beban (%) Tertinggi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHideZeroCurrent((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                      hideZeroCurrent
                        ? 'bg-cyan-600 text-white border-cyan-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {hideZeroCurrent
                        ? 'Tampilkan Nilai 0'
                        : 'Aktifkan Saringan Nilai 0'}
                    </span>
                  </button>
                </div>
              </section>

              {/* Main Gardu Inventory Card */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
                {/* Title + Status Filter Segmented Row */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100 uppercase">
                      DAFTAR SELURUH GARDU DISTRIBUSI ({records.length} GARDU)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Klik tombol <strong>Simulasi</strong> atau baris gardu
                      untuk menguji beban pada tab{' '}
                      <strong>Simulasi Beban</strong>
                      {selectedGroup
                        ? ` · Kelompok aktif: ${selectedGroup.label}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Segmented Status Buttons: ALL / OVERLOAD / NORMAL / UNDERLOAD */}
                    <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl">
                      {(
                        [
                          { id: 'ALL', label: 'ALL', count: statusCounts.ALL },
                          {
                            id: 'OVERLOAD',
                            label: 'OVERLOAD',
                            count: statusCounts.OVERLOAD,
                          },
                          {
                            id: 'NORMAL',
                            label: 'NORMAL',
                            count: statusCounts.NORMAL,
                          },
                          {
                            id: 'UNDERLOAD',
                            label: 'UNDERLOAD',
                            count: statusCounts.UNDERLOAD,
                          },
                        ] as const
                      ).map((tab) => {
                        const active = indexFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setIndexFilter(tab.id)}
                            className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-slate-900 dark:bg-cyan-600 text-white shadow-2xs'
                                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tab.label} ({tab.count})
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                        showAdvancedFilters
                          ? 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Filter &amp; Urutan</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          showAdvancedFilters ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Structured 3-Filter Box + Quick Code Buttons (Matches Screenshot Filter Panel) */}
                <div className="rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Filter Kapasitas · Kolom D (kVA)
                      </label>
                      <div className="relative">
                        <Layers className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          aria-label="Filter kapasitas trafo Kolom D"
                          value={kapasitasFilter}
                          onChange={(e) => setKapasitasFilter(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                        >
                          <option value="ALL">
                            Semua Kapasitas ({records.length} Gardu)
                          </option>
                          {kapasitasOptions.map(({ cap, count }) => (
                            <option key={cap} value={String(cap)}>
                              {cap} kVA ({count} Gardu)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Filter Kode Nama Gardu (Awalan)
                      </label>
                      <div className="relative">
                        <Tag className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          aria-label="Filter kode nama gardu awalan"
                          value={prefixFilter}
                          onChange={(e) => setPrefixFilter(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                        >
                          <option value="ALL">
                            Semua Kode Gardu ({records.length} Gardu)
                          </option>
                          {prefixOptions.map(({ prefix, count }) => (
                            <option key={prefix} value={prefix}>
                              {prefix} ({count} Gardu)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Cari Spesifik Nama / Lokasi Gardu
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Ketik mis. GT0301, 160, 9/3/2026..."
                          className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick-select Prefix Bar */}
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                        Pilih Cepat Kode Gardu:
                      </span>
                      <button
                        type="button"
                        onClick={() => setPrefixFilter('ALL')}
                        className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                          prefixFilter === 'ALL'
                            ? 'bg-slate-900 dark:bg-cyan-600 text-white border-slate-900 dark:border-cyan-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                        }`}
                      >
                        Semua
                      </button>
                      {prefixOptions.map(({ prefix, count }) => {
                        const active = prefixFilter === prefix;
                        return (
                          <button
                            key={prefix}
                            type="button"
                            onClick={() =>
                              setPrefixFilter((prev) =>
                                prev === prefix ? 'ALL' : prefix
                              )
                            }
                            className={`px-3 py-1 text-xs font-mono font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-slate-900 dark:bg-cyan-600 text-white border-slate-900 dark:border-cyan-600'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                            }`}
                          >
                            {prefix}{' '}
                            <span
                              className={
                                active
                                  ? 'text-slate-300 dark:text-cyan-100 font-normal'
                                  : 'text-slate-400 font-normal'
                              }
                            >
                              ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                      <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                        Menampilkan {filteredRecords.length} / {records.length}{' '}
                        gardu
                      </span>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Collapsible Filter & Urutan Drawer */}
                {showAdvancedFilters && (
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                        Urutkan Daftar
                      </label>
                      <select
                        aria-label="Urutkan daftar gardu"
                        value={sortMode}
                        onChange={(e) =>
                          setSortMode(e.target.value as TableSortMode)
                        }
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
                      >
                        <option value="pct-desc">
                          Kolom M: % Beban Tertinggi
                        </option>
                        <option value="pct-asc">
                          Kolom M: % Beban Terendah
                        </option>
                        <option value="cap-desc">
                          Kolom D: Kapasitas Terbesar
                        </option>
                        <option value="no-asc">Urutan Nomor Sheet</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                        Sistem Fasa
                      </label>
                      <select
                        aria-label="Filter sistem fasa"
                        value={fasaFilter}
                        onChange={(e) => setFasaFilter(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
                      >
                        <option value="ALL">Semua Fasa</option>
                        {fasaOptions.map((f) => (
                          <option key={f} value={String(f)}>
                            {f} Fasa
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                        Kategori Khusus / Umum
                      </label>
                      <select
                        aria-label="Filter khusus atau umum"
                        value={khususFilter}
                        onChange={(e) => setKhususFilter(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
                      >
                        <option value="ALL">Semua Kategori</option>
                        {khususOptions.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                        Tampilan Kolom Tabel
                      </label>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setTableViewMode('dm-focus')}
                          className={`flex-1 px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            tableViewMode === 'dm-focus'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Kolom D &amp; M
                        </button>
                        <button
                          type="button"
                          onClick={() => setTableViewMode('all-columns')}
                          className={`flex-1 px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            tableViewMode === 'all-columns'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Semua ({headers.length})
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Main Data Table */}
                <div className="overflow-x-auto max-h-[620px] border border-slate-200 dark:border-slate-800 rounded-xl">
                  {tableViewMode === 'dm-focus' ? (
                    <table className="min-w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/95 sticky top-0 z-20 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            No
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            Tanggal
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            Nama Gardu (Kol C)
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap bg-cyan-50/70 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300">
                            Kapasitas (Kol D)
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 min-w-[165px]">
                            % Pembebanan (Kol M)
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                            Beban (kVA)
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            Index Trafo
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            Arus R/S/T/N (A)
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                            %Unbalance
                          </th>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            Kategori / Lokasi
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredRecords.length === 0 ? (
                          <tr>
                            <td
                              colSpan={11}
                              className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                            >
                              Tidak ada gardu yang cocok dengan filter atau
                              pencarian saat ini.
                            </td>
                          </tr>
                        ) : (
                          filteredRecords.map((r) => {
                            const isSimulated = simGarduId === r.id;
                            return (
                              <tr
                                key={r.id}
                                onClick={() =>
                                  handleLoadGarduIntoCalculator(r, true)
                                }
                                className={`cursor-pointer transition-colors ${
                                  isSimulated
                                    ? 'bg-cyan-50/70 dark:bg-cyan-950/30'
                                    : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/60'
                                }`}
                              >
                                <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {r.no}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {r.tanggal}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                  {r.namaGardu}
                                  <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                    {r.fasa} Fasa · Vfn {r.vfn}V / Vff {r.vff}V
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-cyan-800 dark:text-cyan-300 bg-cyan-50/30 dark:bg-cyan-950/20 whitespace-nowrap">
                                  {r.kapasitasKva} kVA
                                </td>
                                <td className="py-2.5 px-3 bg-amber-50/20 dark:bg-amber-950/10 whitespace-nowrap">
                                  <div className="flex items-center justify-between gap-2 font-mono tabular-nums font-bold">
                                    <span
                                      className={
                                        r.persenPembebanan >= 80
                                          ? 'text-rose-700 dark:text-rose-400'
                                          : r.persenPembebanan >= 40
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-sky-700 dark:text-sky-400'
                                      }
                                    >
                                      {r.persenPembebananText}
                                    </span>
                                  </div>
                                  <div className="mt-1 h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${getLoadBarColor(
                                        r.persenPembebanan
                                      )}`}
                                      style={{
                                        width: `${Math.min(
                                          100,
                                          Math.max(3, r.persenPembebanan)
                                        )}%`,
                                      }}
                                    />
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {formatNum(r.pembilangPembebanan)}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded ${getIndexBadgeClasses(
                                      r.indexPembebanan
                                    )}`}
                                  >
                                    {r.indexPembebanan}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {r.ir} / {r.is} / {r.it} / N:{r.inCurrent}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  <span
                                    className={
                                      r.persenUnbalance > 20
                                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                                        : 'text-slate-600 dark:text-slate-300'
                                    }
                                  >
                                    {formatNum(r.persenUnbalance)}%
                                  </span>
                                </td>
                                <td
                                  className="py-2.5 px-3 whitespace-nowrap text-[11px]"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                                    {r.khususUmum} · {r.pembumian}
                                  </div>
                                  {r.longlat && (
                                    <a
                                      href={`https://www.google.com/maps?q=${encodeURIComponent(
                                        r.longlat
                                      )}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 hover:underline font-mono text-[10px]"
                                    >
                                      <MapPin className="w-3 h-3" />
                                      <span>{r.longlat}</span>
                                    </a>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLoadGarduIntoCalculator(r, true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 border border-cyan-200 dark:border-cyan-800 rounded-lg transition-colors"
                                  >
                                    <Calculator className="w-3 h-3" />
                                    <span>Simulasi</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="min-w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/95 sticky top-0 z-20 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            Simulasi
                          </th>
                          {headers.map((header, idx) => (
                            <th
                              key={`${idx}-${header}`}
                              className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                                idx === 3
                                  ? 'bg-cyan-50/80 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300'
                                  : idx === 12
                                  ? 'bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300'
                                  : ''
                              }`}
                            >
                              {String.fromCharCode(65 + idx)} · {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredRecords.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() =>
                              handleLoadGarduIntoCalculator(r, true)
                            }
                            className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                          >
                            <td className="py-2 px-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleLoadGarduIntoCalculator(r, true);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 rounded"
                              >
                                <Calculator className="w-3 h-3" />
                                <span>Simulasi</span>
                              </button>
                            </td>
                            {headers.map((_, idx) => (
                              <td
                                key={`${r.id}-all-${idx}`}
                                className={`py-2 px-3 whitespace-nowrap font-mono tabular-nums ${
                                  idx === 3
                                    ? 'font-bold text-cyan-800 dark:text-cyan-300 bg-cyan-50/30 dark:bg-cyan-950/20'
                                    : idx === 12
                                    ? 'font-bold text-amber-900 dark:text-amber-300 bg-amber-50/30 dark:bg-amber-950/15'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {r.cells[idx] || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ================= TAB 2: SIMULASI BEBAN ================= */}
          {activeTab === 'simulasi' && (
            <section
              id="section-kalkulator-gardu"
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                    <Calculator className="w-4 h-4 shrink-0" />
                    <span>Kalkulator Simulasi Beban Gardu</span>
                  </div>
                  <h2 className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    Simulasi Penambahan Beban &amp; Evaluasi Kapasitas Trafo
                    (Kolom D &amp; M)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pilih gardu dari spreadsheet, atur parameter arus atau
                    kapasitas Kolom D, lalu simulasikan tambahan beban Pasang
                    Baru / Tambah Daya.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('daftar')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Daftar Gardu</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const avg = Number(
                        ((simInput.ir + simInput.is + simInput.it) / 3).toFixed(
                          1
                        )
                      );
                      setSimInput((prev) => ({
                        ...prev,
                        ir: avg,
                        is: avg,
                        it: avg,
                      }));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 border border-cyan-200 dark:border-cyan-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Seimbangkan Fasa R-S-T</span>
                  </button>

                  {selectedBaselineGardu && (
                    <button
                      type="button"
                      onClick={() =>
                        handleLoadGarduIntoCalculator(selectedBaselineGardu)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset ke Data Gardu</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Gardu Selector & Parameter Baseline (Kolom C, D, M & Arus Fasa) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="lg:col-span-5 space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Pilih Gardu Referensi (Kolom C, Kolom D &amp; Kolom M)
                  </label>
                  <select
                    aria-label="Pilih gardu referensi untuk disimulasikan"
                    value={simGarduId}
                    onChange={(e) => {
                      const found = records.find(
                        (r) => r.id === e.target.value
                      );
                      if (found) handleLoadGarduIntoCalculator(found);
                    }}
                    className="w-full px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100"
                  >
                    {garduSelectorOptions.map((g) => (
                      <option key={g.id} value={g.id}>
                        [{g.indexPembebanan}] {g.namaGardu} — Kol D:{' '}
                        {g.kapasitasKva} kVA · Kol M:{' '}
                        {formatNum(g.persenPembebanan)}%
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-4 gap-2 pt-1">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                        IR (A)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={simInput.ir}
                        onChange={(e) =>
                          setSimInput((prev) => ({
                            ...prev,
                            ir: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full px-2 py-1 text-xs font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                        IS (A)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={simInput.is}
                        onChange={(e) =>
                          setSimInput((prev) => ({
                            ...prev,
                            is: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full px-2 py-1 text-xs font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                        IT (A)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={simInput.it}
                        onChange={(e) =>
                          setSimInput((prev) => ({
                            ...prev,
                            it: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full px-2 py-1 text-xs font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                        VFN (V)
                      </label>
                      <input
                        type="number"
                        min={150}
                        max={260}
                        step={1}
                        value={simInput.vfn}
                        onChange={(e) =>
                          setSimInput((prev) => ({
                            ...prev,
                            vfn: Math.max(100, Number(e.target.value) || 230),
                          }))
                        }
                        className="w-full px-2 py-1 text-xs font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Kapasitas Trafo Simulasi · Kolom D (kVA)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={5000}
                      step={5}
                      aria-label="Input manual kapasitas trafo kVA"
                      value={simInput.kapasitasKva}
                      onChange={(e) =>
                        setSimInput((prev) => ({
                          ...prev,
                          kapasitasKva: Math.max(
                            1,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-20 px-2 py-1 text-xs font-mono font-bold text-right bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CAPACITIES.map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        onClick={() =>
                          setSimInput((prev) => ({
                            ...prev,
                            kapasitasKva: cap,
                          }))
                        }
                        className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors ${
                          simInput.kapasitasKva === cap
                            ? 'bg-cyan-600 text-white border-cyan-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                        }`}
                      >
                        {cap} kVA
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                      Target Fasa:
                    </span>
                    {[
                      { id: 'balanced' as const, label: 'Seimbang R-S-T' },
                      { id: 'lowest' as const, label: 'Fasa Terendah' },
                      { id: 'R' as const, label: 'R' },
                      { id: 'S' as const, label: 'S' },
                      { id: 'T' as const, label: 'T' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setSimInput((prev) => ({
                            ...prev,
                            extraLoadTarget: opt.id,
                          }))
                        }
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded border transition-colors ${
                          simInput.extraLoadTarget === opt.id
                            ? 'bg-slate-900 dark:bg-cyan-600 text-white border-slate-900 dark:border-cyan-600'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Aktual Kolom D &amp; M
                    </div>
                    <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedBaselineGardu
                        ? `${selectedBaselineGardu.kapasitasKva} kVA`
                        : `${simResult.kapasitasKva} kVA`}
                    </div>
                    <div className="text-[11px] font-mono text-cyan-700 dark:text-cyan-400 font-semibold">
                      {selectedBaselineGardu
                        ? `${formatNum(selectedBaselineGardu.persenPembebanan)}%`
                        : '—'}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      % Unbalance Fasa
                    </div>
                    <div
                      className={`mt-1 text-sm font-bold font-mono tabular-nums ${
                        simResult.persenUnbalance > 20
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatNum(simResult.persenUnbalance)}%
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      AVG {formatNum(simResult.avgIrst, 1)} A
                    </div>
                  </div>
                </div>
              </div>

              {/* PARAMETER TAMBAHAN BEBAN (PASANG BARU / TAMBAH DAYA) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-5 sm:p-6 space-y-5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-mono font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                    PARAMETER TAMBAHAN BEBAN (PASANG BARU / TAMBAH DAYA)
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    Ambang Batas Maksimal Rekomendasi:{' '}
                    <strong className="text-amber-600 dark:text-amber-400 font-bold">
                      80.0%
                    </strong>
                  </div>
                </div>

                {/* Slider + Empty Manual Input + Quick Buttons */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-8 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Geser Tambahan Beban (kVA / kW):
                      </span>
                      <span className="font-mono font-bold text-sm text-cyan-700 dark:text-cyan-400">
                        +{simInput.extraLoadKva} kVA
                      </span>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={0.5}
                      aria-label="Geser tambahan beban kVA atau kW"
                      value={Math.min(50, simInput.extraLoadKva)}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        setManualExtraLoadText(
                          nextVal === 0 ? '' : String(nextVal)
                        );
                        setSimInput((prev) => ({
                          ...prev,
                          extraLoadKva: nextVal,
                        }));
                      }}
                      className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-600"
                    />

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>+0 kVA</span>
                      <span>+13 kVA</span>
                      <span>+25 kVA</span>
                      <span>+50 kVA</span>
                    </div>
                  </div>

                  <div className="lg:col-span-4 space-y-1.5">
                    <label className="block text-xs text-slate-600 dark:text-slate-400">
                      Input Manual (kVA):
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="Isi kVA..."
                        aria-label="Input manual tambahan beban kVA"
                        value={manualExtraLoadText}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw !== '' && !/^\d*([.,]\d*)?$/.test(raw)) {
                            return;
                          }
                          setManualExtraLoadText(raw);
                          if (raw.trim() === '') {
                            setSimInput((prev) => ({
                              ...prev,
                              extraLoadKva: 0,
                            }));
                            return;
                          }
                          const parsed = parseFloat(raw.replace(',', '.'));
                          setSimInput((prev) => ({
                            ...prev,
                            extraLoadKva: Number.isNaN(parsed)
                              ? 0
                              : Math.max(0, Math.min(5000, parsed)),
                          }));
                        }}
                        className="flex-1 min-w-[100px] px-4 py-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 border-2 border-cyan-500 rounded-full text-slate-900 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                      />

                      {[5, 10, 20].map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() => {
                            const nextVal = Number(
                              (simInput.extraLoadKva + inc).toFixed(2)
                            );
                            setManualExtraLoadText(String(nextVal));
                            setSimInput((prev) => ({
                              ...prev,
                              extraLoadKva: nextVal,
                            }));
                          }}
                          className="px-3 py-2 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-cyan-50 dark:hover:bg-cyan-950/60 hover:text-cyan-700 dark:hover:text-cyan-300 border border-slate-200 dark:border-slate-700 rounded-full transition-colors whitespace-nowrap"
                        >
                          +{inc}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Total Beban Hasil Simulasi Bar */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                      Total Beban Hasil Simulasi:
                    </span>
                    <div className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {simResult.pembilangPembebananKva.toFixed(2)} kVA /{' '}
                      {simResult.kapasitasKva} kVA (
                      <span
                        className={
                          simResult.persenPembebanan > 80
                            ? 'text-rose-600 dark:text-rose-400'
                            : simResult.persenPembebanan >= 60
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {simResult.persenPembebanan.toFixed(2)}%
                      </span>
                      )
                      {deltaPct !== null && Math.abs(deltaPct) > 0.005 && (
                        <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({deltaPct >= 0 ? '+' : ''}
                          {deltaPct.toFixed(2)}% vs aktual)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Full-width 0-100% Capsule Bar with 80% Red Threshold Marker */}
                  <div className="relative h-6 w-full bg-slate-200/80 dark:bg-slate-800 border border-slate-300/80 dark:border-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 flex items-center justify-end pr-2.5 text-[11px] font-mono font-bold text-white ${
                        simResult.persenPembebanan > 80
                          ? 'bg-rose-600'
                          : simResult.persenPembebanan >= 60
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(8, simResult.persenPembebanan)
                        )}%`,
                      }}
                    >
                      {simResult.persenPembebanan.toFixed(1)}%
                    </div>

                    {/* Vertical Red Boundary Line at 80% */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-red-600 dark:bg-red-400 z-10"
                      style={{ left: '80%' }}
                      title="Batas 80% (Kritis)"
                    />
                  </div>

                  {/* Threshold Legend Labels Underneath */}
                  <div className="relative flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-500 dark:text-slate-400">
                      0%
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Normal (&lt;60%)
                    </span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      Siaga (60%-80%)
                    </span>
                    <span className="font-bold text-red-600 dark:text-red-400">
                      Batas 80% (Kritis)
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      100%
                    </span>
                  </div>
                </div>

                {/* STATUS EVALUASI BEBAN TRAFO Banner */}
                {simResult.persenPembebanan <= 60 ? (
                  <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-800 dark:text-emerald-300 font-semibold">
                          STATUS EVALUASI BEBAN TRAFO:
                        </div>
                        <div className="text-base sm:text-lg font-extrabold tracking-tight text-emerald-950 dark:text-emerald-100">
                          SILAHKAN DI LANJUT
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-emerald-800 dark:text-emerald-200 md:text-right max-w-md leading-relaxed">
                      Beban total berada di{' '}
                      <strong>{simResult.persenPembebanan.toFixed(1)}%</strong>{' '}
                      (&le;80%). Gardu beroperasi dalam batas aman dan andal.
                    </div>
                  </div>
                ) : simResult.persenPembebanan <= 80 ? (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <AlertTriangle className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 font-semibold">
                          STATUS EVALUASI BEBAN TRAFO:
                        </div>
                        <div className="text-base sm:text-lg font-extrabold tracking-tight text-amber-950 dark:text-amber-100">
                          SIAGA — SILAHKAN DI LANJUT DENGAN PENGAWASAN
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-amber-900 dark:text-amber-200 md:text-right max-w-md leading-relaxed">
                      Beban total berada di{' '}
                      <strong>{simResult.persenPembebanan.toFixed(1)}%</strong>{' '}
                      (60%&ndash;80%). Masih di bawah ambang 80%, pantau beban
                      puncak dan keseimbangan fasa (sisa ruang aman{' '}
                      {formatNum(simResult.sisaKapasitasKva, 1)} kVA).
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/40 px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <AlertTriangle className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-wider text-rose-800 dark:text-rose-300 font-semibold">
                          STATUS EVALUASI BEBAN TRAFO:
                        </div>
                        <div className="text-base sm:text-lg font-extrabold tracking-tight text-rose-950 dark:text-rose-100">
                          TIDAK DIREKOMENDASIKAN — OVERLOAD (&gt;80%)
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-rose-900 dark:text-rose-200 md:text-right max-w-md leading-relaxed">
                      Beban total mencapai{' '}
                      <strong>{simResult.persenPembebanan.toFixed(1)}%</strong>{' '}
                      (&gt;80%).{' '}
                      {simResult.rekomendasiKapasitasBerikutnya
                        ? `Uprating Kolom D ke ${simResult.rekomendasiKapasitasBerikutnya} kVA (${formatNum(
                            simResult.persenJikaUprating || 0,
                            1
                          )}%) atau pecah beban minimal ${formatNum(
                            Math.abs(simResult.sisaKapasitasKva),
                            1
                          )} kVA.`
                        : 'Lakukan pecah beban atau penambahan trafo sisipan.'}
                    </div>
                  </div>
                )}

                {/* Comparison Matrix Across Standard Trafo Capacities (Kolom D vs Kolom M) */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Simulasi Perbandingan Kapasitas Trafo Kolom D (kVA) vs Kolom
                    M (% Pembebanan)
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                    {simResult.capacityOptionsComparison.map((opt) => {
                      const isCurrentSim =
                        opt.kapasitasKva === simResult.kapasitasKva;
                      return (
                        <button
                          key={opt.kapasitasKva}
                          type="button"
                          onClick={() =>
                            setSimInput((prev) => ({
                              ...prev,
                              kapasitasKva: opt.kapasitasKva,
                            }))
                          }
                          className={`p-2 rounded-lg border text-center transition-colors ${
                            isCurrentSim
                              ? 'ring-2 ring-cyan-500 border-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/50'
                              : 'border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                          }`}
                        >
                          <div className="text-[11px] font-mono font-bold text-slate-900 dark:text-slate-100">
                            {opt.kapasitasKva} kVA
                          </div>
                          <div
                            className={`text-xs font-mono font-bold tabular-nums mt-0.5 ${
                              opt.status === 'OVERLOAD'
                                ? 'text-rose-600 dark:text-rose-400'
                                : opt.status === 'NORMAL'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            {formatNum(opt.persenPembebanan, 1)}%
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ================= TAB 3: REKAP GARDU ================= */}
          {activeTab === 'rekap' && (
            <div className="space-y-4">
              {/* 5-Card KPI Strip (Highlighting Kolom D & Kolom M) */}
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>Total Gardu</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.totalGardu}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono truncate">
                    Kolom D: {summary.totalKapasitas.toLocaleString('id-ID')}{' '}
                    kVA
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIndexFilter('OVERLOAD');
                    setActiveTab('daftar');
                  }}
                  className="text-left p-4 rounded-2xl border bg-white dark:bg-slate-900 border-rose-200 dark:border-rose-800/80 hover:border-rose-400 shadow-2xs transition-colors"
                >
                  <div className="text-[11px] font-medium text-rose-700 dark:text-rose-400 uppercase flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Overload (≥ 80%)</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400">
                    {summary.overloadCount}
                  </div>
                  <div className="mt-1 text-[11px] text-rose-700 dark:text-rose-300 truncate">
                    {summary.maxGardu
                      ? `Puncak ${formatNum(
                          summary.maxGardu.persenPembebanan
                        )}% (${formatShortGarduCode(
                          summary.maxGardu.namaGardu
                        )})`
                      : 'Klik untuk lihat daftar'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIndexFilter('NORMAL');
                    setActiveTab('daftar');
                  }}
                  className="text-left p-4 rounded-2xl border bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400 shadow-2xs transition-colors"
                >
                  <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 uppercase flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Normal (40–79,9%)</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {summary.normalCount}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-300">
                    {summary.totalGardu > 0
                      ? `${(
                          (summary.normalCount / summary.totalGardu) *
                          100
                        ).toFixed(1)}% dari total gardu`
                      : 'Kolom M 40–79,9%'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIndexFilter('UNDERLOAD');
                    setActiveTab('daftar');
                  }}
                  className="text-left p-4 rounded-2xl border bg-white dark:bg-slate-900 border-sky-200 dark:border-sky-800/80 hover:border-sky-400 shadow-2xs transition-colors"
                >
                  <div className="text-[11px] font-medium text-sky-700 dark:text-sky-400 uppercase flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5" />
                    <span>Underload (&lt; 40%)</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
                    {summary.underloadCount}
                  </div>
                  <div className="mt-1 text-[11px] text-sky-800 dark:text-sky-300">
                    Kapasitas masih longgar
                  </div>
                </button>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-cyan-200 dark:border-cyan-800/80 shadow-2xs">
                  <div className="text-[11px] font-medium text-cyan-800 dark:text-cyan-400 uppercase flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5" />
                    <span>Rata² Kolom M</span>
                  </div>
                  <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
                    {formatNum(summary.avgPct)}%
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono truncate">
                    Beban: {formatNum(summary.totalPembilang, 0)} kVA
                  </div>
                </div>
              </section>

              {/* Interactive Grouping Explorer */}
              <section
                id="section-kelompok-gardu"
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                      <FolderKanban className="w-4 h-4 shrink-0" />
                      <span>Pengelompokan Data Sheet &amp; Kolom Gardu</span>
                    </div>
                    <h2 className="mt-0.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      Rekapitulasi per {activeGroupMeta.label} ({groups.length}{' '}
                      kelompok)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeGroupMeta.description}. Klik kartu kelompok untuk
                      membuka daftar gardu tersaring di tab{' '}
                      <strong>Daftar Gardu</strong>.
                    </p>
                  </div>

                  {selectedGroupKey && (
                    <button
                      type="button"
                      onClick={() => setSelectedGroupKey(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Hapus Pilihan Kelompok</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {GROUP_MODES.map((mode) => {
                    const active = mode.id === groupBy;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setGroupBy(mode.id);
                          setSelectedGroupKey(null);
                        }}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 hover:border-cyan-200 dark:hover:border-cyan-700'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {groups.map((grp, idx) => {
                    const isSelected = selectedGroupKey === grp.key;
                    let barColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                    if (grp.label === 'OVERLOAD') barColor = '#dc2626';
                    else if (grp.label === 'NORMAL') barColor = '#059669';
                    else if (grp.label === 'UNDERLOAD') barColor = '#0284c7';

                    return (
                      <button
                        key={grp.key}
                        type="button"
                        onClick={() => {
                          setSelectedGroupKey(grp.key);
                          setActiveTab('daftar');
                        }}
                        className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-cyan-50/90 dark:bg-cyan-950/50 border-cyan-500 ring-1 ring-cyan-500/30'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-cyan-400 dark:hover:border-cyan-600 hover:bg-white dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                              {grp.label}
                            </span>
                            <span className="text-sm font-bold font-mono tabular-nums text-cyan-700 dark:text-cyan-400 shrink-0">
                              {grp.count}
                            </span>
                          </div>
                          {grp.subLabel && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {grp.subLabel}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] font-mono tabular-nums">
                          <div className="text-slate-600 dark:text-slate-300 truncate">
                            Kol D:{' '}
                            {grp.totalKapasitasKva.toLocaleString('id-ID')} kVA
                          </div>
                          <div className="text-right font-semibold text-slate-800 dark:text-slate-200">
                            Rata² M: {formatNum(grp.avgPembebananPct)}%
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span>
                              OV {grp.overloadCount} · N {grp.normalCount} · UN{' '}
                              {grp.underloadCount}
                            </span>
                            <span>{grp.percentage.toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded overflow-hidden">
                            <div
                              className="h-full rounded transition-all"
                              style={{
                                width: `${Math.max(4, grp.percentage)}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Charts: Kolom D & M Distribution */}
              <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Proporsi Gardu menurut {activeGroupMeta.label}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sebaran persentase dari total {records.length} gardu
                      terukur.
                    </p>
                  </div>
                  <DonutChart
                    segments={donutSegments}
                    centerTitle="Total Gardu"
                    centerValue={String(records.length)}
                    ariaLabel={`Grafik proporsi berdasarkan ${activeGroupMeta.label}`}
                  />
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Peringkat % Pembebanan Tertinggi (Kolom M &amp; Kapasitas
                      Kolom D)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      12 gardu dengan persentase pembebanan tertinggi pada
                      periode ukur saat ini.
                    </p>
                  </div>
                  <HorizontalBarChart
                    data={topLoadBars}
                    emptyText="Belum ada data pembebanan gardu."
                  />
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
