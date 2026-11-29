import { AppLanguage, LedgerEntry, PaymentType } from '../types/ledger';
import { formatINR } from '../utils/hinglishParser';
import { t } from '../utils/languages';

interface SummaryCardsProps {
  entries: LedgerEntry[];
  onNavigateFilter?: (filter: 'All' | PaymentType) => void;
  lang?: AppLanguage;
}

export function SummaryCards({ entries, onNavigateFilter, lang = 'hi' }: SummaryCardsProps) {
  const udhaarEntries = entries.filter((e) => e.paymentType === 'Udhaar' && e.amount > 0);
  const cashEntries = entries.filter((e) => e.paymentType === 'Cash');

  const totalUdhaar = udhaarEntries.reduce((sum, e) => sum + e.amount, 0);
  const totalCash = cashEntries.reduce((sum, e) => sum + e.amount, 0);

  return (
    <section aria-label="Daily khata summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {/* Pending Udhaar Card */}
      <button
        type="button"
        onClick={() => onNavigateFilter?.('Udhaar')}
        className="text-left bg-white border border-slate-200 hover:border-amber-400 rounded-2xl p-5 transition-all shadow-xs hover:shadow-sm cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-slate-800">
            {t('total_udhaar', lang)}
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
            {t('credit_due', lang)}
          </span>
        </div>
        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-amber-700">
          {formatINR(totalUdhaar)}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {`${udhaarEntries.length} ${t('pending_entries', lang)}`}
        </p>
      </button>

      {/* Cash Received Card */}
      <button
        type="button"
        onClick={() => onNavigateFilter?.('Cash')}
        className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-2xl p-5 transition-all shadow-xs hover:shadow-sm cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-slate-800">
            {t('total_cash', lang)}
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
            {t('received', lang)}
          </span>
        </div>
        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-emerald-700">
          {formatINR(totalCash)}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {`${cashEntries.length} ${t('cash_sales', lang)}`}
        </p>
      </button>

      {/* Total Entries / Volume Card */}
      <button
        type="button"
        onClick={() => onNavigateFilter?.('All')}
        className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 transition-all shadow-xs hover:shadow-sm cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-slate-800">
            {t('total_entries', lang)}
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
            {t('combined', lang)}
          </span>
        </div>
        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
          {entries.length}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {`${formatINR(totalUdhaar + totalCash)} ${t('total_recorded', lang)}`}
        </p>
      </button>
    </section>
  );
}
