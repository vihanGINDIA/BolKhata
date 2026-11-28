export type PaymentType = 'Udhaar' | 'Cash';

export type AppPage = 'counter' | 'ledger' | 'customers' | 'analytics' | 'settings';

export type SpeechLang = 'en-IN' | 'hi-IN';

export interface ShopSettings {
  shopName: string;
  defaultLang: SpeechLang;
}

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

export interface ParsedRepaymentAction {
  kind: 'repayment';
  customerName: string;
  amount: number | null; // null when "full/poora" settlement is requested
  isFullSettlement?: boolean;
}

export interface ParsedQueryAction {
  kind: 'query';
  filterType?: 'All' | PaymentType;
  customerQuery?: string;
}

export interface ParsedUnrecognizedAction {
  kind: 'unrecognized';
  reason: string;
}

export type ParsedHinglishResult =
  | ParsedCreateAction
  | ParsedCorrectionAction
  | ParsedRepaymentAction
  | ParsedQueryAction
  | ParsedUnrecognizedAction;

export interface CustomerUdhaarSummary {
  customerName: string;
  totalPending: number;
  entryCount: number;
}

export interface CustomerAccountSummary {
  customerName: string;
  pendingUdhaar: number;
  totalCash: number;
  totalVolume: number;
  entryCount: number;
  lastVisit: string;
  entries: LedgerEntry[];
}

export type VoiceStatus =
  | { state: 'idle'; message?: string }
  | { state: 'listening'; message: string }
  | { state: 'saved'; message: string }
  | { state: 'updated'; message: string }
  | { state: 'query'; message: string }
  | { state: 'error'; message: string };
