import { LedgerEntry } from '../types/ledger';

export interface DemoPhrase {
  id: string;
  label: string;
  phrase: string;
  hint: string;
}

export const DEMO_SAMPLE_PHRASES: DemoPhrase[] = [
  {
    id: 'phrase-1',
    label: 'New Udhaar',
    phrase: 'Vikram ji 620 rupaye udhaar 5kg aata aur tel',
    hint: 'Creates an Udhaar entry for Vikram ji',
  },
  {
    id: 'phrase-2',
    label: 'Repayment',
    phrase: 'Ramesh ne 100 wapas diye',
    hint: 'Logs ₹100 repayment and reduces Ramesh pending Udhaar',
  },
  {
    id: 'phrase-3',
    label: 'Self-Correction',
    phrase: 'Nahi 550 karo, cash kar do',
    hint: 'Updates the latest entry amount & payment type',
  },
  {
    id: 'phrase-4',
    label: 'Voice Query',
    phrase: 'Ramesh ka kitna baaki hai?',
    hint: 'Filters ledger and highlights Ramesh pending balance',
  },
];

export function getInitialSampleEntries(): LedgerEntry[] {
  const now = new Date();
  const daysAgoAt = (daysAgo: number, hour: number, minute: number): string => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
    // Avoid future timestamp if today's chosen hour hasn't passed yet
    if (d.getTime() > now.getTime()) {
      return new Date(now.getTime() - 25 * 60 * 1000).toISOString();
    }
    return d.toISOString();
  };

  return [
    {
      id: 'sample-1',
      customerName: 'Ramesh Sharma',
      items: '5kg Aashirvaad Atta, 1L Mustard Oil',
      amount: 480,
      paymentType: 'Udhaar',
      createdAt: new Date(now.getTime() - 25 * 60 * 1000).toISOString(),
      rawTranscript: 'Ramesh Sharma 480 rupaye udhaar 5kg Aashirvaad Atta, 1L Mustard Oil',
    },
    {
      id: 'sample-2',
      customerName: 'Sunita Verma',
      items: 'Amul Milk 2L, Brown Bread, Eggs',
      amount: 185,
      paymentType: 'Cash',
      createdAt: daysAgoAt(1, 18, 20),
      rawTranscript: 'Sunita Verma 185 cash Amul Milk 2L, Brown Bread, Eggs',
    },
    {
      id: 'sample-3',
      customerName: 'Mahesh Kirana',
      items: 'Tata Tea 500g, 2kg Sugar, Parle-G',
      amount: 340,
      paymentType: 'Udhaar',
      createdAt: daysAgoAt(3, 14, 45),
      rawTranscript: 'Mahesh Kirana 340 udhaar Tata Tea 500g, 2kg Sugar, Parle-G',
    },
    {
      id: 'sample-4',
      customerName: 'Priya Gupta',
      items: 'Surf Excel 1kg, Vim Bar, Maggi 4-pack',
      amount: 295,
      paymentType: 'Cash',
      createdAt: daysAgoAt(5, 11, 15),
      rawTranscript: 'Priya Gupta 295 cash Surf Excel 1kg, Vim Bar, Maggi 4-pack',
    },
  ];
}
