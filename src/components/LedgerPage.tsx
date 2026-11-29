import { useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { AppLanguage, LedgerEntry } from '../types/ledger';
import { exportEntriesToCSV, formatINR } from '../utils/hinglishParser';
import { t } from '../utils/languages';
import { LedgerFilter, LedgerTable } from './LedgerTable';

type DateRangeFilter = 'all' | 'today' | '7d';
type SortOption = 'newest' | 'amount-desc' | 'name-asc';

interface LedgerPageProps {
  entries: LedgerEntry[];
  filter: LedgerFilter;
  onFilterChange: (filter: LedgerFilter) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  highlightedCustomer: string | null;
  onClearHighlight: () => void;
  onOpenAddModal: () => void;
  onEdit: (entry: LedgerEntry) => void;
  onDelete: (id: string) => void;
  shopName?: string;
  lang?: AppLanguage;
}

export function LedgerPage({
  entries,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  highlightedCustomer,
  onClearHighlight,
  onOpenAddModal,
  onEdit,
  onDelete,
  shopName,
  lang = 'hi',
}: LedgerPageProps) {
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const scopedEntries = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

    const filtered = entries.filter((entry) => {
      if (dateRange === 'all') return true;
      const t = new Date(entry.createdAt).getTime();
      if (dateRange === 'today') return t >= startOfToday;
      return t >= sevenDaysAgo;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'amount-desc') return b.amount - a.amount;
      if (sortBy === 'name-asc') return a.customerName.localeCompare(b.customerName);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [entries, dateRange, sortBy]);

  const totals = useMemo(() => {
    let udhaar = 0;
    let cash = 0;
    for (const e of scopedEntries) {
      if (e.paymentType === 'Udhaar') udhaar += e.amount;
      else cash += e.amount;
    }
    return { udhaar, cash };
  }, [scopedEntries]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {t('ledger_title', lang)}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {t('ledger_desc', lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportEntriesToCSV(scopedEntries)}
            disabled={scopedEntries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{t('export_csv', lang)}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_entry', lang)}</span>
          </button>
        </div>
      </div>

      {/* Period & Sort Bar + Quick Totals */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Date range filter"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
          >
            {(
              [
                { id: 'all', label: t('all_time', lang) },
                { id: 'today', label: t('today_label', lang) },
                { id: '7d', label: t('last_7d', lang) },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateRange(opt.id)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dateRange === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <span className="font-medium">{t('sort_label', lang)}</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:border-teal-700 focus:outline-none"
            >
              <option value="newest">{t('sort_newest', lang)}</option>
              <option value="amount-desc">{t('sort_amount', lang)}</option>
              <option value="name-asc">{t('sort_name', lang)}</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
          <div>
            <span className="text-slate-500">{t('total_udhaar', lang)}: </span>
            <span className="font-mono tabular-nums font-bold text-amber-700">
              {formatINR(totals.udhaar)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">{t('total_cash', lang)}: </span>
            <span className="font-mono tabular-nums font-bold text-emerald-700">
              {formatINR(totals.cash)}
            </span>
          </div>
        </div>
      </div>

      {/* Main Ledger Table */}
      <LedgerTable
        entries={scopedEntries}
        filter={filter}
        onFilterChange={onFilterChange}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        highlightedCustomer={highlightedCustomer}
        onClearHighlight={onClearHighlight}
        onEdit={onEdit}
        onDelete={onDelete}
        shopName={shopName}
        lang={lang}
      />
    </div>
  );
}
