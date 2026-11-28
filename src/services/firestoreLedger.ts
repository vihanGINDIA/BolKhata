import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getInitialSampleEntries } from '../data/sampleEntries';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { LedgerEntry, PaymentType } from '../types/ledger';

// Validation constants synchronized with firebase-blueprint.json & firestore.rules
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

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = user.displayName?.trim().slice(0, 100);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (displayName) {
        payload.displayName = displayName;
      }
      await setDoc(ref, payload);
    } else if (displayName && snap.data()?.displayName !== displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToLedgerEntries(
  uid: string,
  onEntries: (entries: LedgerEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/entries`;
  const q = query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LedgerEntry[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const saleDate =
          typeof data.saleDate === 'string' && data.saleDate.length >= 10
            ? data.saleDate
            : new Date().toISOString();
        return {
          id: docSnap.id,
          customerName: typeof data.customerName === 'string' ? data.customerName : 'Walk-in Customer',
          items: typeof data.items === 'string' ? data.items : 'General Kirana Items',
          amount: typeof data.amount === 'number' ? data.amount : 0,
          paymentType: data.paymentType === 'Udhaar' ? 'Udhaar' : 'Cash',
          createdAt: saleDate,
          updatedAt: data.isEdited ? saleDate : undefined,
          rawTranscript: typeof data.rawTranscript === 'string' ? data.rawTranscript : undefined,
        };
      });

      // Sort newest saleDate first client-side to avoid requiring composite indexes
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onEntries(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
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

export async function createLedgerEntry(uid: string, input: CreateEntryInput): Promise<string> {
  const entryId = input.id && /^[a-zA-Z0-9_-]+$/.test(input.id) ? input.id : generateValidEntryId();
  const path = `users/${uid}/entries/${entryId}`;
  const docRef = doc(db, 'users', uid, 'entries', entryId);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    customerName: sanitizeString(input.customerName, MAX_CUSTOMER_NAME_LEN, 'Walk-in Customer'),
    items: sanitizeString(input.items, MAX_ITEMS_LEN, 'General Kirana Items'),
    amount: sanitizeAmount(input.amount),
    paymentType: input.paymentType === 'Udhaar' ? 'Udhaar' : 'Cash',
    saleDate: sanitizeSaleDate(input.saleDate),
    isEdited: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.rawTranscript && input.rawTranscript.trim()) {
    payload.rawTranscript = input.rawTranscript.trim().slice(0, MAX_TRANSCRIPT_LEN);
  }

  try {
    await setDoc(docRef, payload);
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface UpdateEntryInput {
  customerName?: string;
  items?: string;
  amount?: number;
  paymentType?: PaymentType;
  rawTranscript?: string;
}

export async function updateLedgerEntry(
  uid: string,
  entryId: string,
  updates: UpdateEntryInput
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  const docRef = doc(db, 'users', uid, 'entries', entryId);

  const payload: Record<string, unknown> = {
    isEdited: true,
    updatedAt: serverTimestamp(),
  };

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

  try {
    await updateDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLedgerEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  const docRef = doc(db, 'users', uid, 'entries', entryId);

  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialSamplesIfEmpty(uid: string): Promise<void> {
  const path = `users/${uid}/entries`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid), limit(1))
    );
    if (!existingSnap.empty) return;

    const batch = writeBatch(db);
    const samples = getInitialSampleEntries();
    for (const sample of samples) {
      const ref = doc(db, 'users', uid, 'entries', sample.id);
      batch.set(ref, {
        ownerId: uid,
        customerName: sanitizeString(sample.customerName, MAX_CUSTOMER_NAME_LEN, 'Walk-in Customer'),
        items: sanitizeString(sample.items, MAX_ITEMS_LEN, 'General Kirana Items'),
        amount: sanitizeAmount(sample.amount),
        paymentType: sample.paymentType,
        saleDate: sanitizeSaleDate(sample.createdAt),
        rawTranscript: (sample.rawTranscript || '').slice(0, MAX_TRANSCRIPT_LEN),
        isEdited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetSampleEntriesInFirestore(uid: string): Promise<void> {
  const path = `users/${uid}/entries`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid))
    );
    const batch = writeBatch(db);

    for (const docSnap of existingSnap.docs) {
      batch.delete(docSnap.ref);
    }

    const samples = getInitialSampleEntries();
    for (const sample of samples) {
      const ref = doc(db, 'users', uid, 'entries', sample.id);
      batch.set(ref, {
        ownerId: uid,
        customerName: sanitizeString(sample.customerName, MAX_CUSTOMER_NAME_LEN, 'Walk-in Customer'),
        items: sanitizeString(sample.items, MAX_ITEMS_LEN, 'General Kirana Items'),
        amount: sanitizeAmount(sample.amount),
        paymentType: sample.paymentType,
        saleDate: sanitizeSaleDate(sample.createdAt),
        rawTranscript: (sample.rawTranscript || '').slice(0, MAX_TRANSCRIPT_LEN),
        isEdited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearAllEntriesInFirestore(uid: string): Promise<void> {
  const path = `users/${uid}/entries`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'entries'), where('ownerId', '==', uid))
    );
    if (existingSnap.empty) return;
    const batch = writeBatch(db);
    for (const docSnap of existingSnap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
