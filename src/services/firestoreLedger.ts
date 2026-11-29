import { getInitialSampleEntries } from '../data/sampleEntries';
import { LedgerEntry, PaymentType } from '../types/ledger';
import {
  clearAllRealtimeDbEntries,
  createRealtimeDbEntry,
  deleteRealtimeDbEntry,
  resetRealtimeDbSampleEntries,
  subscribeToRealtimeDbEntries,
  updateRealtimeDbEntry,
} from './realtimeDbAuth';

// Validation constants
const MAX_CUSTOMER_NAME_LEN = 100;
const MAX_ITEMS_LEN = 240;
const MAX_TRANSCRIPT_LEN = 400;
const MAX_AMOUNT = 10000000;

function sanitizeString(value: string, maxLen: number, fallback: string): string {
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeAmount(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.min(Math.round(amount), MAX_AMOUNT);
}

function sanitizeSaleDate(isoDate?: string): string {
  const candidate = (isoDate || new Date().toISOString()).trim();
  if (candidate.length >= 10 && candidate.length <= 40) {
    return candidate;
  }
  return new Date().toISOString();
}

export function generateValidEntryId(): string {
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function ensureUserProfile(_user: { uid: string; displayName?: string | null }): Promise<void> {
  // No-op for Realtime DB since user is already initialized during register/login
  return Promise.resolve();
}

export function subscribeToLedgerEntries(
  userKey: string,
  onEntries: (entries: LedgerEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  return subscribeToRealtimeDbEntries(userKey, onEntries, onError);
}

export interface CreateEntryInput {
  id?: string;
  customerName: string;
  items: string;
  amount: number;
  paymentType: PaymentType;
  saleDate?: string;
  rawTranscript?: string;
}

export async function createLedgerEntry(userKey: string, input: CreateEntryInput): Promise<string> {
  const entryId = input.id && /^[a-zA-Z0-9_-]+$/.test(input.id) ? input.id : generateValidEntryId();
  const nowIso = new Date().toISOString();

  const entry: LedgerEntry = {
    id: entryId,
    customerName: sanitizeString(input.customerName, MAX_CUSTOMER_NAME_LEN, 'Walk-in Customer'),
    items: sanitizeString(input.items, MAX_ITEMS_LEN, 'General Kirana Items'),
    amount: sanitizeAmount(input.amount),
    paymentType: input.paymentType === 'Udhaar' ? 'Udhaar' : 'Cash',
    createdAt: sanitizeSaleDate(input.saleDate),
    rawTranscript: input.rawTranscript?.trim().slice(0, MAX_TRANSCRIPT_LEN),
  };

  await createRealtimeDbEntry(userKey, entry);
  return entryId;
}

export interface UpdateEntryInput {
  customerName?: string;
  items?: string;
  amount?: number;
  paymentType?: PaymentType;
  rawTranscript?: string;
}

export async function updateLedgerEntry(
  userKey: string,
  entryId: string,
  updates: UpdateEntryInput
): Promise<void> {
  const payload: Partial<LedgerEntry> = {};

  if (updates.customerName !== undefined) {
    payload.customerName = sanitizeString(updates.customerName, MAX_CUSTOMER_NAME_LEN, 'Walk-in Customer');
  }
  if (updates.items !== undefined) {
    payload.items = sanitizeString(updates.items, MAX_ITEMS_LEN, 'General Kirana Items');
  }
  if (updates.amount !== undefined) {
    payload.amount = sanitizeAmount(updates.amount);
  }
  if (updates.paymentType !== undefined) {
    payload.paymentType = updates.paymentType === 'Udhaar' ? 'Udhaar' : 'Cash';
  }
  if (updates.rawTranscript !== undefined) {
    payload.rawTranscript = updates.rawTranscript.trim().slice(0, MAX_TRANSCRIPT_LEN);
  }

  await updateRealtimeDbEntry(userKey, entryId, payload);
}

export async function deleteLedgerEntry(userKey: string, entryId: string): Promise<void> {
  await deleteRealtimeDbEntry(userKey, entryId);
}

export async function seedInitialSamplesIfEmpty(_userKey: string): Promise<void> {
  // Handled automatically upon registration in Realtime DB
  return Promise.resolve();
}

export async function resetSampleEntriesInFirestore(userKey: string): Promise<void> {
  await resetRealtimeDbSampleEntries(userKey);
}

export async function clearAllEntriesInFirestore(userKey: string): Promise<void> {
  await clearAllRealtimeDbEntries(userKey);
}
