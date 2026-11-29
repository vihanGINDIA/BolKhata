export type PaymentType = 'Udhaar' | 'Cash';

export type AppPage = 'counter' | 'ledger' | 'customers' | 'analytics' | 'settings';

export type SpeechLang = 'en-IN' | 'hi-IN' | 'bn-IN' | 'ta-IN' | 'te-IN' | 'mr-IN' | 'gu-IN' | 'kn-IN' | 'ml-IN' | 'pa-IN';

export type AppTheme = 'saffron' | 'emerald' | 'blue' | 'dark' | 'violet';

export type AppLanguage = 'en' | 'hi' | 'bn' | 'ta' | 'te' | 'mr' | 'gu' | 'kn' | 'ml' | 'pa';

export type ShopNiche =
  | 'kirana'
  | 'vegetable'
  | 'tea'
  | 'dairy'
  | 'bakery'
  | 'garments'
  | 'hardware'
  | 'vendor'
  | 'wholesale'
  | 'other';

export interface ShopSettings {
  shopName: string;
  ownerName?: string;
  shopNiche?: ShopNiche;
  theme?: AppTheme;
  language?: AppLanguage;
  defaultLang: SpeechLang;
  isOnboarded?: boolean;
}

export interface UnnamedRepaymentConflict {
  amount: number;
  matchingCustomers: Array<{ customerName: string; totalPending: number }>;
  allPendingCustomers: Array<{ customerName: string; totalPending: number }>;
  rawTranscript?: string;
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
