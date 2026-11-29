import { useState } from 'react';
import { AlertCircle, CheckCircle2, Search, UserCheck, X } from 'lucide-react';
import { UnnamedRepaymentConflict } from '../types/ledger';
import { formatINR } from '../utils/hinglishParser';

interface UnnamedRepaymentModalProps {
  conflict: UnnamedRepaymentConflict;
  onResolve: (customerName: string, amount: number) => void;
  onClose: () => void;
}

export function UnnamedRepaymentModal({
  conflict,
  onResolve,
  onClose,
}: UnnamedRepaymentModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [customName, setCustomName] = useState('');
  const [amountInput, setAmountInput] = useState(conflict.amount > 0 ? String(conflict.amount) : '');
  const [selectedCustomer, setSelectedCustomer] = useState('');

  const hasExactMatches = conflict.matchingCustomers.length > 0;
  const needsAmount = conflict.amount <= 0;

  const filteredAll = conflict.allPendingCustomers.filter((c) =>
    c.customerName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSelectCustomer = (name: string) => {
    if (needsAmount) {
      setSelectedCustomer(name);
      setCustomName(name);
      return;
    }
    onResolve(name, conflict.amount);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = selectedCustomer || customName.trim();
    const amount = needsAmount ? Number(amountInput) : conflict.amount;
    if (!name || !Number.isFinite(amount) || amount <= 0) return;
    onResolve(name, amount);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unnamed-repay-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-amber-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="unnamed-repay-title" className="text-base font-bold text-slate-900">
                {needsAmount ? 'Record a Repayment' : `${formatINR(conflict.amount)} Repayment Received`}
              </h2>
              <p className="text-xs text-slate-600">
                {hasExactMatches
                  ? 'Multiple customers owe this amount. Select who returned it:'
                  : 'No customer currently owes this exact amount. Select or enter who returned it:'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Conflicting Exact Matches */}
            {hasExactMatches && !needsAmount && (
            <div>
              <span className="block text-xs font-bold text-amber-900 uppercase tracking-wider mb-2">
                Matching Customers Owing {formatINR(conflict.amount)}
              </span>
              <div className="space-y-2">
                {conflict.matchingCustomers.map((c) => (
                  <button
                    key={c.customerName}
                    type="button"
                    onClick={() => handleSelectCustomer(c.customerName)}
                    className="w-full flex items-center justify-between p-3.5 rounded-xl border-2 border-amber-300 bg-amber-50/50 hover:bg-amber-100/70 hover:border-amber-400 transition-all text-left cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{c.customerName}</p>
                      <p className="text-xs text-amber-800">
                        Exact Pending Balance: {formatINR(c.totalPending)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Remove Credit</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* All other customers with pending credit */}
          <div>
              <span className="block text-xs font-semibold text-slate-600 mb-2">
              {hasExactMatches && !needsAmount ? 'Or choose another customer:' : 'Customers with Pending Udhaar:'}
            </span>

            {conflict.allPendingCustomers.length > 3 && (
              <div className="relative mb-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search customer name..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700 focus:outline-none"
                />
              </div>
            )}

            {filteredAll.length === 0 ? (
              <div className="p-4 bg-slate-50 rounded-xl text-center text-xs text-slate-500">
                No customer found with pending balance.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {filteredAll.map((c) => (
                  <button
                    key={c.customerName}
                    type="button"
                    onClick={() => handleSelectCustomer(c.customerName)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50 text-left transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-slate-800">{c.customerName}</span>
                    <span className="text-xs font-mono font-bold text-amber-700">
                      Owes {formatINR(c.totalPending)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Type any other customer name */}
          <form onSubmit={handleCustomSubmit} className="pt-2 border-t border-slate-100 space-y-2">
            <label htmlFor="custom-customer-name" className="block text-xs font-semibold text-slate-600 mb-1.5">
              {needsAmount ? 'Customer name:' : 'Or enter custom customer name:'}
            </label>
            <div className="flex gap-2">
              <input
                id="custom-customer-name"
                type="text"
                placeholder="e.g. Ramesh"
                value={customName}
                onChange={(e) => { setCustomName(e.target.value); setSelectedCustomer(''); }}
                className="flex-1 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
              />
              {!needsAmount && <button
                type="submit"
                disabled={!customName.trim()}
                className="px-4 py-1.5 min-h-[38px] rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Apply
              </button>}
            </div>
            {needsAmount && (
              <div className="flex gap-2">
                <input
                  aria-label="Repayment amount"
                  type="number"
                  min="1"
                  step="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="Amount returned"
                  className="flex-1 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!(selectedCustomer || customName.trim()) || Number(amountInput) <= 0}
                  className="px-4 py-2 min-h-[40px] rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >Record</button>
              </div>
            )}
          </form>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-xs text-slate-500 inline-flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            <span>{needsAmount ? 'Choose a customer and amount' : `Amount: ${formatINR(conflict.amount)}`}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
