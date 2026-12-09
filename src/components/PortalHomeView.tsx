import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  Gauge,
  LayoutGrid,
  RefreshCw,
  ShieldAlert,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchBpblPusatData } from '../services/bpblPusatService';
import { fetchBpblTab } from '../services/bpblSheetService';
import { fetchGarduSheet } from '../services/garduLoadService';
import { fetchPbPdFullDataset } from '../services/pbPdPerluasanService';
import {
  fetchWarehouseMonthTab,
  WAREHOUSE_MONTH_TABS,
} from '../services/warehouseSheetService';
import { PlnEmblem } from './PlnEmblem';

export type PortalDestination =
  | { menu: 'warehouse'; section?: string }
  | { menu: 'bpbl' }
  | { menu: 'bpbl-pusat' }
  | { menu: 'pb-pd' }
  | { menu: 'gardu' };

interface PortalHomeViewProps {
  onNavigate: (dest: PortalDestination) => void;
}

interface LivePortalStats {
  warehouseItems: number | null;
  warehouseMasuk: number | null;
  warehouseKeluar: number | null;
  bpblTotal: number | null;
  bpblSiapMeter: number | null;
  bpblPusatTotal: number | null;
  bpblPusatKecamatan: number | null;
  bpblPusatDesa: number | null;
  bpblPusatPengesahan: number | null;
  bpblPusatAgenda: number | null;
  pbPd2026Total: number | null;
  pbPdLspTotal: number | null;
  garduTotal: number | null;
  garduOverload: number | null;
}

