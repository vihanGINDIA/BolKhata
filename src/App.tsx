/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Cloud,
  LogIn,
  LogOut,
  Mic,
  RotateCcw,
  Settings,
  Users,
} from 'lucide-react';
import { AddEntryModal } from './components/AddEntryModal';
import { AnalyticsPage } from './components/AnalyticsPage';
import { CustomersPage } from './components/CustomersPage';
import { CustomerUdhaarSummaryBar } from './components/CustomerUdhaarSummaryBar';
import { EditEntryModal } from './components/EditEntryModal';
import { LedgerFilter } from './components/LedgerTable';
import { LedgerPage } from './components/LedgerPage';
import { SettingsPage } from './components/SettingsPage';
import { SummaryCards } from './components/SummaryCards';
import {
  ProcessTranscriptOutcome,
  UndoBannerInfo,
  VoiceConsole,
} from './components/VoiceConsole';
import { getInitialSampleEntries } from './data/sampleEntries';
import { auth, googleProvider } from './firebase';
import {
  clearAllEntriesInFirestore,
  createLedgerEntry,
  deleteLedgerEntry,
  ensureUserProfile,
  generateValidEntryId,
  resetSampleEntriesInFirestore,
  seedInitialSamplesIfEmpty,
  subscribeToLedgerEntries,
  updateLedgerEntry,
} from './services/firestoreLedger';
import { AppPage, LedgerEntry, PaymentType, ShopSettings } from './types/ledger';
import {
  formatEntryTime,
  formatINR,
  parseHinglishTranscript,
} from './utils/hinglishParser';

const STORAGE_KEY = 'bolkhata_entries_v1';
const SETTINGS_KEY = 'bolkhata_settings_v1';

const NAV_ITEMS: Array<{ id: AppPage; label: string; shortLabel: string }> = [
  { id: 'counter', label: 'Counter', shortLabel: 'Counter' },
  { id: 'ledger', label: 'Khata Ledger', shortLabel: 'Ledger' },
  { id: 'customers', label: 'Customers', shortLabel: 'Customers' },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Analytics' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings' },
];

function getInitialPage(): AppPage {
  if (typeof window === 'undefined') return 'counter';
  const rawHash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    rawHash === 'counter' ||
    rawHash === 'ledger' ||
    rawHash === 'customers' ||
    rawHash === 'analytics' ||
    rawHash === 'settings'
  ) {
    return rawHash;
  }
  return 'counter';
}

interface UndoSnapshot {
  localEntriesSnapshot?: LedgerEntry[];
  cloudUserId?: string;
  createdEntryIds?: string[];
  restoredEntries?: Array<{
    id: string;
    customerName: string;
    items: string;
    amount: number;
    paymentType: PaymentType;
    rawTranscript?: string;
  }>;
}

function loadLocalEntries(): LedgerEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as LedgerEntry[];
      }
    }
  } catch {
    // Fallback to initial samples
  }
  const initial = getInitialSampleEntries();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore storage write errors
  }
  return initial;
}

