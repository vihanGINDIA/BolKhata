import { useState } from 'react';
import { Pencil, Trash2, MessageCircle, Check, Search, X } from 'lucide-react';
import { AppLanguage, LedgerEntry, PaymentType } from '../types/ledger';
import { buildWhatsAppReminder, formatEntryTime, formatINR } from '../utils/hinglishParser';
import { t } from '../utils/languages';

export type LedgerFilter = 'All' | PaymentType;

interface LedgerTableProps {
  entries: LedgerEntry[];
  filter: LedgerFilter;
  onFilterChange: (filter: LedgerFilter) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  highlightedCustomer: string | null;
  onClearHighlight: () => void;
  onEdit: (entry: LedgerEntry) => void;
  onDelete: (id: string) => void;
  shopName?: string;
  lang?: AppLanguage;
}

export function LedgerTable({
  entries,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  highlightedCustomer,
  onClearHighlight,
  onEdit,
  onDelete,
  shopName,
  lang = 'hi',
}: LedgerTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const udhaarCount = entries.filter((e) => e.paymentType === 'Udhaar').length;
  const cashCount = entries.filter((e) => e.paymentType === 'Cash').length;

  const filteredEntries = entries.filter((entry) => {
    const matchesType = filter === 'All' || entry.paymentType === filter;
    if (!matchesType) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      entry.customerName.toLowerCase().includes(q) ||
      entry.items.toLowerCase().includes(q) ||
      String(entry.amount).includes(q)
    );
  });

  const highlightedBalance = highlightedCustomer
    ? entries
        .filter(
          (e) =>
            e.paymentType === 'Udhaar' &&
            e.amount > 0 &&
            e.customerName.toLowerCase().includes(highlightedCustomer.toLowerCase())
        )
        .reduce((sum, e) => sum + e.amount, 0)
    : 0;

  const handleCopyReminder = async (entry: LedgerEntry) => {
    const text = buildWhatsAppReminder(entry, shopName);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(entry.id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === entry.id ? null : current));
    }, 2200);
  };

  return (
    <section
      aria-label="Khata ledger entries"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Toolbar: Filter Tabs + Search */}
      <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter entries by payment type"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start"
        >
          {(['All', 'Udhaar', 'Cash'] as LedgerFilter[]).map((tab) => {
            const count =
              tab === 'All' ? entries.length : tab === 'Udhaar' ? udhaarCount : cashCount;
            const active = filter === tab;
            const tabLabel =
              tab === 'All' ? t('all_filter', lang) : tab === 'Udhaar' ? t('udhaar_filter', lang) : t('cash_filter', lang);
            return (
              <button
                key={tab}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onFilterChange(tab)}
                className={`px-3.5 py-1.5 min-h-[36px] text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tabLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('search_placeholder', lang)}
            aria-label="Search ledger entries"
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
          />
        </div>
      </div>

      {/* Highlighted Voice Query Customer Banner */}
      {highlightedCustomer && (
        <div className="px-4 sm:px-6 py-3 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-slate-800">
            <span className="font-semibold">{highlightedCustomer}</span>
            <span aria-hidden="true">·</span>
            <span>Pending Udhaar Balance:</span>
            <span className="font-mono tabular-nums font-bold text-amber-800">
              {formatINR(highlightedBalance)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearHighlight}
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded-md border border-amber-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear Filter</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {filteredEntries.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-base font-semibold text-slate-800">
            {entries.length === 0 ? 'No khata entries yet' : 'No matching entries found'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {entries.length === 0
              ? 'Tap the microphone above or click a sample phrase to log your first sale.'
              : 'Try clearing the search box or switching to the All tab.'}
          </p>
          {(filter !== 'All' || searchQuery.trim() || highlightedCustomer) && (
            <button
              type="button"
              onClick={() => {
                onFilterChange('All');
                onSearchChange('');
                onClearHighlight();
              }}
              className="mt-4 px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Show All Entries
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 pl-6 pr-3">Customer</th>
                  <th className="py-3 px-3">Items / Notes</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 pl-3 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={`transition-colors ${
                      highlightedCustomer &&
                      entry.customerName.toLowerCase().includes(highlightedCustomer.toLowerCase())
                        ? 'bg-amber-50/40 hover:bg-amber-50/70'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-3.5 pl-6 pr-3 align-top">
                      <div className="font-semibold text-sm text-slate-900">
                        {entry.customerName}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {formatEntryTime(entry.createdAt)}
                        {entry.updatedAt ? ' · Edited' : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 align-top text-sm text-slate-700 max-w-xs">
                      {entry.items}
                    </td>
                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          entry.paymentType === 'Udhaar' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {entry.paymentType}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                      <span
                        className={`font-mono tabular-nums text-sm font-bold ${
                          entry.paymentType === 'Udhaar' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(entry.amount)}
                      </span>
                    </td>
                    <td className="py-3.5 pl-3 pr-6 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {entry.paymentType === 'Udhaar' && entry.amount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleCopyReminder(entry)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              copiedId === entry.id
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {copiedId === entry.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>{t('copied', lang)}</span>
                              </>
                            ) : (
                              <>
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>{t('whatsapp_reminder', lang)}</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(entry)}
                          aria-label={`Edit ${entry.customerName} entry`}
                          title={t('edit', lang)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{t('edit', lang)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(entry.id)}
                          aria-label={`Delete ${entry.customerName} entry`}
                          title={t('delete_btn', lang)}
                          className="inline-flex items-center justify-center p-2 min-h-[36px] min-w-[36px] rounded-md border border-slate-200 text-slate-500 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Touch-Friendly List */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredEntries.map((entry) => (
              <div
                key={entry.id}
                className={`p-4 space-y-2.5 ${
                  highlightedCustomer &&
                  entry.customerName.toLowerCase().includes(highlightedCustomer.toLowerCase())
                    ? 'bg-amber-50/40'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{entry.customerName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatEntryTime(entry.createdAt)}
                      {entry.updatedAt ? ' · Edited' : ''}
                      {' · '}
                      <span
                        className={`font-semibold ${
                          entry.paymentType === 'Udhaar' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {entry.paymentType}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-base font-bold shrink-0 ${
                      entry.paymentType === 'Udhaar' ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(entry.amount)}
                  </span>
                </div>

                <p className="text-sm text-slate-700">{entry.items}</p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {entry.paymentType === 'Udhaar' && entry.amount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopyReminder(entry)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        copiedId === entry.id
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {copiedId === entry.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('copied', lang)}</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{t('whatsapp_reminder', lang)}</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(entry)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{t('edit', lang)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(entry.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('delete_btn', lang)}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
