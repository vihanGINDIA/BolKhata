import React, { useState } from 'react';
import { X } from 'lucide-react';
import { LedgerEntry, PaymentType } from '../types/ledger';

interface EditEntryModalProps {
  entry: LedgerEntry;
  onSave: (updated: LedgerEntry) => void;
  onClose: () => void;
}

export function EditEntryModal({ entry, onSave, onClose }: EditEntryModalProps) {
  const [customerName, setCustomerName] = useState(entry.customerName);
  const [items, setItems] = useState(entry.items);
  const [amount, setAmount] = useState(String(entry.amount));
  const [paymentType, setPaymentType] = useState<PaymentType>(entry.paymentType);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(amount));
    if (!customerName.trim()) {
      setError('Please enter a customer name.');
      return;
    }
    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      setError('Please enter a valid rupee amount.');
      return;
    }

    onSave({
      ...entry,
      customerName: customerName.trim(),
      items: items.trim() || 'General Kirana Items',
      amount: numericAmount,
      paymentType,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-entry-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 id="edit-entry-title" className="text-base font-bold text-slate-900">
            Edit Ledger Entry
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="edit-customer" className="block text-xs font-semibold text-slate-600 mb-1.5">
              Customer Name
            </label>
            <input
              id="edit-customer"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <div>
            <label htmlFor="edit-items" className="block text-xs font-semibold text-slate-600 mb-1.5">
              Items / Notes
            </label>
            <input
              id="edit-items"
              type="text"
              value={items}
              onChange={(e) => setItems(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-amount" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Amount (₹)
              </label>
              <input
                id="edit-amount"
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600 mb-1.5">
                Payment Type
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg min-h-[42px]">
                {(['Udhaar', 'Cash'] as PaymentType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setPaymentType(type)}
                    className={`text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      paymentType === type
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