export function PortalHomeView({ onNavigate }: PortalHomeViewProps) {
  const [now, setNow] = useState(() => new Date());
  const [imgError, setImgError] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [syncingStats, setSyncingStats] = useState(false);
  const sectionMenuRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);
  const [stats, setStats] = useState<LivePortalStats>({
    warehouseItems: null,
    warehouseMasuk: null,
    warehouseKeluar: null,
    bpblTotal: null,
    bpblSiapMeter: null,
    bpblPusatTotal: null,
    bpblPusatKecamatan: null,
    bpblPusatDesa: null,
    bpblPusatPengesahan: null,
    bpblPusatAgenda: null,
    pbPd2026Total: null,
    pbPdLspTotal: null,
    garduTotal: null,
    garduOverload: null,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!sectionMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        sectionMenuRef.current &&
        !sectionMenuRef.current.contains(e.target as Node)
      ) {
        setSectionMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSectionMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sectionMenuOpen]);

  const loadPortalStats = useCallback(() => {
    const oktTab =
      WAREHOUSE_MONTH_TABS.find((t) => t.gid === '410640151') ||
      WAREHOUSE_MONTH_TABS[9];

    setSyncingStats(true);
    Promise.allSettled([
      fetchWarehouseMonthTab(oktTab),
      fetchBpblTab('gowa'),
      fetchBpblPusatData(),
      fetchPbPdFullDataset(),
      fetchGarduSheet(),
    ])
      .then(([whRes, bpblRes, pusatRes, pbPdRes, garduRes]) => {
        if (!mountedRef.current) return;
        const next: LivePortalStats = {
          warehouseItems: null,
          warehouseMasuk: null,
          warehouseKeluar: null,
          bpblTotal: null,
          bpblSiapMeter: null,
          bpblPusatTotal: null,
          bpblPusatKecamatan: null,
          bpblPusatDesa: null,
          bpblPusatPengesahan: null,
          bpblPusatAgenda: null,
          pbPd2026Total: null,
          pbPdLspTotal: null,
          garduTotal: null,
          garduOverload: null,
        };
        if (whRes.status === 'fulfilled') {
          const items = whRes.value.items;
          next.warehouseItems = items.length;
          next.warehouseMasuk = items.reduce((s, i) => s + i.jumlahMasuk, 0);
          next.warehouseKeluar = items.reduce((s, i) => s + i.jumlahKeluar, 0);
        }
        if (bpblRes.status === 'fulfilled') {
          const recs = bpblRes.value.records;
          next.bpblTotal = recs.length;
          next.bpblSiapMeter = recs.filter(
            (r) =>
              r.stage === 'Sudah Terpasang' ||
              r.stage === 'Aktivasi Meter (Sisa Cetak)'
          ).length;
        }
        if (pusatRes.status === 'fulfilled') {
          const recs = pusatRes.value.records;
          next.bpblPusatTotal = recs.length;
          next.bpblPusatKecamatan = new Set(recs.map((r) => r.kecamatan)).size;
          next.bpblPusatDesa = new Set(
            recs.map((r) => `${r.kecamatan}::${r.desaKelurahan}`)
          ).size;
          next.bpblPusatPengesahan = recs.filter((r) =>
            Boolean(r.pengesahanMulp)
          ).length;
          next.bpblPusatAgenda = recs.filter((r) => Boolean(r.noAgenda)).length;
        }
        if (pbPdRes.status === 'fulfilled') {
          next.pbPd2026Total = pbPdRes.value.sheet2026.length;
          next.pbPdLspTotal = pbPdRes.value.sheetLsp.length;
        }
        if (garduRes.status === 'fulfilled') {
          const garduRecs = garduRes.value.records;
          next.garduTotal = garduRecs.length;
          next.garduOverload = garduRecs.filter(
            (r) => r.indexPembebanan === 'OVERLOAD'
          ).length;
        }
        setStats(next);
      })
      .finally(() => {
        if (mountedRef.current) setSyncingStats(false);
      });
  }, []);

  useEffect(() => {
    loadPortalStats();
    const onSync = () => {
      if (document.visibilityState === 'visible') {
        loadPortalStats();
      }
    };
    const interval = window.setInterval(onSync, 60_000);
    document.addEventListener('visibilitychange', onSync);
    window.addEventListener('focus', onSync);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onSync);
      window.removeEventListener('focus', onSync);
    };
  }, [loadPortalStats]);

  const timeFormatted = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  const dateFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);

  const menuCards: Array<{
    id: string;
    title: string;
    subtitle: string;
    metricText: string;
    metricColor: string;
    iconBg: string;
    icon: typeof BarChart3;
    destination: PortalDestination;
  }> = [
    {
      id: 'material-overview',
      title: 'Monitoring Material',
      subtitle: 'Stok awal, masuk, keluar & saldo harian (OKT 2026)',
      metricText:
        stats.warehouseItems !== null
          ? `${stats.warehouseItems} Item`
          : '11 Bulan Live',
      metricColor: 'text-indigo-700 dark:text-indigo-400',
      iconBg: 'bg-cyan-600 text-white',
      icon: BarChart3,
      destination: { menu: 'warehouse', section: 'section-charts' },
    },
    {
      id: 'safety-stock',
      title: 'Safety Stock & ROP',
      subtitle: 'Proyeksi ketahanan stok 30 hari & ambang ROP',
      metricText: 'Kalkulator ROP',
      metricColor: 'text-amber-700 dark:text-amber-400',
      iconBg: 'bg-amber-500 text-white',
      icon: ShieldAlert,
      destination: { menu: 'warehouse', section: 'section-safety' },
    },
    {
      id: 'data-bpbl',
      title: 'Data BPBL T.A 2026',
      subtitle: 'Calon penerima & progres 900 VA wilayah Kab. Gowa',
      metricText:
        stats.bpblTotal !== null
          ? `${stats.bpblTotal} Plg Gowa`
          : 'Kab. Gowa',
      metricColor: 'text-emerald-700 dark:text-emerald-400',
      iconBg: 'bg-emerald-600 text-white',
      icon: Zap,
      destination: { menu: 'bpbl' },
    },
    {
      id: 'data-bpbl-pusat',
      title: 'BPBL Pusat 2026',
      subtitle: '22 kolom instalasi, pengesahan MULP & no agenda',
      metricText:
        stats.bpblPusatTotal !== null
          ? `${stats.bpblPusatTotal} Plg · ${stats.bpblPusatPengesahan} MULP`
          : '22 Kolom Live',
      metricColor: 'text-teal-700 dark:text-teal-400',
      iconBg: 'bg-teal-600 text-white',
      icon: Users,
      destination: { menu: 'bpbl-pusat' },
    },
    {
      id: 'monitoring-pb-pd',
      title: 'Monitoring PB/PD',
      subtitle: 'Sheet 2026 (PB/PD), LSP (AP2T/SLO) & Keterangan',
      metricText:
        stats.pbPd2026Total !== null
          ? `${stats.pbPd2026Total} Plg · 3 Sheet`
          : '3 Sheet Live',
      metricColor: 'text-blue-700 dark:text-blue-400',
      iconBg: 'bg-blue-600 text-white',
      icon: Wrench,
      destination: { menu: 'pb-pd' },
    },
    {
      id: 'beban-gardu',
      title: 'Master Gardu',
      subtitle: 'Data trafo Kolom D & M beserta simulasi beban',
      metricText:
        stats.garduTotal !== null
          ? `${stats.garduTotal} Unit Gardu`
          : 'Kolom D & M',
      metricColor: 'text-cyan-800 dark:text-cyan-400',
      iconBg: 'bg-rose-600 text-white',
      icon: Gauge,
      destination: { menu: 'gardu' },
    },
  ];

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-between bg-gradient-to-br from-sky-100 via-cyan-50 to-emerald-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-slate-900 dark:text-slate-100">
      {!imgError && (
        <img
          src="/assets/images/kalebajeng_pln_daylight_hero_1795586564030.jpg"
          alt="Panorama Cerah Arsitektur Kalebajeng, Persawahan Gowa, dan Jaringan Listrik PLN"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="fixed inset-0 w-full h-full object-cover object-center brightness-105 contrast-[0.98] select-none pointer-events-none"
        />
      )}

      {/* Measured Scrim for High Readability */}
      <div
        className="fixed inset-0 bg-gradient-to-b from-white/80 via-sky-50/45 to-white/85 dark:from-slate-950/85 dark:via-slate-950/75 dark:to-slate-950/90 pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Portal Header (z-50 so dropdown always sits above all dashboard cards) */}
      <header className="relative z-50 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-sm min-w-0">
          <PlnEmblem size="sm" />
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-tight font-display truncate">
              DASBOARD ULP KALEBAJENG
            </h1>
            <div className="mt-0.5 flex items-center flex-wrap gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-tight">
              <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                UP3 Makassar Selatan
              </span>
              <span aria-hidden="true">·</span>
              <span>ULP Kalebajeng</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                REWAKO
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-sm">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-none flex items-center gap-1">
              <CalendarDays className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
              <span>{dateFormatted}</span>
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums leading-tight mt-0.5">
              {timeFormatted} WITA
            </div>
          </div>

          <div className="relative z-50" ref={sectionMenuRef}>
            <button
              type="button"
              onClick={() => setSectionMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={sectionMenuOpen}
              className="px-3.5 py-2 rounded-full bg-gradient-to-r from-amber-100/85 via-slate-100/85 to-slate-200/85 dark:from-slate-800/95 dark:via-slate-800/95 dark:to-slate-900/95 hover:from-amber-100 hover:to-slate-100 dark:hover:from-slate-800 dark:hover:to-slate-800 backdrop-blur-md border border-white/80 dark:border-slate-700 shadow-sm transition-all text-xs text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-cyan-800 dark:text-cyan-400 shrink-0" />
              <span className="font-medium">
                Menu Section:{' '}
                <strong className="font-bold text-cyan-950 dark:text-cyan-300">
                  Home
                </strong>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-700 dark:text-slate-300 transition-transform duration-150 ${
                  sectionMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {sectionMenuOpen && (
              <div
                role="menu"
                aria-label="Pintasan Menu Section"
                className="absolute right-0 mt-2 w-[330px] sm:w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden z-[100]"
              >
                {/* Popover Header */}
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Pintasan Menu Section
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {menuCards.length + 1} Menu
                  </span>
                </div>

                {/* Scrollable Section List */}
                <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
                  {/* Active Home Card */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setSectionMenuOpen(false)}
                    className="w-full px-3 py-2.5 rounded-xl bg-cyan-50/90 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 text-left flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <LayoutGrid className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          Home
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          Dashboard &amp; Menu Utama
                        </div>
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-cyan-700 dark:text-cyan-400 shrink-0" />
                  </button>

                  {menuCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSectionMenuOpen(false);
                          onNavigate(card.destination);
                        }}
                        className="w-full px-3 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 text-left flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {card.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {card.subtitle}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                          {card.metricText}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Bottom Sync Bar */}
                <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90">
                  <button
                    type="button"
                    disabled={syncingStats}
                    onClick={() => loadPortalStats()}
                    className="w-full py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        syncingStats ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {syncingStats ? 'Menyinkronkan...' : 'Sinkron Data'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Portal Menu Launcher Grid (Compact 3-Column Strip Layout) */}
      <main className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col justify-center">
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 px-1">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 font-display">
                Menu Operasional &amp; Monitoring Utama
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Pilih modul pemantauan gudang KBJ-Bahagia, penyambungan BPBL 2026, atau simulasi beban gardu langsung dari Google Spreadsheet live.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
            {menuCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.destination)}
                  className="group text-left bg-white/85 dark:bg-slate-900/88 backdrop-blur-md border border-white/80 dark:border-slate-800 hover:border-cyan-400 dark:hover:border-cyan-500 rounded-xl px-3 py-2.5 shadow-sm hover:shadow-md transition-all duration-150 flex items-center gap-3"
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${card.iconBg}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition-colors uppercase truncate">
                        {card.title}
                      </h3>
                      <span
                        className={`text-[11px] font-mono tabular-nums font-semibold shrink-0 ${card.metricColor}`}
                      >
                        {card.metricText}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      {card.subtitle}
                    </p>
                  </div>

                  <div className="w-7 h-7 rounded-lg bg-slate-900/5 dark:bg-white/10 group-hover:bg-cyan-600 text-slate-600 dark:text-slate-300 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pb-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
        <div className="px-4 py-2 rounded-full bg-white/88 dark:bg-slate-900/88 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-2xs truncate">
          © 2026{' '}
          <strong className="text-slate-900 dark:text-slate-100">
            PLN ULP Kalebajeng
          </strong>{' '}
          · UP3 Makassar Selatan · UID Sulselrabar
        </div>

        <a
          href="https://www.netlify.com"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Powered by Netlify"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#132229] hover:bg-[#1a2f38] text-white border border-white/15 shadow-md text-xs transition-colors whitespace-nowrap shrink-0 ml-auto"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0 fill-current text-white"
            aria-hidden="true"
          >
            <path d="M5.2 12L3 9.8L5.2 7.6L7.4 9.8L5.2 12ZM8.8 11.1H15.6L18.2 12L15.6 12.9H8.8V11.1ZM12.8 4.2L15 6.4L11.2 10.2L9 8L12.8 4.2ZM12.8 19.8L9 16L11.2 13.8L15 17.6L12.8 19.8Z" />
          </svg>
          <span className="font-medium text-slate-300">
            Powered by <strong className="font-bold text-white">Netlify</strong>
          </span>
        </a>
      </footer>
    </div>
  );
}
