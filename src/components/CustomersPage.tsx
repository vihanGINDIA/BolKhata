import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, MessageCircle, Search, UserCheck } from 'lucide-react';
import { LedgerEntry } from '../types/ledger';
import {
  buildCustomerSummaryReminder,
  formatEntryTime,
  formatINR,
  groupAllCustomers,
} from '../utils/hinglishParser';

type CustomerSegment = 'all' | 'pending' | 'settled';

interface CustomersPageProps {
  entries: LedgerEntry[];
  shopName?: string;
  onRecordRepayment: (customerName: string, amount: number) => void;
  onOpenInLedger: (customerName: string) => void;
}

export function CustomersPage({
  entries,
  shopName,
  onRecordRepayment,
  onOpenInLedger,
}: CustomersPageProps) {
  const [segment, setSegment] = useState<CustomerSegment>('all');
  const [search, setSearch] = useState('');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [copiedCustomer, setCopiedCustomer] = useState<string | null>(null);

  const allCustomers = useMemo(() => groupAllCustomers(entries), [entries]);

  const filteredCustomers = useMemo(() => {
    return allCustomers.filter((c) => {
      if (segment === 'pending' && c.pendingUdhaar <= 0) return false;
      if (segment === 'settled' && c.pendingUdhaar > 0) return false;
      if (search.trim()) {
        return c.customerName.toLowerCase().includes(search.toLowerCase());
      }
      return true;
    });
  }, [allCustomers, segment, search]);

  const activeCustomer = useMemo(() => {
    if (filteredCustomers.length === 0) return null;
    if (selectedName) {
      const found = filteredCustomers.find(
        (c) => c.customerName.toLowerCase() === selectedName.toLowerCase()
      );
      if (found) return found;
    }
    return filteredCustomers[0];
  }, [filteredCustomers, selectedName]);

  const pendingCustomersCount = allCustomers.filter((c) => c.pendingUdhaar > 0).length;
  const highestPending = allCustomers.reduce(
    (max, c) => (c.pendingUdhaar > max ? c.pendingUdhaar : max),
    0
  );

  const handleCopyReminder = async (name: string, pending: number, count: number) => {
    const text = buildCustomerSummaryReminder(name, pending, count, shopName);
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
    setCopiedCustomer(name);
    window.setTimeout(() => {
      setCopiedCustomer((curr) => (curr === name ? null : curr));
    }, 2200);
  };

  const handleRepaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    const amt = Math.round(Number(repayAmount));
    if (Number.isNaN(amt) || amt <= 0) return;
    onRecordRepayment(activeCustomer.customerName, amt);
    setRepayAmount('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Customer Khata Directory
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Track per-customer pending Udhaar, record quick repayments, and send WhatsApp reminders.
        </p>
      </div>

      {/* Customer Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Customers</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {allCustomers.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Customers with Pending Udhaar</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {pendingCustomersCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Highest Pending Account</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(highestPending)}
          </p>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer..."
                aria-label="Search customers"
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div
              role="tablist"
              aria-label="Customer segments"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Udhaar Due' },
                  { id: 'settled', label: 'Settled' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={segment === tab.id}
                  onClick={() => setSegment(tab.id)}
                  className={`py-1.5 min-h-[34px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    segment === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto flex-1">
            {filteredCustomers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No customers match this filter.
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const isSelected =
                  activeCustomer?.customerName.toLowerCase() === cust.customerName.toLowerCase();
                return (
                  <button
                    key={cust.customerName}
                    type="button"
                    onClick={() => setSelectedName(cust.customerName)}
                    className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {cust.customerName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {cust.entryCount} {cust.entryCount === 1 ? 'entry' : 'entries'}
                        {' · '}
                        {formatEntryTime(cust.lastVisit)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {cust.pendingUdhaar > 0 ? (
                        <>
                          <p className="font-mono tabular-nums text-sm font-bold text-amber-700">
                            {formatINR(cust.pendingUdhaar)}
                          </p>
                          <p className="text-[11px] font-medium text-amber-700">Udhaar</p>
                        </>
                      ) : (
                        <>
                          <p className="font-mono tabular-nums text-sm font-semibold text-emerald-700">
                            {formatINR(cust.totalCash)}
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700">Settled</p>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          {!activeCustomer ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a customer from the directory to view their account and record repayments.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {activeCustomer.customerName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeCustomer.entryCount} total transactions · Last visit{' '}
                    {formatEntryTime(activeCustomer.lastVisit)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeCustomer.pendingUdhaar > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyReminder(
                          activeCustomer.customerName,
                          activeCustomer.pendingUdhaar,
                          activeCustomer.entries.filter(
                            (e) => e.paymentType === 'Udhaar' && e.amount > 0
                          ).length
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        copiedCustomer === activeCustomer.customerName
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {copiedCustomer === activeCustomer.customerName ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied Reminder!</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Copy WhatsApp Reminder</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenInLedger(activeCustomer.customerName)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open in Ledger</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Account Balance Strip */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="text-xs font-medium text-slate-500">Pending Udhaar</span>
                  <p className="mt-1 font-mono tabular-nums text-xl font-bold text-amber-700">
                    {formatINR(activeCustomer.pendingUdhaar)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <span className="text-xs font-medium text-slate-500">Cash Received</span>
                  <p className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-700">
                    {formatINR(activeCustomer.totalCash)}
                  </p>
                </div>
              </div>

              {/* Quick Repayment Form when Udhaar > 0 */}
              {activeCustomer.pendingUdhaar > 0 && (
                <form
                  onSubmit={handleRepaySubmit}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Record Udhaar Repayment
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onRecordRepayment(
                          activeCustomer.customerName,
                          activeCustomer.pendingUdhaar
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Settle Full ({formatINR(activeCustomer.pendingUdhaar)})</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      max={activeCustomer.pendingUdhaar}
                      placeholder="Enter amount (₹)"
                      value={repayAmount}
                      onChange={(e) => setRepayAmount(e.target.value)}
                      className="flex-1 min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!repayAmount || Number(repayAmount) <= 0}
                      className="px-4 py-2 min-h-[40px] rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    >
                      Receive Payment
                    </button>
                  </div>
                </form>
              )}

              {/* Customer History */}
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-2">
                  Recent Transactions ({activeCustomer.entries.length})
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {activeCustomer.entries.slice(0, 6).map((entry) => (
                    <div
                      key={entry.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{entry.items}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatEntryTime(entry.createdAt)} ·{' '}
                          <span
                            className={`font-semibold ${
                              entry.paymentType === 'Udhaar'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {entry.paymentType}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-bold shrink-0 ${
                          entry.paymentType === 'Udhaar' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(entry.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
