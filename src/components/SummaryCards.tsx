import { LedgerEntry } from '../types/ledger';
import { formatINR } from '../utils/hinglishParser';

interface SummaryCardsProps {
  entries: LedgerEntry[];
}

export function SummaryCards({ entries }: SummaryCardsProps) {
  const udhaarEntries = entries.filter((e) => e.paymentType === 'Udhaar');
  const cashEntries = entries.filter((e) => e.paymentType === 'Cash');

  const totalUdhaar = udhaarEntries.reduce((sum, e) => sum + e.amount, 0);
  const totalCash = cashEntries.reduce((sum, e) => sum + e.amount, 0);

  return (
    <section aria-label="Daily khata summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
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
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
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
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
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
      </div>
    </section>
  );
}
