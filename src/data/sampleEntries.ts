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
    label: 'Ramesh Return',
    phrase: 'Ramesh, ₹400, वापस कर दिए',
    hint: 'Removes the ₹400 credit assigned to Ramesh',
  },
  {
    id: 'phrase-2',
    label: 'Auto Resolve',
    phrase: '₹400 have been returned',
    hint: 'Finds the customer with ₹400 credit and removes it',
  },
  {
    id: 'phrase-3',
    label: '1 Hazar Udhaar',
    phrase: 'Vikram ji 1 hazar rupaye udhaar',
    hint: 'Parses ₹1,000 / hazar as ₹1000 Udhaar',
  },
  {
    id: 'phrase-4',
    label: 'Voice Query',
    phrase: 'Ramesh ka kitna baaki hai?',
    hint: 'Filters ledger and checks Ramesh pending balance',
  },
  {
    id: 'phrase-5',
    label: 'Self-Correction',
    phrase: 'Nahi 500 karo, cash kar do',
    hint: 'Updates latest entry amount & payment type',
  },
];

export function getInitialSampleEntries(): LedgerEntry[] {
  const now = new Date();
  const daysAgoAt = (daysAgo: number, hour: number, minute: number): string => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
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
      amount: 400,
      paymentType: 'Udhaar',
      createdAt: new Date(now.getTime() - 25 * 60 * 1000).toISOString(),
      rawTranscript: 'Ramesh Sharma 400 rupaye udhaar 5kg Aashirvaad Atta, 1L Mustard Oil',
    },
    {
      id: 'sample-2',
      customerName: 'Suresh Verma',
      items: 'Basmati Rice 10kg, Fortune Oil 2L',
      amount: 1000,
      paymentType: 'Udhaar',
      createdAt: daysAgoAt(1, 16, 30),
      rawTranscript: 'Suresh Verma 1 hazar rupaye udhaar Basmati Rice',
    },
    {
      id: 'sample-3',
      customerName: 'Sunita Verma',
      items: 'Amul Milk 2L, Brown Bread, Eggs',
      amount: 185,
      paymentType: 'Cash',
      createdAt: daysAgoAt(1, 18, 20),
      rawTranscript: 'Sunita Verma 185 cash Amul Milk 2L, Brown Bread, Eggs',
    },
    {
      id: 'sample-4',
      customerName: 'Mahesh Kirana',
      items: 'Tata Tea 500g, 2kg Sugar, Parle-G',
      amount: 340,
      paymentType: 'Udhaar',
      createdAt: daysAgoAt(3, 14, 45),
      rawTranscript: 'Mahesh Kirana 340 udhaar Tata Tea 500g, 2kg Sugar, Parle-G',
    },
    {
      id: 'sample-5',
      customerName: 'Priya Gupta',
      items: 'Surf Excel 1kg, Vim Bar, Maggi 4-pack',
      amount: 295,
      paymentType: 'Cash',
      createdAt: daysAgoAt(5, 11, 15),
      rawTranscript: 'Priya Gupta 295 cash Surf Excel 1kg, Vim Bar, Maggi 4-pack',
    },
  ];
}
