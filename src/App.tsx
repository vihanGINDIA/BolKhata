/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { EditEntryModal } from './components/EditEntryModal';
import { LedgerFilter, LedgerTable } from './components/LedgerTable';
import { SalesTrendChart } from './components/SalesTrendChart';
import { SummaryCards } from './components/SummaryCards';
import { VoiceConsole } from './components/VoiceConsole';
import { getInitialSampleEntries } from './data/sampleEntries';
import { LedgerEntry } from './types/ledger';
import { formatINR, parseHinglishTranscript } from './utils/hinglishParser';

const STORAGE_KEY = 'bolkhata_entries_v1';

function loadEntries(): LedgerEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as LedgerEntry[];
      }
    }
  } catch {
    // Fallback to initial samples if localStorage is unavailable or corrupt
  }
  const initial = getInitialSampleEntries();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore storage write errors
  }
  return initial;
}

export default function App() {
  const [entries, setEntries] = useState<LedgerEntry[]>(loadEntries);
  const [filter, setFilter] = useState<LedgerFilter>('All');
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage write errors
    }
  }, [entries]);

  const handleResetSampleData = () => {
    const fresh = getInitialSampleEntries();
    setEntries(fresh);
    setFilter('All');
    setEditingEntry(null);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2000);
  };

  const handleProcessTranscript = (
    transcript: string
  ): { ok: boolean; kind: 'create' | 'correction'; message: string } => {
    const parsed = parseHinglishTranscript(transcript, entries);
    if (!parsed) {
      return {
        ok: false,
        kind: 'create',
        message: 'Could not read that phrase. Please include an amount or customer name.',
      };
    }

    if (parsed.kind === 'correction') {
      if (entries.length === 0) {
        return {
          ok: false,
          kind: 'correction',
          message: 'No existing entry found to update. Speak a new sale first.',
        };
      }

      let targetIndex = 0;
      if (parsed.targetCustomerHint) {
        const hintLower = parsed.targetCustomerHint.toLowerCase();
        const foundIdx = entries.findIndex((e) =>
          e.customerName.toLowerCase().includes(hintLower)
        );
        if (foundIdx !== -1) {
          targetIndex = foundIdx;
        }
      }

      const target = entries[targetIndex];
      const updatedEntry: LedgerEntry = {
        ...target,
        amount: parsed.updates.amount ?? target.amount,
        paymentType: parsed.updates.paymentType ?? target.paymentType,
        customerName: parsed.updates.customerName ?? target.customerName,
        items: parsed.updates.items ?? target.items,
        updatedAt: new Date().toISOString(),
        rawTranscript: transcript,
      };

      setEntries((prev) => prev.map((item, idx) => (idx === targetIndex ? updatedEntry : item)));

      return {
        ok: true,
        kind: 'correction',
        message: `${updatedEntry.customerName} · ${formatINR(updatedEntry.amount)} · ${updatedEntry.paymentType}`,
      };
    }

    if (parsed.amount <= 0) {
      return {
        ok: false,
        kind: 'create',
        message: 'Please mention an amount in rupees (for example: "Ramesh ji 450 udhaar").',
      };
    }

    const newEntry: LedgerEntry = {
      id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      customerName: parsed.customerName,
      items: parsed.items,
      amount: parsed.amount,
      paymentType: parsed.paymentType,
      createdAt: new Date().toISOString(),
      rawTranscript: transcript,
    };

    setEntries((prev) => [newEntry, ...prev]);

    return {
      ok: true,
      kind: 'create',
      message: `${newEntry.customerName} · ${formatINR(newEntry.amount)} · ${newEntry.paymentType}`,
    };
  };

  const handleSaveEdit = (updated: LedgerEntry) => {
    setEntries((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setEditingEntry(null);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            BolKhata
          </a>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetSampleData}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{resetDone ? 'Sample Data Reset' : 'Reset Sample Data'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <SummaryCards entries={entries} />

        <VoiceConsole entries={entries} onProcessTranscript={handleProcessTranscript} />

        <SalesTrendChart entries={entries} />

        <LedgerTable
          entries={entries}
          filter={filter}
          onFilterChange={setFilter}
          onEdit={(entry) => setEditingEntry(entry)}
          onDelete={handleDeleteEntry}
        />
      </main>

      {editingEntry && (
        <EditEntryModal
          entry={editingEntry}
          onSave={handleSaveEdit}
          onClose={() => setEditingEntry(null)}
        />
      )}
    </div>
  );
}
