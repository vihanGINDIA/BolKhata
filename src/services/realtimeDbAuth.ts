import {
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  off,
} from 'firebase/database';
import { rtdb } from '../firebase';
import { LedgerEntry, PaymentType, ShopSettings } from '../types/ledger';
import { getInitialSampleEntries } from '../data/sampleEntries';

/**
 * Realtime Database keys cannot contain: '.', '#', '$', '[', or ']'
 * Encode email into a safe Firebase RTDB key.
 * e.g., 'ramesh.sharma@gmail.com' -> 'ramesh,sharma@gmail,com'
 */
export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/\./g, ',');
}

export function keyToEmail(key: string): string {
  return key.replace(/,/g, '.');
}

export interface AppUserSession {
  email: string;
  userKey: string;
  displayName: string;
  isNewUser?: boolean;
  settings?: ShopSettings;
}

export interface LedgerMetrics {
  totalUdhaar: number;
  totalCash: number;
  totalEntries: number;
  pendingCustomersCount: number;
  lastUpdated: string;
}

export interface StoredUserData {
  password: string;
  email: string;
  displayName?: string;
  createdAt: string;
  updatedAt: string;
  settings?: ShopSettings;
  metrics?: LedgerMetrics;
  entries?: Record<string, LedgerEntry>;
}

/**
 * Register a new user in Realtime Database.
 * Key: emailToKey(email)
 * Parameters: password, email, displayName, settings, metrics, entries
 */
export async function registerWithRealtimeDb(
  email: string,
  password: string,
  displayName?: string
): Promise<AppUserSession> {
  const userKey = emailToKey(email);
  const userRef = ref(rtdb, `users/${userKey}`);

  const snapshot = await get(userRef);
  if (snapshot.exists()) {
    throw new Error('auth/email-already-in-use');
  }

  const nowIso = new Date().toISOString();
  const initialSamples = getInitialSampleEntries();
  const sampleMap: Record<string, LedgerEntry> = {};
  let totalUdhaar = 0;
  let totalCash = 0;

  for (const s of initialSamples) {
    sampleMap[s.id] = s;
    if (s.paymentType === 'Udhaar') {
      totalUdhaar += s.amount;
    } else {
      totalCash += s.amount;
    }
  }

  const defaultSettings: ShopSettings = {
    shopName: 'श्री गणेश किराना स्टोर',
    ownerName: displayName?.trim() || email.split('@')[0],
    shopNiche: 'kirana',
    theme: 'saffron',
    language: 'hi',
    defaultLang: 'hi-IN',
    isOnboarded: false, // new user needs onboarding!
  };

  const initialMetrics: LedgerMetrics = {
    totalUdhaar,
    totalCash,
    totalEntries: initialSamples.length,
    pendingCustomersCount: 2,
    lastUpdated: nowIso,
  };

  const payload: StoredUserData = {
    email: email.trim().toLowerCase(),
    password, // checked for accessibility as requested
    displayName: displayName?.trim() || email.split('@')[0],
    createdAt: nowIso,
    updatedAt: nowIso,
    settings: defaultSettings,
    metrics: initialMetrics,
    entries: sampleMap,
  };

  await set(userRef, payload);

  return {
    email: payload.email,
    userKey,
    displayName: payload.displayName || email.split('@')[0],
    isNewUser: true, // indicates brand-new sign-up
    settings: defaultSettings,
  };
}

/**
 * Login with Realtime Database.
 * Checks that the password parameter matches to make everything else accessible.
 */
export async function loginWithRealtimeDb(
  email: string,
  password: string
): Promise<AppUserSession> {
  const userKey = emailToKey(email);
  const userRef = ref(rtdb, `users/${userKey}`);

  const snapshot = await get(userRef);
  if (!snapshot.exists()) {
    throw new Error('auth/user-not-found');
  }

  const data = snapshot.val() as StoredUserData;
  if (!data || data.password !== password) {
    throw new Error('auth/wrong-password');
  }

  return {
    email: data.email || email,
    userKey,
    displayName: data.displayName || email.split('@')[0],
    isNewUser: false, // existing user logging in
    settings: data.settings,
  };
}

/**
 * Save user settings (shop name, owner name, niche, theme, language, isOnboarded) in Realtime DB
 */
export async function saveUserSettingsInRealtimeDb(
  userKey: string,
  settings: ShopSettings
): Promise<void> {
  const settingsRef = ref(rtdb, `users/${userKey}/settings`);
  await set(settingsRef, settings);
  await update(ref(rtdb, `users/${userKey}`), {
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Save ledger metrics (Total Udhaar, Total Cash, Total Entries) in Realtime DB
 */
export async function saveMetricsInRealtimeDb(
  userKey: string,
  metrics: LedgerMetrics
): Promise<void> {
  const metricsRef = ref(rtdb, `users/${userKey}/metrics`);
  await set(metricsRef, metrics);
}

/**
 * Subscribe to live ledger entries under users/{userKey}/entries in Realtime DB
 */
export function subscribeToRealtimeDbEntries(
  userKey: string,
  onEntries: (entries: LedgerEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const entriesRef = ref(rtdb, `users/${userKey}/entries`);

  const listener = onValue(
    entriesRef,
    (snapshot) => {
      const val = snapshot.val();
      if (!val) {
        onEntries([]);
        return;
      }
      const items: LedgerEntry[] = Object.values(val);
      // Sort newest first
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onEntries(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );

  return () => {
    off(entriesRef, 'value', listener);
  };
}

/**
 * Create an entry in Realtime DB: users/{userKey}/entries/{id}
 */
export async function createRealtimeDbEntry(
  userKey: string,
  entry: LedgerEntry
): Promise<void> {
  const entryRef = ref(rtdb, `users/${userKey}/entries/${entry.id}`);
  await set(entryRef, entry);
}

/**
 * Update an entry in Realtime DB
 */
export async function updateRealtimeDbEntry(
  userKey: string,
  entryId: string,
  updates: Partial<LedgerEntry>
): Promise<void> {
  const entryRef = ref(rtdb, `users/${userKey}/entries/${entryId}`);
  await update(entryRef, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Delete an entry in Realtime DB
 */
export async function deleteRealtimeDbEntry(
  userKey: string,
  entryId: string
): Promise<void> {
  const entryRef = ref(rtdb, `users/${userKey}/entries/${entryId}`);
  await remove(entryRef);
}

/**
 * Reset sample entries in Realtime DB
 */
export async function resetRealtimeDbSampleEntries(userKey: string): Promise<void> {
  const entriesRef = ref(rtdb, `users/${userKey}/entries`);
  const initialSamples = getInitialSampleEntries();
  const sampleMap: Record<string, LedgerEntry> = {};
  for (const s of initialSamples) {
    sampleMap[s.id] = s;
  }
  await set(entriesRef, sampleMap);
}

/**
 * Clear all entries in Realtime DB
 */
export async function clearAllRealtimeDbEntries(userKey: string): Promise<void> {
  const entriesRef = ref(rtdb, `users/${userKey}/entries`);
  await set(entriesRef, null);
}
