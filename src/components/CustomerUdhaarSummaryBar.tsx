import { useMemo, useState } from 'react';
import { Check, MessageCircle } from 'lucide-react';
import { LedgerEntry } from '../types/ledger';
import {
  buildCustomerSummaryReminder,
  formatINR,
  groupPendingUdhaarByCustomer,
} from '../utils/hinglishParser';

interface CustomerUdhaarSummaryBarProps {
  entries: LedgerEntry[];
  activeCustomerFilter: string;
  onSelectCustomer: (customerName: string) => void;
  shopName?: string;
}

export function CustomerUdhaarSummaryBar({
  entries,
  activeCustomerFilter,
  onSelectCustomer,
  shopName,
}: CustomerUdhaarSummaryBarProps) {
  const [copiedCustomer, setCopiedCustomer] = useState<string | null>(null);

  const customerSummaries = useMemo(
    () => groupPendingUdhaarByCustomer(entries),
    [entries]
  );

  if (customerSummaries.length === 0) {
    return null;
  }

  const handleCopyReminder = async (
    customerName: string,
    totalPending: number,
    entryCount: number
  ) => {
    const message = buildCustomerSummaryReminder(customerName, totalPending, entryCount, shopName);
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = message;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedCustomer(customerName);
    window.setTimeout(() => {
      setCopiedCustomer((curr) => (curr === customerName ? null : curr));
    }, 2200);
  };

  return (
    <section
      aria-label="Pending udhaar by customer"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
            Pending Udhaar by Customer
          </h2>
          <p className="text-xs text-slate-500">
            Auto-grouped credit balances · Tap a customer to filter or send a 1-tap reminder
          </p>
        </div>
        <span className="text-xs font-medium text-amber-700 tabular-nums">
          {customerSummaries.length}{' '}
          {customerSummaries.length === 1 ? 'customer owes' : 'customers owe'}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {customerSummaries.map((item) => {
          const isSelected =
            activeCustomerFilter.trim().toLowerCase() === item.customerName.toLowerCase();
          const isCopied = copiedCustomer === item.customerName;

          return (
            <div
              key={item.customerName}
              className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg border transition-colors ${
                isSelected
                  ? 'border-amber-400 bg-amber-50/60'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectCustomer(isSelected ? '' : item.customerName)}
                className="min-w-0 flex-1 text-left cursor-pointer"
                title={isSelected ? 'Clear customer filter' : `Filter ledger by ${item.customerName}`}
              >
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {item.customerName}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                  <span className="font-mono tabular-nums font-bold text-amber-700">
                    {formatINR(item.totalPending)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {item.entryCount} {item.entryCount === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleCopyReminder(item.customerName, item.totalPending, item.entryCount)
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isCopied
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-white text-amber-800 border border-amber-200 hover:bg-amber-50'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Copy Reminder</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
