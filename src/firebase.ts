import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';

// User's web app Firebase configuration with Realtime Database URL
export const firebaseConfig = {
  apiKey: "AIzaSyDZK0HeOCvrBN7qGuUYhLdl4bO5Zets40s",
  authDomain: "bolkhata-7e4ca.firebaseapp.com",
  databaseURL: "https://bolkhata-7e4ca-default-rtdb.firebaseio.com",
  projectId: "bolkhata-7e4ca",
  storageBucket: "bolkhata-7e4ca.firebasestorage.app",
  messagingSenderId: "688114409784",
  appId: "1:688114409784:web:436d4501769f5a286fe1cd"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const rtdb = getDatabase(app);
export const db = getFirestore(app);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore/RTDB Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
