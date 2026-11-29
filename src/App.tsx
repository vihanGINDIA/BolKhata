/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Cloud,
  Globe,
  LogIn,
  LogOut,
  Mic,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import { AddEntryModal } from './components/AddEntryModal';
import { AnalyticsPage } from './components/AnalyticsPage';
import { AuthModal } from './components/AuthModal';
import {
  AppUserSession,
  saveMetricsInRealtimeDb,
  saveUserSettingsInRealtimeDb,
} from './services/realtimeDbAuth';
import { CustomersPage } from './components/CustomersPage';
import { CustomerUdhaarSummaryBar } from './components/CustomerUdhaarSummaryBar';
import { EditEntryModal } from './components/EditEntryModal';
import { GetStartedModal } from './components/GetStartedModal';
import { LedgerFilter } from './components/LedgerTable';
import { LedgerPage } from './components/LedgerPage';
import { SettingsPage } from './components/SettingsPage';
import { SummaryCards } from './components/SummaryCards';
import { UnnamedRepaymentModal } from './components/UnnamedRepaymentModal';
import {
  ProcessTranscriptOutcome,
  PendingVoiceCommand,
  UndoBannerInfo,
  VoiceConsole,
} from './components/VoiceConsole';
import { getInitialSampleEntries } from './data/sampleEntries';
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
import {
  AppLanguage,
  AppPage,
  AppTheme,
  LedgerEntry,
  PaymentType,
  ShopSettings,
  UnnamedRepaymentConflict,
} from './types/ledger';
import {
  formatEntryTime,
  formatINR,
  groupPendingUdhaarByCustomer,
  parseHinglishTranscript,
} from './utils/hinglishParser';
import { APP_THEMES, SHOP_NICHES, SUPPORTED_LANGUAGES, t } from './utils/languages';

const STORAGE_KEY = 'bolkhata_entries_v1';
const SETTINGS_KEY = 'bolkhata_settings_v1';
const GOOGLE_USER_KEY = 'bolkhata_google_user_v1';

