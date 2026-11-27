export type PaymentType = 'Udhaar' | 'Cash';

export interface LedgerEntry {
  id: string;
  customerName: string;
  items: string;
  amount: number;
  paymentType: PaymentType;
  createdAt: string; // ISO timestamp
  updatedAt?: string;
  rawTranscript?: string;
}

export interface ParsedCreateAction {
  kind: 'create';
  customerName: string;
  items: string;
  amount: number;
  paymentType: PaymentType;
  confidenceNote?: string;
}

export interface ParsedCorrectionAction {
  kind: 'correction';
  targetCustomerHint?: string;
  updates: {
    amount?: number;
    paymentType?: PaymentType;
    customerName?: string;
    items?: string;
  };
  summary: string;
}

export type ParsedHinglishResult = ParsedCreateAction | ParsedCorrectionAction;

export type VoiceStatus =
  | { state: 'idle'; message?: string }
  | { state: 'listening'; message: string }
  | { state: 'saved'; message: string }
  | { state: 'updated'; message: string }
  | { state: 'error'; message: string };
