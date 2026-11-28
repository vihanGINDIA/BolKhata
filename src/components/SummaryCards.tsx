import { LedgerEntry, PaymentType } from '../types/ledger';
import { formatINR } from '../utils/hinglishParser';

interface SummaryCardsProps {
  entries: LedgerEntry[];
  onNavigateFilter?: (filter: 'All' | PaymentType) => void;
}

export function SummaryCards({ entries, onNavigateFilter }: SummaryCardsProps) {
  const udhaarEntries = entries.filter((e) => e.paymentType === 'Udhaar');
  const cashEntries = entries.filter((e) => e.paymentType === 'Cash');

  const totalUdhaar = udhaarEntries.reduce((sum, e) => sum + e.amount, 0);
  const totalCash = cashEntries.reduce((sum, e) => sum + e.amount, 0);

  return (
    <section aria-label="Daily khata summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <button
        type="button"
        onClick={() => onNavigateFilter?.('Udhaar')}
        className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-600">Total Udhaar</span>
          <span className="text-xs font-medium text-amber-700">Credit Due</span>
        </div>
        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-amber-700">
          {formatINR(totalUdhaar)}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {udhaarEntries.length} {udhaarEntries.length === 1 ? 'pending entry' : 'pending entries'}
        </p>
      </button>

      <button
        type="button"
        onClick={() => onNavigateFilter?.('Cash')}
        className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-600">Total Cash</span>
          <span className="text-xs font-medium text-emerald-700">Received</span>
        </div>
        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-emerald-700">
          {formatINR(totalCash)}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {cashEntries.length} {cashEntries.length === 1 ? 'cash sale' : 'cash sales'}
        </p>
      </button>

      <button
        type="button"
        onClick={() => onNavigateFilter?.('All')}
        className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-600">Total Entries</span>
          <span className="text-xs font-medium text-slate-500">Combined</span>
        </div>
        <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-slate-900">
          {entries.length}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          {formatINR(totalUdhaar + totalCash)} total recorded
        </p>
      </button>
    </section>
  );
}