const NAV_ITEMS: Array<{ id: AppPage; labelKey: string; defaultLabel: string }> = [
  { id: 'counter', labelKey: 'counter', defaultLabel: 'काउंटर' },
  { id: 'ledger', labelKey: 'ledger', defaultLabel: 'खाता बही' },
  { id: 'customers', labelKey: 'customers', defaultLabel: 'ग्राहक' },
  { id: 'analytics', labelKey: 'analytics', defaultLabel: 'आंकड़े' },
  { id: 'settings', labelKey: 'settings', defaultLabel: 'सेटिंग्स' },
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
    // fallback
  }
  const initial = getInitialSampleEntries();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function loadShopSettings(): ShopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ShopSettings>;
      return {
        shopName: typeof parsed.shopName === 'string' && parsed.shopName ? parsed.shopName : 'श्री गणेश किराना स्टोर',
        ownerName: typeof parsed.ownerName === 'string' && parsed.ownerName ? parsed.ownerName : 'रमेश कुमार',
        shopNiche: parsed.shopNiche || 'kirana',
        theme: parsed.theme || 'saffron',
        language: parsed.language || 'hi',
        defaultLang: parsed.defaultLang || 'hi-IN',
        isOnboarded: Boolean(parsed.isOnboarded),
      };
    }
  } catch {
    // ignore
  }
  return {
    shopName: 'श्री गणेश किराना स्टोर',
    ownerName: 'रमेश कुमार',
    shopNiche: 'kirana',
    theme: 'saffron',
    language: 'hi',
    defaultLang: 'hi-IN',
    isOnboarded: true,
  };
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>(getInitialPage);
  const [settings, setSettings] = useState<ShopSettings>(loadShopSettings);

  const [user, setUser] = useState<User | null>(() => {
    try {
      const savedUser = localStorage.getItem(GOOGLE_USER_KEY);
      if (savedUser) {
        return JSON.parse(savedUser) as User;
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [localEntries, setLocalEntries] = useState<LedgerEntry[]>(loadLocalEntries);
  const [cloudEntries, setCloudEntries] = useState<LedgerEntry[]>([]);
  const [pendingVoiceEntries, setPendingVoiceEntries] = useState<PendingVoiceCommand[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);

  const [filter, setFilter] = useState<LedgerFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedCustomer, setHighlightedCustomer] = useState<string | null>(null);

  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showGetStarted, setShowGetStarted] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'login' | 'signup'>('login');
  const [isRestrictedPrompt, setIsRestrictedPrompt] = useState(false);
  const [restrictedFeatureName, setRestrictedFeatureName] = useState('');
  const [testVoiceCount, setTestVoiceCount] = useState(0);
  const [repaymentConflict, setRepaymentConflict] = useState<UnnamedRepaymentConflict | null>(null);

  const [syncError, setSyncError] = useState<string | null>(null);

  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoBannerInfo | null>(null);
  const [warningToast, setWarningToast] = useState<string | null>(null);

  const undoBannerTimerRef = useRef<number | null>(null);
  const warningTimerRef = useRef<number | null>(null);

  const isTestMode = !user || user.uid.startsWith('local-');
  const entries = (!isTestMode && cloudEntries.length > 0) ? cloudEntries : localEntries;

  const currentTheme = APP_THEMES.find((th) => th.id === (settings.theme || 'saffron')) || APP_THEMES[0];
  const currentNiche = SHOP_NICHES.find((n) => n.id === (settings.shopNiche || 'kirana')) || SHOP_NICHES[0];
  const currentLang = settings.language || 'hi';
  const isHindi = currentLang === 'hi';
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === currentLang);
  const isCompactLang = langMeta?.isCompactFont ?? false;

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
      // ignore
    }
  }, [settings]);

  // Persist local demo entries & sync metrics
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localEntries));
    } catch {
      // ignore
    }
  }, [localEntries]);

  // Compute live total udhaar, total cash, total entries metrics
  const totalUdhaar = entries
    .filter((e) => e.paymentType === 'Udhaar')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalCash = entries
    .filter((e) => e.paymentType === 'Cash')
    .reduce((sum, e) => sum + e.amount, 0);
  const pendingCustomers = groupPendingUdhaarByCustomer(entries);

  // Auto-sync metrics to Realtime DB when user is authenticated or localStorage in test mode
  useEffect(() => {
    const metricsPayload = {
      totalUdhaar,
      totalCash,
      totalEntries: entries.length,
      pendingCustomersCount: pendingCustomers.length,
      lastUpdated: new Date().toISOString(),
    };

    if (user && !user.uid.startsWith('local-')) {
      void saveMetricsInRealtimeDb(user.uid, metricsPayload).catch(() => {
        // non-fatal background sync
      });
    } else {
      try {
        localStorage.setItem('bolkhata_metrics_v1', JSON.stringify(metricsPayload));
      } catch {
        // ignore
      }
    }
  }, [entries, user, totalUdhaar, totalCash, pendingCustomers.length]);

  // Check saved session on load
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem(GOOGLE_USER_KEY);
      if (savedUser) {
        setUser(JSON.parse(savedUser) as User);
      }
    } catch {
      // ignore
    }
    setAuthReady(true);
  }, []);

  // Attach Realtime DB listener only when authenticated
  useEffect(() => {
    if (!authReady || !user || !user.uid || user.uid.startsWith('local-')) return;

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
            console.warn('Realtime DB subscription fallback to local:', err.message);
          }
        );
      } catch (err) {
        if (!active) return;
        setCloudLoading(false);
        console.warn('Realtime DB init fallback to local:', err);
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
    }, 4000);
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

  // Open Auth Modal (replaces old Google-only sign-in)
  const handleSignIn = () => {
    setAuthModalInitialTab('login');
    setIsRestrictedPrompt(false);
    setRestrictedFeatureName('');
    setShowAuthModal(true);
  };

  // Gate function: if not signed in, show auth prompt instead of doing the action
  const requireAuth = (featureName: string): boolean => {
    if (!isTestMode) return true; // authenticated – allow
    // In test mode: allow limited testing (e.g. 3 voice entries) then prompt
    setAuthModalInitialTab('login');
    setIsRestrictedPrompt(true);
    setRestrictedFeatureName(featureName);
    setShowAuthModal(true);
    return false;
  };

  // Called when AuthModal succeeds (authenticated via Realtime DB)
  const handleAuthSuccess = (session: AppUserSession) => {
    const userObj = {
      uid: session.userKey,
      displayName: session.displayName,
      email: session.email,
    } as unknown as User;

    setUser(userObj);
    setSyncError(null);

    // If existing user has saved settings in database, load them
    if (session.settings) {
      setSettings(session.settings);
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(session.settings));
      } catch {
        // ignore
      }
    }

    try {
      localStorage.setItem(
        GOOGLE_USER_KEY,
        JSON.stringify({ uid: session.userKey, displayName: session.displayName, email: session.email })
      );
    } catch {
      // ignore
    }

    showWarningToast(
      isHindi
        ? `✅ ${session.displayName || session.email} से जुड़ गए! सारा डेटा Firebase Realtime DB में सुरक्षित रहेगा।`
        : `✅ Connected as ${session.displayName || session.email}! Data will sync to Firebase Realtime DB.`
    );

    // If it's a new user signing up, show the setup store interface!
    // If it's an existing user logging in, do NOT show setup store interface.
    if (session.isNewUser) {
      setShowGetStarted(true);
    } else {
      setShowGetStarted(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      localStorage.removeItem(GOOGLE_USER_KEY);
      setUser(null);
      setCloudEntries([]);
    } catch {
      // ignore
    } finally {
      setAuthBusy(false);
    }
  };

  // Reset sample entries (accessed from Settings or Get Started)
  const handleResetSampleData = async () => {
    setEditingEntry(null);
    setFilter('All');
    setSearchQuery('');
    setHighlightedCustomer(null);
    setSyncError(null);
    setUndoBanner(null);
    setUndoSnapshot(null);

    const fresh = getInitialSampleEntries();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    setLocalEntries([...fresh]);

    if (user && !user.uid.startsWith('local-')) {
      try {
        await resetSampleEntriesInFirestore(user.uid);
      } catch (err) {
        console.warn('Realtime DB reset fallback to local:', err);
      }
    }

    showWarningToast(isHindi ? 'नमूना डेटा रीसेट हुआ! 5 नई प्रविष्टियां तैयार हैं।' : 'Sample data reset! 5 demo entries loaded.');
  };

  const handleClearAllEntries = async () => {
    setEditingEntry(null);
    setFilter('All');
    setSearchQuery('');
    setHighlightedCustomer(null);
    setUndoBanner(null);
    setUndoSnapshot(null);

    setLocalEntries([]);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    } catch {
      // ignore
    }

    if (user && !user.uid.startsWith('local-')) {
      try {
        await clearAllEntriesInFirestore(user.uid);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    }
    showWarningToast(isHindi ? 'खाते का सारा डेटा शून्य (0) कर दिया गया है।' : 'All entries cleared to zero.');
  };

  // Called when Get Started finishes
  const handleSaveGetStartedSettings = async (
    nextSettings: ShopSettings,
    initialDataChoice: 'zero' | 'sample' | 'keep'
  ) => {
    setSettings(nextSettings);

    // Save settings locally
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSettings));
    } catch {
      // ignore
    }

    // Save settings to Firebase Realtime DB for registered user
    if (user && !user.uid.startsWith('local-')) {
      try {
        await saveUserSettingsInRealtimeDb(user.uid, nextSettings);
      } catch (err) {
        console.warn('Failed to sync settings to Realtime DB:', err);
      }
    }

    if (initialDataChoice === 'zero') {
      await handleClearAllEntries();
      showWarningToast(isHindi ? 'खाता शून्य (0) से तैयार है! अब अपनी दुकान का नया हिसाब लिखें।' : 'Ledger initialized to zero - ready for your customers!');
    } else if (initialDataChoice === 'sample') {
      await handleResetSampleData();
    }
  };

  /**
   * Apply Repayment / Return:
   * When someone returns money (e.g. "Ramesh, ₹400, वापस कर दिए"),
   * this removes/settles the credit that was already assigned to Ramesh,
   * logs the Cash repayment receipt, and updates account balance.
   */
  const applyRepayment = (
    customerName: string,
    repayAmount: number,
    rawTranscript?: string
  ): { summary: string; snapshot: UndoSnapshot } => {
    const qLower = customerName.toLowerCase().trim();
    const tokens = qLower
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !/^(ji|bhai|bhaiya|didi|shri|mr|mrs|ne|se|ko)$/i.test(w));

    const matchingUdhaarEntries = entries
      .filter((e) => {
        if (e.paymentType !== 'Udhaar' || e.amount <= 0) return false;
        const nameLower = e.customerName.toLowerCase();
        if (nameLower.includes(qLower) || qLower.includes(nameLower)) return true;
        return tokens.some((t) => nameLower.includes(t));
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const totalPending = matchingUdhaarEntries.reduce((sum, e) => sum + e.amount, 0);
    const canonicalName = matchingUdhaarEntries[0]?.customerName || customerName;

    let remainingToDeduct = repayAmount;
    const modifiedUpdates: Array<{ entry: LedgerEntry; nextAmount: number; isSettled: boolean }> = [];

    for (const udhaarItem of matchingUdhaarEntries) {
      if (remainingToDeduct <= 0) break;
      const deduct = Math.min(udhaarItem.amount, remainingToDeduct);
      const nextAmount = udhaarItem.amount - deduct;
      remainingToDeduct -= deduct;
      modifiedUpdates.push({
        entry: udhaarItem,
        nextAmount,
        isSettled: nextAmount === 0,
      });
    }

    const actualDeducted = repayAmount - remainingToDeduct;
    const remainingAfter = Math.max(0, totalPending - actualDeducted);
    const repaymentEntryId = generateValidEntryId();
    const nowIso = new Date().toISOString();

    const repaymentNote =
      remainingAfter === 0
        ? 'उधारी चुकता (Udhaar Cleared)'
        : `उधारी वापसी (बाकी: ${formatINR(remainingAfter)})`;

    const snapshot: UndoSnapshot = user && !user.uid.startsWith('local-')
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

    if (user && !user.uid.startsWith('local-')) {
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
        ...modifiedUpdates.map(({ entry, nextAmount, isSettled }) =>
          updateLedgerEntry(user.uid, entry.id, {
            amount: nextAmount,
            items: isSettled ? `${entry.items} (Settled)` : entry.items,
          })
        ),
      ];
      Promise.all(ops).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
    } else {
      const updateMap = new Map(modifiedUpdates.map((m) => [m.entry.id, m]));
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
          const mod = updateMap.get(item.id);
          if (!mod) return item;
          return {
            ...item,
            amount: mod.nextAmount,
            items: mod.isSettled ? `${item.items} (Settled)` : item.items,
            updatedAt: nowIso,
          };
        }),
      ]);
    }

    const summary =
      remainingAfter === 0
        ? `${canonicalName} ने ${formatINR(repayAmount)} लौटाए · उधारी खाता चुकता!`
        : `${canonicalName} ने ${formatINR(repayAmount)} लौटाए · बाकी उधारी: ${formatINR(remainingAfter)}`;

    return { summary, snapshot };
  };

  const handleProcessTranscript = (transcript: string, confirmed = false): ProcessTranscriptOutcome => {
    setWarningToast(null);
    const parsed = parseHinglishTranscript(transcript, entries);

    if (!parsed) {
      const msg = isHindi ? 'कोई आवाज या कमांड नहीं मिली। कृपया पुनः बोलें।' : 'No speech or command detected. Please speak or type a sale.';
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
              ? `${displayCustomer} पर ${formatINR(totalPending)} का उधार बाकी है`
              : `${displayCustomer} पर ₹0 उधार बाकी है (खाता चुकता)`,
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
        message: `${targetFilter} खाता प्रविष्टियां दिखाई जा रही हैं`,
      };
    }

    if (!confirmed && (parsed.kind === 'create' || parsed.kind === 'repayment' || parsed.kind === 'correction')) {
      const pendingCommand: PendingVoiceCommand = {
        id: generateValidEntryId(),
        title: parsed.kind === 'create'
          ? `${parsed.customerName} · ${formatINR(parsed.amount)}`
          : parsed.kind === 'repayment'
          ? parsed.amount === null && !parsed.isFullSettlement
            ? 'Open Repayment Window'
            : `${parsed.customerName || 'Repayment'} · ${parsed.amount === null ? 'Full balance' : formatINR(parsed.amount)}`
            : 'Correction',
        detail: parsed.kind === 'create'
          ? `${parsed.items} · ${parsed.paymentType}`
          : parsed.kind === 'repayment'
            ? parsed.amount === null && !parsed.isFullSettlement
              ? 'Choose a customer and enter the amount returned'
              : 'Money returned / udhaar repayment'
            : parsed.summary,
        transcript,
      };
      setPendingVoiceEntries((prev) => [...prev, pendingCommand]);
      return { ok: true, kind: 'pending', message: `Waiting for confirmation: ${pendingCommand.title}` };
    }

    if (parsed.kind === 'correction') {
      if (entries.length === 0) {
        const msg = isHindi ? 'सुधारने के लिए कोई पुरानी प्रविष्टि नहीं मिली।' : 'No existing entry found to update.';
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

      const snapshot: UndoSnapshot = user && !user.uid.startsWith('local-')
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

      if (user && !user.uid.startsWith('local-')) {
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
      showUndoBanner(`बदलाव किया: ${summary}`, snapshot);

      return {
        ok: true,
        kind: 'correction',
        message: summary,
      };
    }

    // 3. Repayment / Settlement Action
    if (parsed.kind === 'repayment') {
      const targetAmt = parsed.amount ?? 0;
      const hasCustomerName = Boolean(parsed.customerName && parsed.customerName.trim());

      // Named repayment: "Ramesh, ₹400, वापस कर दिए" / "Ramesh 400 lauta diye"
      if (hasCustomerName) {
        const qLower = parsed.customerName.toLowerCase().trim();
        const tokens = qLower
          .split(/\s+/)
          .filter((w) => w.length >= 2 && !/^(ji|bhai|bhaiya|didi|shri|mr|mrs|ne|se|ko)$/i.test(w));

        const matchingEntries = entries.filter((e) => {
          if (e.paymentType !== 'Udhaar' || e.amount <= 0) return false;
          const nameLower = e.customerName.toLowerCase();
          if (nameLower.includes(qLower) || qLower.includes(nameLower)) return true;
          return tokens.some((t) => nameLower.includes(t));
        });

        const totalPending = matchingEntries.reduce((sum, e) => sum + e.amount, 0);

        const repayAmount = parsed.isFullSettlement ? totalPending : targetAmt;

        if (repayAmount <= 0) {
          const msg =
            parsed.isFullSettlement && totalPending === 0
              ? `${parsed.customerName} पर कोई उधार बाकी नहीं है।`
              : 'कृपया वापसी की राशि बताएं (उदा. "रमेश, ₹400, वापस कर दिए")।';
          showWarningToast(msg);
          return { ok: false, kind: 'unrecognized', message: msg };
        }

        const { summary, snapshot } = applyRepayment(parsed.customerName, repayAmount, transcript);
        showUndoBanner(`उधारी वापसी: ${summary}`, snapshot);

        return {
          ok: true,
          kind: 'repayment',
          message: summary,
        };
      }

      // Unnamed repayment: "₹400 have been returned" / "400 वापस कर दिए"
      const pendingCustomers = groupPendingUdhaarByCustomer(entries);
      const exactMatches = pendingCustomers.filter((c) => c.totalPending === targetAmt);

      if (exactMatches.length === 1) {
        // Exactly 1 customer has ₹400 credit: auto-resolve and remove credit!
        const matchedName = exactMatches[0].customerName;
        const { summary, snapshot } = applyRepayment(matchedName, targetAmt, transcript);
        const resolvedMsg = `स्वतः पहचान: ${matchedName} पर ${formatINR(targetAmt)} उधार था, चुकता कर दिया गया!`;
        showUndoBanner(resolvedMsg, snapshot);

        return {
          ok: true,
          kind: 'repayment',
          message: resolvedMsg,
        };
      }

      if (exactMatches.length > 1) {
        // Conflict! Multiple customers owe ₹400
        setRepaymentConflict({
          amount: targetAmt,
          matchingCustomers: exactMatches,
          allPendingCustomers: pendingCustomers,
          rawTranscript: transcript,
        });
        const conflictMsg = `${formatINR(targetAmt)} का उधार एक से अधिक ग्राहकों पर है। कृपया ग्राहक चुनें।`;
        showWarningToast(conflictMsg);

        return {
          ok: true,
          kind: 'repayment',
          message: conflictMsg,
        };
      }

      // Check single entry match
      const singleEntryMatches = entries.filter(
        (e) => e.paymentType === 'Udhaar' && e.amount === targetAmt
      );
      const distinctNames = Array.from(new Set(singleEntryMatches.map((e) => e.customerName)));

      if (distinctNames.length === 1) {
        const matchedName = distinctNames[0];
        const { summary, snapshot } = applyRepayment(matchedName, targetAmt, transcript);
        const resolvedMsg = `स्वतः पहचान: ${matchedName} की ${formatINR(targetAmt)} उधारी चुकता की गई!`;
        showUndoBanner(resolvedMsg, snapshot);

        return {
          ok: true,
          kind: 'repayment',
          message: resolvedMsg,
        };
      }

      // No match: trigger dialog prompt
      setRepaymentConflict({
        amount: targetAmt,
        matchingCustomers: [],
        allPendingCustomers: pendingCustomers,
        rawTranscript: transcript,
      });

      const notFoundMsg = `${formatINR(targetAmt)} वापसी प्राप्त हुई। कृपया चुनें किस ग्राहक ने यह पैसे लौटाए।`;
      showWarningToast(notFoundMsg);

      return {
        ok: false,
        kind: 'unrecognized',
        message: notFoundMsg,
      };
    }

    // 4. Save the accepted new entry.
    const entryId = generateValidEntryId();
    const nowIso = new Date().toISOString();
    const newEntry: LedgerEntry = {
      id: entryId,
      customerName: parsed.customerName,
      items: parsed.items,
      amount: parsed.amount,
      paymentType: parsed.paymentType,
      createdAt: nowIso,
      rawTranscript: transcript,
    };
    const snapshot: UndoSnapshot = user && !user.uid.startsWith('local-')
      ? { cloudUserId: user.uid, createdEntryIds: [entryId] }
      : { localEntriesSnapshot: entries };
    if (user && !user.uid.startsWith('local-')) {
      void createLedgerEntry(user.uid, {
        id: entryId,
        customerName: parsed.customerName,
        items: parsed.items,
        amount: parsed.amount,
        paymentType: parsed.paymentType,
        saleDate: nowIso,
        rawTranscript: transcript,
      }).catch((err) => setSyncError(err instanceof Error ? err.message : String(err)));
    } else {
      setLocalEntries((prev) => [newEntry, ...prev]);
    }
    const summary = `${parsed.customerName} · ${formatINR(parsed.amount)} · ${parsed.paymentType}`;
    showUndoBanner(`दर्ज हुआ: ${summary}`, snapshot);
    return {
      ok: true,
      kind: 'create',
      message: summary,
    };
  };

  const handleAcceptPendingVoiceEntry = (id: string) => {
    const command = pendingVoiceEntries.find((item) => item.id === id);
    if (!command) return;
    setPendingVoiceEntries((prev) => prev.filter((item) => item.id !== id));
    handleProcessTranscript(command.transcript, true);
  };

  const handleDeclinePendingVoiceEntry = (id: string) => {
    setPendingVoiceEntries((prev) => prev.filter((item) => item.id !== id));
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

    if (user && !user.uid.startsWith('local-')) {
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
    if (user && !user.uid.startsWith('local-')) {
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
    if (user && !user.uid.startsWith('local-')) {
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

  const handleLanguageSwitch = (nextLang: AppLanguage) => {
    const nextMeta = SUPPORTED_LANGUAGES.find((l) => l.code === nextLang);
    setSettings((prev) => ({
      ...prev,
      language: nextLang,
      defaultLang: nextMeta?.speechCode || 'hi-IN',
    }));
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
    <div className={`min-h-screen flex flex-col pb-20 md:pb-0 transition-colors ${currentTheme.id === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'} ${isCompactLang ? 'text-xs sm:text-sm' : ''}`}>
      {/* Top Header Bar (Cleaned: NO visible reset button in header) */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${currentTheme.id === 'dark' ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
          {/* Logo & Shop Pill */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="#counter"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('counter');
              }}
              className="font-display text-xl font-extrabold tracking-tight flex items-center gap-2"
            >
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-base shadow-xs"
                style={{ backgroundColor: currentTheme.colorHex }}
              >
                🎙️
              </span>
              <span className={currentTheme.id === 'dark' ? 'text-white' : 'text-slate-900'}>
                {t('app_name', currentLang)}
              </span>
            </a>

            {/* Shop Profile Pill */}
            <button
              type="button"
              onClick={() => setShowGetStarted(true)}
              title={t('change_shop_tooltip', currentLang)}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer shrink-0"
              style={{
                borderColor: `${currentTheme.colorHex}40`,
                backgroundColor: `${currentTheme.colorHex}15`,
                color: currentTheme.id === 'dark' ? '#f8fafc' : currentTheme.colorHex,
              }}
            >
              <span>{currentNiche.icon}</span>
              <span className="max-w-[170px] truncate">{settings.shopName || t('setup_shop', currentLang)}</span>
            </button>
          </div>

          {/* Desktop Navigation */}
          <nav aria-label="Primary pages" className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3 py-2 min-h-[40px] text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? currentTheme.navActive
                      : currentTheme.id === 'dark'
                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {t(item.labelKey, currentLang) || item.defaultLabel}
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster (NO visible Reset button here) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Full Regional Language Selector Dropdown (10 Indian Languages) */}
            <div className="relative inline-flex items-center shrink-0">
              <Globe className="w-3.5 h-3.5 text-amber-700 absolute left-2.5 pointer-events-none" />
              <select
                value={currentLang}
                onChange={(e) => handleLanguageSwitch(e.target.value as AppLanguage)}
                title={t('lang_title', currentLang)}
                className="appearance-none pl-7 pr-6 py-1.5 min-h-[38px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer focus:outline-none focus:ring-1 focus:ring-amber-500 shadow-2xs"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.flag} {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
              </select>
            </div>

            {/* Get Started / Setup Shop Button (Shown only if NOT yet onboarded / set up) */}
            {(!settings.isOnboarded || !user) && (
              <button
                type="button"
                onClick={() => setShowGetStarted(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-amber-300 bg-amber-50/90 text-amber-950 text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                <span>{t('setup_shop', currentLang)}</span>
              </button>
            )}

            {/* Auth Button */}
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                title={user.email || 'Google Account'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <div className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {user.displayName?.charAt(0) || 'G'}
                </div>
                <span className="max-w-[85px] truncate">
                  {user.displayName?.split(' ')[0] || t('sign_in', currentLang)}
                </span>
                <LogOut className="w-3 h-3 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? t('connecting', currentLang) : t('sign_in', currentLang)}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Test Mode Banner */}
        {isTestMode && (
          <div
            role="status"
            className="bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud className="w-5 h-5 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-blue-900">
                  {t('test_mode_badge', currentLang)}
                </p>
                <p className="text-xs text-blue-700 mt-0.5">
                  {t('test_mode_notice', currentLang)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              {t('sign_in', currentLang)}
            </button>
          </div>
        )}

        {/* Sync Error Banner (non-domain errors) */}
        {syncError && !syncError.includes('auth/unauthorized-domain') && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-xs"
          >
            <p className="text-sm font-medium text-red-800">{syncError}</p>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Loading State */}
        {user && cloudLoading ? (
          <section
            aria-label="Loading khata data"
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
          >
            <div className="h-5 w-40 bg-slate-100 rounded animate-pulse" />
            <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
          </section>
        ) : (
          <>
            {activePage === 'counter' && (
              <div className="space-y-6">
                <SummaryCards entries={entries} onNavigateFilter={handleSummaryCardNavigate} lang={currentLang} />

                <VoiceConsole
                  entries={entries}
                  onProcessTranscript={handleProcessTranscript}
                  pendingEntries={pendingVoiceEntries}
                  onAcceptPending={handleAcceptPendingVoiceEntry}
                  onDeclinePending={handleDeclinePendingVoiceEntry}
                  undoBanner={undoBanner}
                  onUndo={handleUndo}
                  warningToast={warningToast}
                  onDismissWarning={() => setWarningToast(null)}
                  defaultLang={settings.defaultLang}
                  lang={currentLang}
                />

                <CustomerUdhaarSummaryBar
                  entries={entries}
                  activeCustomerFilter={highlightedCustomer || ''}
                  onSelectCustomer={handleSelectCustomerSummary}
                  shopName={settings.shopName}
                  lang={currentLang}
                />

                {/* Compact Recent Activity Preview */}
                <section
                  aria-label="Recent transactions"
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
                >
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900">
                        {t('recent_activity', currentLang)}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {`${t('recent_activity', currentLang)} · ${t('recent_sub', currentLang)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('ledger')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <span>{t('view_all', currentLang)} ({entries.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {entries.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      {t('no_entries', currentLang)}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {entries.slice(0, 5).map((entry) => (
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
                                {entry.paymentType === 'Udhaar' ? t('credit_due', currentLang) : t('received', currentLang)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingEntry(entry)}
                              className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              {t('edit', currentLang)}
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
                lang={currentLang}
              />
            )}

            {activePage === 'customers' && (
              <CustomersPage
                entries={entries}
                shopName={settings.shopName}
                onRecordRepayment={(customerName, amount) => {
                  const { summary, snapshot } = applyRepayment(customerName, amount);
                  showUndoBanner(`उधारी वापसी: ${summary}`, snapshot);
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
                onOpenGetStarted={() => setShowGetStarted(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile page navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg"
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
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${isCompactLang ? 'text-[9.5px]' : 'text-[11px]'} font-semibold transition-colors cursor-pointer px-0.5 ${
                  isActive ? 'text-amber-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {renderMobileNavIcon(item.id)}
                <span className="truncate max-w-[62px]">{t(item.labelKey, currentLang) || item.defaultLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Edit Entry Modal */}
      {editingEntry && (
        <EditEntryModal
          entry={editingEntry}
          onSave={handleSaveEdit}
          onClose={() => setEditingEntry(null)}
        />
      )}

      {/* Manual Add Entry Modal */}
      {showAddModal && (
        <AddEntryModal
          onAdd={handleAddManualEntry}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {/* Get Started / Onboarding / Shop Setup Modal */}
      {showGetStarted && (
        <GetStartedModal
          currentSettings={settings}
          onSaveSettings={handleSaveGetStartedSettings}
          user={user}
          onClose={() => setShowGetStarted(false)}
          isFirstTime={false}
        />
      )}

      {/* Auth Modal (Email+Password / Google Sign-In) */}
      {showAuthModal && (
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          lang={currentLang}
          onSuccess={handleAuthSuccess}
          initialTab={authModalInitialTab}
          isRestrictedPrompt={isRestrictedPrompt}
          restrictedFeatureName={restrictedFeatureName}
          onContinueTesting={() => {
            setShowAuthModal(false);
          }}
        />
      )}

      {/* Unnamed Repayment Resolution / Conflict Modal */}
      {repaymentConflict && (
        <UnnamedRepaymentModal
          conflict={repaymentConflict}
          onResolve={(customerName, amount) => {
            const { summary, snapshot } = applyRepayment(
              customerName,
              amount,
              repaymentConflict.rawTranscript
            );
            showUndoBanner(`उधारी वापसी: ${summary}`, snapshot);
            setRepaymentConflict(null);
          }}
          onClose={() => setRepaymentConflict(null)}
        />
      )}
    </div>
  );
}