function loadShopSettings(): ShopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ShopSettings>;
      return {
        shopName: typeof parsed.shopName === 'string' ? parsed.shopName : '',
        defaultLang: parsed.defaultLang === 'hi-IN' ? 'hi-IN' : 'en-IN',
      };
    }
  } catch {
    // ignore
  }
  return { shopName: '', defaultLang: 'en-IN' };
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>(getInitialPage);
  const [settings, setSettings] = useState<ShopSettings>(loadShopSettings);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [localEntries, setLocalEntries] = useState<LedgerEntry[]>(loadLocalEntries);
  const [cloudEntries, setCloudEntries] = useState<LedgerEntry[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);

  const [filter, setFilter] = useState<LedgerFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedCustomer, setHighlightedCustomer] = useState<string | null>(null);

  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoBannerInfo | null>(null);
  const [warningToast, setWarningToast] = useState<string | null>(null);

  const undoBannerTimerRef = useRef<number | null>(null);
  const warningTimerRef = useRef<number | null>(null);

  const entries = user ? cloudEntries : localEntries;

  const navigateTo = (page: AppPage) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const targetHash = `#${page}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const handleHashChange = () => {
      setActivePage(getInitialPage());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    return () => {
      if (undoBannerTimerRef.current) window.clearTimeout(undoBannerTimerRef.current);
      if (warningTimerRef.current) window.clearTimeout(warningTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage write errors
    }
  }, [settings]);

  // Persist local demo entries when signed out
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localEntries));
    } catch {
      // ignore storage write errors
    }
  }, [localEntries, user]);

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);
      setUndoSnapshot(null);
      setUndoBanner(null);
      if (!nextUser) {
        setCloudEntries([]);
        setCloudLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Attach Firestore listener only when auth is ready and user is authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    let active = true;
    let unsubscribeSnapshot: (() => void) | null = null;
    setCloudLoading(true);
    setSyncError(null);

    const initCloud = async () => {
      try {
        await ensureUserProfile(user);
        await seedInitialSamplesIfEmpty(user.uid);
        if (!active) return;

        unsubscribeSnapshot = subscribeToLedgerEntries(
          user.uid,
          (items) => {
            if (!active) return;
            setCloudEntries(items);
            setCloudLoading(false);
          },
          (err) => {
            if (!active) return;
            setCloudLoading(false);
            setSyncError(err.message);
          }
        );
      } catch (err) {
        if (!active) return;
        setCloudLoading(false);
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    };

    void initCloud();

    return () => {
      active = false;
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
      }
    };
  }, [authReady, user]);

  const showUndoBanner = (message: string, snapshot: UndoSnapshot) => {
    setUndoSnapshot(snapshot);
    setUndoBanner({ id: String(Date.now()), message });
    if (undoBannerTimerRef.current) {
      window.clearTimeout(undoBannerTimerRef.current);
    }
    undoBannerTimerRef.current = window.setTimeout(() => {
      setUndoBanner(null);
    }, 3000);
  };

  const showWarningToast = (message: string) => {
    setWarningToast(message);
    if (warningTimerRef.current) {
      window.clearTimeout(warningTimerRef.current);
    }
    warningTimerRef.current = window.setTimeout(() => {
      setWarningToast(null);
    }, 4500);
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;

    if (undoBannerTimerRef.current) {
      window.clearTimeout(undoBannerTimerRef.current);
    }
    setUndoBanner(null);

    if (undoSnapshot.cloudUserId && user && undoSnapshot.cloudUserId === user.uid) {
      const uid = undoSnapshot.cloudUserId;
      const ops: Promise<unknown>[] = [];

      if (undoSnapshot.createdEntryIds) {
        for (const id of undoSnapshot.createdEntryIds) {
          ops.push(deleteLedgerEntry(uid, id));
        }
      }
      if (undoSnapshot.restoredEntries) {
        for (const prev of undoSnapshot.restoredEntries) {
          ops.push(
            updateLedgerEntry(uid, prev.id, {
              customerName: prev.customerName,
              items: prev.items,
              amount: prev.amount,
              paymentType: prev.paymentType,
              rawTranscript: prev.rawTranscript,
            })
          );
        }
      }

      Promise.all(ops).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
    } else if (undoSnapshot.localEntriesSnapshot) {
      setLocalEntries(undoSnapshot.localEntriesSnapshot);
    }

    setUndoSnapshot(null);
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!message.includes('popup-closed-by-user')) {
        setSyncError(message);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetSampleData = async () => {
    setEditingEntry(null);
    setFilter('All');
    setSearchQuery('');
    setHighlightedCustomer(null);
    setSyncError(null);
    setUndoBanner(null);
    setUndoSnapshot(null);

    if (user) {
      try {
        await resetSampleEntriesInFirestore(user.uid);
        setResetDone(true);
        window.setTimeout(() => setResetDone(false), 2000);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    const fresh = getInitialSampleEntries();
    setLocalEntries(fresh);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2000);
  };

  const handleClearAllEntries = async () => {
    setEditingEntry(null);
    setFilter('All');
    setSearchQuery('');
    setHighlightedCustomer(null);
    setUndoBanner(null);
    setUndoSnapshot(null);

    if (user) {
      try {
        await clearAllEntriesInFirestore(user.uid);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    setLocalEntries([]);
  };

  const applyRepayment = (
    customerName: string,
    repayAmount: number,
    rawTranscript?: string
  ): { summary: string; snapshot: UndoSnapshot } => {
    const qLower = customerName.toLowerCase();
    const matchingUdhaarEntries = entries
      .filter(
        (e) =>
          e.paymentType === 'Udhaar' &&
          e.amount > 0 &&
          e.customerName.toLowerCase().includes(qLower)
      )
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const totalPending = matchingUdhaarEntries.reduce((sum, e) => sum + e.amount, 0);
    const canonicalName = matchingUdhaarEntries[0]?.customerName || customerName;

    let remainingToDeduct = repayAmount;
    const modifiedUpdates: Array<{ entry: LedgerEntry; nextAmount: number }> = [];

    for (const udhaarItem of matchingUdhaarEntries) {
      if (remainingToDeduct <= 0) break;
      const deduct = Math.min(udhaarItem.amount, remainingToDeduct);
      const nextAmount = udhaarItem.amount - deduct;
      remainingToDeduct -= deduct;
      modifiedUpdates.push({ entry: udhaarItem, nextAmount });
    }

    const actualDeducted = repayAmount - remainingToDeduct;
    const remainingAfter = Math.max(0, totalPending - actualDeducted);
    const repaymentEntryId = generateValidEntryId();
    const nowIso = new Date().toISOString();

    const repaymentNote =
      actualDeducted > 0
        ? `Udhaar Repayment (Pending left: ${formatINR(remainingAfter)})`
        : 'Udhaar Repayment Received';

    const snapshot: UndoSnapshot = user
      ? {
          cloudUserId: user.uid,
          createdEntryIds: [repaymentEntryId],
          restoredEntries: modifiedUpdates.map(({ entry }) => ({
            id: entry.id,
            customerName: entry.customerName,
            items: entry.items,
            amount: entry.amount,
            paymentType: entry.paymentType,
            rawTranscript: entry.rawTranscript,
          })),
        }
      : { localEntriesSnapshot: entries };

    if (user) {
      const ops: Promise<unknown>[] = [
        createLedgerEntry(user.uid, {
          id: repaymentEntryId,
          customerName: canonicalName,
          items: repaymentNote,
          amount: repayAmount,
          paymentType: 'Cash',
          saleDate: nowIso,
          rawTranscript,
        }),
        ...modifiedUpdates.map(({ entry, nextAmount }) =>
          updateLedgerEntry(user.uid, entry.id, {
            amount: nextAmount,
            items: nextAmount === 0 ? `${entry.items} (Settled)` : entry.items,
          })
        ),
      ];
      Promise.all(ops).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
    } else {
      const updateMap = new Map(modifiedUpdates.map((m) => [m.entry.id, m.nextAmount]));
      const repaymentEntry: LedgerEntry = {
        id: repaymentEntryId,
        customerName: canonicalName,
        items: repaymentNote,
        amount: repayAmount,
        paymentType: 'Cash',
        createdAt: nowIso,
        rawTranscript,
      };

      setLocalEntries((prev) => [
        repaymentEntry,
        ...prev.map((item) => {
          if (!updateMap.has(item.id)) return item;
          const nextAmt = updateMap.get(item.id)!;
          return {
            ...item,
            amount: nextAmt,
            items: nextAmt === 0 ? `${item.items} (Settled)` : item.items,
            updatedAt: nowIso,
          };
        }),
      ]);
    }

    const summary =
      actualDeducted > 0
        ? `${canonicalName} repaid ${formatINR(repayAmount)} · Udhaar left: ${formatINR(remainingAfter)}`
        : `${canonicalName} · ${formatINR(repayAmount)} repayment logged`;

    return { summary, snapshot };
  };

  const handleProcessTranscript = (transcript: string): ProcessTranscriptOutcome => {
    setWarningToast(null);
    const parsed = parseHinglishTranscript(transcript, entries);

    if (!parsed) {
      const msg = 'No speech or command detected. Please speak or type a sale.';
      showWarningToast(msg);
      return { ok: false, kind: 'unrecognized', message: msg };
    }

    if (parsed.kind === 'unrecognized') {
      showWarningToast(parsed.reason);
      return { ok: false, kind: 'unrecognized', message: parsed.reason };
    }

    if (parsed.kind === 'query') {
      if (parsed.customerQuery) {
        const qLower = parsed.customerQuery.toLowerCase();
        const matchingUdhaar = entries.filter(
          (e) =>
            e.paymentType === 'Udhaar' &&
            e.amount > 0 &&
            e.customerName.toLowerCase().includes(qLower)
        );
        const totalPending = matchingUdhaar.reduce((sum, e) => sum + e.amount, 0);
        const displayCustomer =
          matchingUdhaar[0]?.customerName ||
          entries.find((e) => e.customerName.toLowerCase().includes(qLower))?.customerName ||
          parsed.customerQuery;

        setFilter('Udhaar');
        setSearchQuery(displayCustomer);
        setHighlightedCustomer(displayCustomer);
        navigateTo('ledger');

        return {
          ok: true,
          kind: 'query',
          message:
            totalPending > 0
              ? `${displayCustomer} has ${formatINR(totalPending)} pending Udhaar`
              : `${displayCustomer} has ₹0 pending Udhaar`,
        };
      }

      const targetFilter = parsed.filterType ?? 'All';
      setFilter(targetFilter);
      setSearchQuery('');
      setHighlightedCustomer(null);
      navigateTo('ledger');

      return {
        ok: true,
        kind: 'query',
        message: `Showing ${targetFilter} ledger entries`,
      };
    }

    if (parsed.kind === 'correction') {
      if (entries.length === 0) {
        const msg = 'No existing entry found to update. Speak a new sale first.';
        showWarningToast(msg);
        return { ok: false, kind: 'correction', message: msg };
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
      const nextAmount = parsed.updates.amount ?? target.amount;
      const nextType = parsed.updates.paymentType ?? target.paymentType;
      const nextCustomer = parsed.updates.customerName ?? target.customerName;
      const nextItems = parsed.updates.items ?? target.items;

      const snapshot: UndoSnapshot = user
        ? {
            cloudUserId: user.uid,
            restoredEntries: [
              {
                id: target.id,
                customerName: target.customerName,
                items: target.items,
                amount: target.amount,
                paymentType: target.paymentType,
                rawTranscript: target.rawTranscript,
              },
            ],
          }
        : { localEntriesSnapshot: entries };

      if (user) {
        void updateLedgerEntry(user.uid, target.id, {
          customerName: nextCustomer,
          items: nextItems,
          amount: nextAmount,
          paymentType: nextType,
          rawTranscript: transcript,
        }).catch((err) => {
          setSyncError(err instanceof Error ? err.message : String(err));
        });
      } else {
        const updatedEntry: LedgerEntry = {
          ...target,
          amount: nextAmount,
          paymentType: nextType,
          customerName: nextCustomer,
          items: nextItems,
          updatedAt: new Date().toISOString(),
          rawTranscript: transcript,
        };
        setLocalEntries((prev) =>
          prev.map((item, idx) => (idx === targetIndex ? updatedEntry : item))
        );
      }

      const summary = `${nextCustomer} · ${formatINR(nextAmount)} · ${nextType}`;
      showUndoBanner(`Corrected: ${summary}`, snapshot);

      return {
        ok: true,
        kind: 'correction',
        message: summary,
      };
    }

    if (parsed.kind === 'repayment') {
      const qLower = parsed.customerName.toLowerCase();
      const totalPending = entries
        .filter(
          (e) =>
            e.paymentType === 'Udhaar' &&
            e.amount > 0 &&
            e.customerName.toLowerCase().includes(qLower)
        )
        .reduce((sum, e) => sum + e.amount, 0);

      const repayAmount = parsed.isFullSettlement ? totalPending : (parsed.amount ?? 0);

      if (repayAmount <= 0) {
        const msg =
          parsed.isFullSettlement && totalPending === 0
            ? `${parsed.customerName} has no pending Udhaar to settle.`
            : 'Please mention the repayment amount (e.g. "Ramesh ne 100 wapas diye").';
        showWarningToast(msg);
        return { ok: false, kind: 'unrecognized', message: msg };
      }

      const { summary, snapshot } = applyRepayment(parsed.customerName, repayAmount, transcript);
      showUndoBanner(`Repayment: ${summary}`, snapshot);

      return {
        ok: true,
        kind: 'repayment',
        message: summary,
      };
    }

    // Create new entry (defaults to Cash if unspecified)
    const entryId = generateValidEntryId();
    const nowIso = new Date().toISOString();

    const snapshot: UndoSnapshot = user
      ? { cloudUserId: user.uid, createdEntryIds: [entryId] }
      : { localEntriesSnapshot: entries };

    if (user) {
      void createLedgerEntry(user.uid, {
        id: entryId,
        customerName: parsed.customerName,
        items: parsed.items,
        amount: parsed.amount,
        paymentType: parsed.paymentType,
        saleDate: nowIso,
        rawTranscript: transcript,
      }).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
    } else {
      const newEntry: LedgerEntry = {
        id: entryId,
        customerName: parsed.customerName,
        items: parsed.items,
        amount: parsed.amount,
        paymentType: parsed.paymentType,
        createdAt: nowIso,
        rawTranscript: transcript,
      };
      setLocalEntries((prev) => [newEntry, ...prev]);
    }

    const summary = `${parsed.customerName} · ${formatINR(parsed.amount)} · ${parsed.paymentType}`;
    showUndoBanner(`Logged: ${summary}`, snapshot);

    return {
      ok: true,
      kind: 'create',
      message: summary,
    };
  };

  const handleAddManualEntry = (data: {
    customerName: string;
    items: string;
    amount: number;
    paymentType: PaymentType;
  }) => {
    setShowAddModal(false);
    const entryId = generateValidEntryId();
    const nowIso = new Date().toISOString();

    if (user) {
      void createLedgerEntry(user.uid, {
        id: entryId,
        customerName: data.customerName,
        items: data.items,
        amount: data.amount,
        paymentType: data.paymentType,
        saleDate: nowIso,
      }).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
      return;
    }

    const newEntry: LedgerEntry = {
      id: entryId,
      customerName: data.customerName,
      items: data.items,
      amount: data.amount,
      paymentType: data.paymentType,
      createdAt: nowIso,
    };
    setLocalEntries((prev) => [newEntry, ...prev]);
  };

  const handleSaveEdit = (updated: LedgerEntry) => {
    setEditingEntry(null);
    if (user) {
      void updateLedgerEntry(user.uid, updated.id, {
        customerName: updated.customerName,
        items: updated.items,
        amount: updated.amount,
        paymentType: updated.paymentType,
      }).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
      return;
    }

    setLocalEntries((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleDeleteEntry = (id: string) => {
    if (user) {
      void deleteLedgerEntry(user.uid, id).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
      return;
    }

    setLocalEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSelectCustomerSummary = (customerName: string) => {
    if (!customerName) {
      setSearchQuery('');
      setHighlightedCustomer(null);
      setFilter('All');
      return;
    }
    setFilter('Udhaar');
    setSearchQuery(customerName);
    setHighlightedCustomer(customerName);
    navigateTo('ledger');
  };

  const handleSummaryCardNavigate = (nextFilter: 'All' | PaymentType) => {
    setFilter(nextFilter);
    setSearchQuery('');
    setHighlightedCustomer(null);
    navigateTo('ledger');
  };

  const renderMobileNavIcon = (id: AppPage) => {
    switch (id) {
      case 'counter':
        return <Mic className="w-5 h-5" />;
      case 'ledger':
        return <BookOpen className="w-5 h-5" />;
      case 'customers':
        return <Users className="w-5 h-5" />;
      case 'analytics':
        return <BarChart3 className="w-5 h-5" />;
      case 'settings':
        return <Settings className="w-5 h-5" />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-20 md:pb-0">
      {/* Top Bar (3-zone contract: Wordmark — 5 nav tabs — Primary action) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <a
            href="#counter"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('counter');
            }}
            className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            BolKhata
          </a>

          <nav
            aria-label="Primary pages"
            className="hidden md:flex items-center gap-1 lg:gap-2"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3 py-2 min-h-[40px] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-teal-800 bg-teal-50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {authReady &&
              (user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authBusy}
                  title="Sign out"
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-500" />
                  <span className="max-w-[96px] truncate">
                    {user.displayName?.split(' ')[0] || 'Account'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {authBusy ? 'Signing in...' : 'Sign in'}
                  </span>
                </button>
              ))}

            <button
              type="button"
              onClick={handleResetSampleData}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {resetDone ? 'Sample Data Reset' : 'Reset Sample Data'}
              </span>
              <span className="sm:hidden">{resetDone ? 'Reset' : 'Reset Demo'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Cloud Sync Banner (dismissible / clean when signed out on counter/ledger) */}
        {authReady && !user && activePage === 'counter' && (
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600">
              <Cloud className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                Using local demo storage. Sign in with Google to save your khata entries in Firebase Firestore.
              </span>
            </div>
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authBusy}
              className="self-start sm:self-auto px-3.5 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authBusy ? 'Connecting...' : 'Sync with Google'}
            </button>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs sm:text-sm text-rose-800"
          >
            {syncError.includes('Quota exceeded')
              ? 'Firestore daily free-tier quota exceeded. Your quota resets tomorrow.'
              : `Firebase sync error: ${syncError}`}
          </div>
        )}

        {/* Loading state for authenticated initial Firestore load */}
        {user && cloudLoading ? (
          <section
            aria-label="Loading khata data"
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
          >
            <div className="h-5 w-40 bg-slate-100 rounded animate-pulse" />
            <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
          </section>
        ) : (
          <>
            {activePage === 'counter' && (
              <div className="space-y-6">
                <SummaryCards entries={entries} onNavigateFilter={handleSummaryCardNavigate} />

                <VoiceConsole
                  entries={entries}
                  onProcessTranscript={handleProcessTranscript}
                  undoBanner={undoBanner}
                  onUndo={handleUndo}
                  warningToast={warningToast}
                  onDismissWarning={() => setWarningToast(null)}
                  defaultLang={settings.defaultLang}
                />

                <CustomerUdhaarSummaryBar
                  entries={entries}
                  activeCustomerFilter={highlightedCustomer || ''}
                  onSelectCustomer={handleSelectCustomerSummary}
                  shopName={settings.shopName}
                />

                {/* Compact Recent Activity Preview */}
                <section
                  aria-label="Recent transactions"
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900">
                        Recent Activity
                      </h2>
                      <p className="text-xs text-slate-500">
                        Latest {Math.min(entries.length, 4)} entries · Open full ledger to search or export
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('ledger')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>View All ({entries.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {entries.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      No entries logged yet. Tap the microphone above to record your first sale.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {entries.slice(0, 4).map((entry) => (
                        <div
                          key={entry.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {entry.customerName}
                            </p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {entry.items} · {formatEntryTime(entry.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p
                                className={`font-mono tabular-nums text-sm font-bold ${
                                  entry.paymentType === 'Udhaar'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {formatINR(entry.amount)}
                              </p>
                              <p
                                className={`text-[11px] font-semibold ${
                                  entry.paymentType === 'Udhaar'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {entry.paymentType}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingEntry(entry)}
                              className="px-2.5 py-1.5 min-h-[34px] rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activePage === 'ledger' && (
              <LedgerPage
                entries={entries}
                filter={filter}
                onFilterChange={(nextFilter) => {
                  setFilter(nextFilter);
                  if (nextFilter === 'All') {
                    setHighlightedCustomer(null);
                  }
                }}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                highlightedCustomer={highlightedCustomer}
                onClearHighlight={() => {
                  setHighlightedCustomer(null);
                  setSearchQuery('');
                  setFilter('All');
                }}
                onOpenAddModal={() => setShowAddModal(true)}
                onEdit={(entry) => setEditingEntry(entry)}
                onDelete={handleDeleteEntry}
                shopName={settings.shopName}
              />
            )}

            {activePage === 'customers' && (
              <CustomersPage
                entries={entries}
                shopName={settings.shopName}
                onRecordRepayment={(customerName, amount) => {
                  const { summary, snapshot } = applyRepayment(customerName, amount);
                  showUndoBanner(`Repayment: ${summary}`, snapshot);
                }}
                onOpenInLedger={(customerName) => {
                  setFilter('All');
                  setSearchQuery(customerName);
                  setHighlightedCustomer(customerName);
                  navigateTo('ledger');
                }}
              />
            )}

            {activePage === 'analytics' && <AnalyticsPage entries={entries} />}

            {activePage === 'settings' && (
              <SettingsPage
                settings={settings}
                onUpdateSettings={setSettings}
                entries={entries}
                user={user}
                authBusy={authBusy}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onResetSampleData={handleResetSampleData}
                onClearAllEntries={handleClearAllEntries}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (<= 15% mobile viewport height) */}
      <nav
        aria-label="Mobile page navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {renderMobileNavIcon(item.id)}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {editingEntry && (
        <EditEntryModal
          entry={editingEntry}
          onSave={handleSaveEdit}
          onClose={() => setEditingEntry(null)}
        />
      )}

      {showAddModal && (
        <AddEntryModal
          onAdd={handleAddManualEntry}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
}
