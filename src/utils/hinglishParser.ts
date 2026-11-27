import {
  LedgerEntry,
  ParsedCorrectionAction,
  ParsedCreateAction,
  ParsedHinglishResult,
  PaymentType,
} from '../types/ledger';

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const DEVANAGARI_KEYWORD_MAP: Array<[RegExp, string]> = [
  [/उधार|उधर|उधारी/g, 'udhaar'],
  [/बाक़ी|बाकी/g, 'baaki'],
  [/खाता|खाते/g, 'khata'],
  [/कैश|नकद|नक़द|नगद/g, 'cash'],
  [/ऑनलाइन|यूपीआई|गूगल पे|फोनपे|पेटीएम/g, 'upi'],
  [/रुपये|रुपए|रुपया|रु\.?/g, 'rupaye'],
  [/नहीं|नही/g, 'nahi'],
  [/करो|कर दो|करदो|कीजिए|कर दीजिए/g, 'karo'],
  [/बदलो|बदल दो|अपडेट/g, 'badlo'],
  [/जगह/g, 'jagah'],
  [/लिखो|लिख दो|लिखना/g, 'likho'],
  [/का|के|की/g, 'ka'],
  [/ने/g, 'ne'],
  [/से/g, 'se'],
  [/को/g, 'ko'],
  [/और/g, 'aur'],
  [/नाम/g, 'naam'],
  [/गलत/g, 'galat'],
  [/आटा/g, 'aata'],
  [/चावल/g, 'chawal'],
  [/तेल/g, 'tel'],
  [/चीनी|शक्कर/g, 'chini'],
  [/दूध/g, 'doodh'],
  [/ब्रेड/g, 'bread'],
  [/चाय पत्ती|चाय/g, 'chai'],
  [/दाल/g, 'daal'],
  [/नमक/g, 'namak'],
  [/बिस्कुट|बिस्किट/g, 'biscuit'],
  [/साबुन/g, 'sabun'],
  [/सामान/g, 'saman'],
  [/सब्जी/g, 'sabji'],
  [/अंडे/g, 'ande'],
  [/दही/g, 'dahi'],
  [/घी/g, 'ghee'],
  [/पनीर/g, 'paneer'],
  [/मैगी/g, 'maggi'],
  [/जी/g, 'ji'],
  [/भाई/g, 'bhai'],
  [/भैया/g, 'bhaiya'],
  [/दीदी/g, 'didi'],
  [/आंटी/g, 'aunty'],
  [/अंकल/g, 'uncle'],
];

// Common spoken Hindi/Hinglish number phrases -> digits
const SPOKEN_NUMBER_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bdedh\s+sau\b/gi, '150'],
  [/\bdhai\s+sau\b/gi, '250'],
  [/\bsaadhe\s+teen\s+sau\b/gi, '350'],
  [/\bsaadhe\s+chaar\s+sau\b/gi, '450'],
  [/\bsaadhe\s+paanch\s+sau\b/gi, '550'],
  [/\b(?:ek|one)\s+hazaar\b/gi, '1000'],
  [/\b(?:do|two)\s+hazaar\b/gi, '2000'],
  [/\b(?:teen|three)\s+hazaar\b/gi, '3000'],
  [/\b(?:chaar|four)\s+hazaar\b/gi, '4000'],
  [/\b(?:paanch|five)\s+hazaar\b/gi, '5000'],
  [/\b(?:ek|one)\s+sau\b/gi, '100'],
  [/\b(?:do|two)\s+sau\b/gi, '200'],
  [/\b(?:teen|three)\s+sau\b/gi, '300'],
  [/\b(?:chaar|four)\s+sau\b/gi, '400'],
  [/\b(?:paanch|five)\s+sau\b/gi, '500'],
  [/\b(?:chhe|six)\s+sau\b/gi, '600'],
  [/\b(?:saat|seven)\s+sau\b/gi, '700'],
  [/\b(?:aath|eight)\s+sau\b/gi, '800'],
  [/\b(?:nau|nine)\s+sau\b/gi, '900'],
  [/\bpachas\b/gi, '50'],
  [/\bsau\b/gi, '100'],
];

const UDHAAR_KEYWORDS = [
  'udhaar',
  'udhar',
  'udhaari',
  'udhari',
  'baaki',
  'baki',
  'khata',
  'khaata',
  'credit',
  'pending',
  'likhlo',
  'likho',
];

const CASH_KEYWORDS = [
  'cash',
  'nakad',
  'nagad',
  'paid',
  'mila',
  'de diya',
  'dediya',
  'gpay',
  'google pay',
  'upi',
  'phonepe',
  'paytm',
  'online',
];

const QUANTITY_UNITS =
  '(?:kg|kilo|g|gm|gms|gram|grams|l|ltr|litre|liter|litres|liters|ml|pack|packs|packet|packets|pkt|piece|pieces|pcs|pc|dozen|box|boxes|bottle|bottles|pouch|pouches|balti|bori)';

function normalizeTranscript(raw: string): string {
  let text = raw.trim();
  // Convert Devanagari digits to ASCII
  text = text.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  // Map common Devanagari words to Hinglish equivalents for unified parsing
  for (const [pattern, replacement] of DEVANAGARI_KEYWORD_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  // Map spoken number words
  for (const [pattern, replacement] of SPOKEN_NUMBER_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  // Strip currency symbol variations into clean tokens
  text = text.replace(/₹\s*/g, '₹');
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

function toTitleCase(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      // Keep common short units/conjunctions tidy
      if (/^(aur|and|ke|ka|ki)$/i.test(word)) return word.toLowerCase();
      if (/^\d+(kg|g|gm|l|ml|ltr)$/i.test(word)) return word;
      if (/^[\u0900-\u097F]/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function extractPaymentType(normalized: string): PaymentType | undefined {
  const lower = normalized.toLowerCase();

  // Check explicit negation patterns first e.g. "udhaar nahi cash" or "cash nahi udhaar"
  const udhaarNahiCash = /\b(?:udhaar|udhar|baaki|baki)\s+nahi\b.*\b(?:cash|nakad|nagad|upi|gpay|paytm|phonepe|online)\b/i;
  if (udhaarNahiCash.test(lower)) return 'Cash';

  const cashNahiUdhaar = /\b(?:cash|nakad|nagad|online|upi)\s+nahi\b.*\b(?:udhaar|udhar|baaki|baki|khata)\b/i;
  if (cashNahiUdhaar.test(lower)) return 'Udhaar';

  // Scan last matching payment keyword so corrections later in the sentence win
  let lastUdhaarIdx = -1;
  for (const kw of UDHAAR_KEYWORDS) {
    const idx = lower.lastIndexOf(kw);
    if (idx > lastUdhaarIdx) lastUdhaarIdx = idx;
  }

  let lastCashIdx = -1;
  for (const kw of CASH_KEYWORDS) {
    const idx = lower.lastIndexOf(kw);
    if (idx > lastCashIdx) lastCashIdx = idx;
  }

  if (lastUdhaarIdx === -1 && lastCashIdx === -1) return undefined;
  if (lastCashIdx > lastUdhaarIdx) return 'Cash';
  return 'Udhaar';
}

/**
 * Extracts monetary amount while ignoring item quantities like "5kg", "2 litre", "4-pack".
 */
function extractAmount(normalized: string): { amount: number | null; matchedToken: string | null } {
  // 1. High-priority explicit currency pattern: ₹450, Rs 450, 450 rupaye, 450/-
  const explicitCurrency =
    normalized.match(/(?:₹|rs\.?|inr)\s*(\d+(?:[.,]\d{1,2})?)/i) ||
    normalized.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:rupaye|rupees|rupee|rs\.?|\/-)/i);

  if (explicitCurrency && explicitCurrency[1]) {
    const val = Math.round(parseFloat(explicitCurrency[1].replace(',', '')));
    if (!Number.isNaN(val) && val > 0) {
      return { amount: val, matchedToken: explicitCurrency[0] };
    }
  }

  // 2. Remove quantity-attached numbers temporarily so "5kg aata 450 udhaar" picks 450, not 5
  const withoutQuantities = normalized.replace(
    new RegExp(`\\b\\d+(?:\\.\\d+)?\\s*[-]?\\s*${QUANTITY_UNITS}\\b`, 'gi'),
    ' '
  );

  // Also ignore "4-pack" style hyphenated item descriptors
  const withoutPackCounts = withoutQuantities.replace(/\b\d+-(?:pack|pcs|pc|kg|gm|ml|ltr)\b/gi, ' ');

  const allNumbers = [...withoutPackCounts.matchAll(/\b(\d{1,6})\b/g)];
  if (allNumbers.length === 0) {
    return { amount: null, matchedToken: null };
  }

  // Prefer numbers followed by "ka/ke/ki/udhaar/cash/karo/kar" or the largest realistic price if multiple
  for (const match of allNumbers) {
    const numStr = match[1];
    const after = withoutPackCounts.slice((match.index ?? 0) + numStr.length).trim().toLowerCase();
    if (/^(?:ka|ke|ki|udhaar|udhar|baaki|cash|nakad|karo|kar|hai|liya|diya|mila)\b/.test(after)) {
      const val = parseInt(numStr, 10);
      if (val > 0) return { amount: val, matchedToken: numStr };
    }
  }

  // Otherwise pick the last standalone number (common in "Ramesh 450")
  const lastMatch = allNumbers[allNumbers.length - 1];
  const val = parseInt(lastMatch[1], 10);
  return Number.isNaN(val) || val <= 0 ? { amount: null, matchedToken: null } : { amount: val, matchedToken: lastMatch[1] };
}

function isSelfCorrection(normalized: string, existingEntries: LedgerEntry[]): boolean {
  const lower = normalized.toLowerCase();

  // Strong correction phrases:
  // "nahi 500 nahi 450 karo", "sorry 450 kar do", "galat hai 450", "450 ki jagah 400",
  // "cash kar do", "udhaar kar do", "udhaar nahi cash hai", "naam Suresh kar do", "amount 300 karo"
  const hasCorrectionVerb =
    /\b(?:kar\s*do|kardo|karo|badal\s*do|badlo|change|update|fix|theek\s*karo|sahi\s*karo)\b/i.test(lower);
  const hasNegationCorrection =
    /\b(?:nahi|nai|galat|sorry|actually|oops|matlab)\b/i.test(lower);
  const hasReplacementPattern =
    /\b\d+\s+(?:nahi|ki\s+jagah|se|to)\s+\d+\b/i.test(lower) ||
    /\b(?:udhaar|udhar|cash|nakad)\s+(?:nahi|ki\s+jagah)\s+(?:udhaar|udhar|cash|nakad)\b/i.test(lower);

  if (existingEntries.length === 0) return false;

  if (hasReplacementPattern) return true;

  // "Nahi ... karo" or "cash kar do" without listing new shop items
  if (hasCorrectionVerb && (hasNegationCorrection || lower.split(/\s+/).length <= 8)) {
    return true;
  }

  // E.g. "nahi 450 karo" or "nahi cash hai"
  if (hasNegationCorrection && (/\d+/.test(lower) || /\b(?:cash|udhaar|udhar|baaki)\b/i.test(lower))) {
    // Make sure it's not a brand new multi-item sentence like "Ramesh 450 udhaar nahi aata tel" (rare, check item words)
    const hasNewSaleCue = /\b(?:liya|khareeda|bheja|saman|aata|atta|doodh|bread|chai|sugar|chini|oil|tel)\b/i.test(lower);
    if (!hasNewSaleCue) return true;
  }

  return false;
}

function findMatchingEntryHint(normalized: string, entries: LedgerEntry[]): string | undefined {
  const lower = normalized.toLowerCase();
  for (const entry of entries) {
    const firstName = entry.customerName.toLowerCase().split(/\s+/)[0];
    if (firstName.length >= 2 && new RegExp(`\\b${escapeRegex(firstName)}\\b`, 'i').test(lower)) {
      return entry.customerName;
    }
  }
  return undefined;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseCorrection(
  normalized: string,
  existingEntries: LedgerEntry[]
): ParsedCorrectionAction {
  const lower = normalized.toLowerCase();
  const updates: ParsedCorrectionAction['updates'] = {};
  const changedParts: string[] = [];

  // 1. Check amount correction:
  // Patterns: "500 nahi 450", "500 ki jagah 450", "nahi 450 karo", "amount 450 kar do"
  const replaceNumMatch =
    lower.match(/\b(\d+)\s+(?:nahi|nai)\s+(\d+)\b/i) ||
    lower.match(/\b(\d+)\s+(?:ki\s+jagah|to)\s+(\d+)\b/i);

  if (replaceNumMatch && replaceNumMatch[2]) {
    const nextAmt = parseInt(replaceNumMatch[2], 10);
    if (nextAmt > 0) {
      updates.amount = nextAmt;
      changedParts.push(`Amount → ₹${nextAmt}`);
    }
  } else {
    const { amount } = extractAmount(normalized);
    if (amount !== null) {
      updates.amount = amount;
      changedParts.push(`Amount → ₹${amount}`);
    }
  }

  // 2. Check payment type correction
  const paymentType = extractPaymentType(normalized);
  if (paymentType) {
    updates.paymentType = paymentType;
    changedParts.push(`Type → ${paymentType}`);
  }

  // 3. Check explicit name correction: "naam Suresh kar do" or "Ramesh nahi Suresh hai"
  const nameCorrectionMatch =
    normalized.match(/\bnaam\s+([\u0900-\u097Fa-zA-Z]+(?:\s+(?:ji|bhai|didi|aunty|uncle|sharma|verma|gupta|singh))?)/i) ||
    normalized.match(/\b([\u0900-\u097Fa-zA-Z]{2,})\s+nahi\s+([\u0900-\u097Fa-zA-Z]{2,}(?:\s+(?:ji|bhai|didi|aunty|uncle))?)\s+(?:hai|karo|kar\s*do)/i);

  if (nameCorrectionMatch) {
    const newName = nameCorrectionMatch[2] || nameCorrectionMatch[1];
    if (newName && !/^(udhaar|udhar|cash|nakad|karo|hai)$/i.test(newName.trim())) {
      updates.customerName = toTitleCase(newName.trim());
      changedParts.push(`Name → ${updates.customerName}`);
    }
  }

  // Match customer name only if we are NOT renaming them
  const targetCustomerHint = updates.customerName
    ? undefined
    : findMatchingEntryHint(normalized, existingEntries);

  return {
    kind: 'correction',
    targetCustomerHint,
    updates,
    summary: changedParts.length > 0 ? changedParts.join(' · ') : 'Updated latest entry',
  };
}

function extractCustomerAndItems(
  normalized: string,
  amountToken: string | null
): { customerName: string; items: string } {
  let working = normalized;

  // Remove explicit currency tokens and matched amount
  working = working.replace(/(?:₹|rs\.?|inr)\s*\d+(?:[.,]\d{1,2})?/gi, ' ');
  working = working.replace(/\b\d+(?:[.,]\d{1,2})?\s*(?:rupaye|rupees|rupee|rs\.?|\/-)\b/gi, ' ');
  if (amountToken) {
    const escaped = escapeRegex(amountToken);
    working = working.replace(new RegExp(`\\b${escaped}\\b`, 'i'), ' ');
  }

  // Remove payment keywords
  const allPaymentWords = [...UDHAAR_KEYWORDS, ...CASH_KEYWORDS, 'google pay'];
  for (const kw of allPaymentWords) {
    working = working.replace(new RegExp(`\\b${escapeRegex(kw)}\\b`, 'gi'), ' ');
  }

  working = working.replace(/\s+/g, ' ').trim();

  let customerName = '';
  let itemsRaw = working;

  // Pattern A: "Ramesh ji ne ...", "Ramesh ka ...", "Sunita didi ki ...", "Rahul se ..."
  const explicitCustomerMatch = working.match(
    /^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z\s.'-]{1,28}?)\s+(?:ne|ka|ki|ke|se|ko)\b(.*)$/i
  );

  if (explicitCustomerMatch) {
    customerName = explicitCustomerMatch[1].trim();
    itemsRaw = explicitCustomerMatch[2].trim();
  } else {
    // Pattern B: Leading honorific phrase e.g. "Vikram ji 5kg aata aur tel" or "रमेश जी chini aur chai"
    const honorificMatch = working.match(
      /^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z.'-]{1,20}\s+(?:ji|bhai|bhaiya|didi|aunty|uncle|sahab|sir|madam|kirana|store))\b(.*)$/i
    );

    if (honorificMatch) {
      customerName = honorificMatch[1].trim();
      itemsRaw = honorificMatch[2].trim();
    } else {
      // Pattern C: "cash mila 500 Rahul se" -> trailing "Name se"
      const trailingNameMatch = working.match(/^(.*?)\b([\u0900-\u097Fa-zA-Z]{2,20})\s+(?:se|ko|ka)$/i);
      if (trailingNameMatch && trailingNameMatch[2]) {
        customerName = trailingNameMatch[2].trim();
        itemsRaw = trailingNameMatch[1].trim();
      } else {
        // Pattern D: Take first 1-2 capitalized/alphabetic words before digits or known item words
        const tokens = working.split(/\s+/).filter(Boolean);
        const itemWords = new Set([
          'aata', 'atta', 'chawal', 'rice', 'tel', 'oil', 'doodh', 'milk', 'bread',
          'chai', 'tea', 'chini', 'cheeni', 'sugar', 'daal', 'dal', 'namak', 'salt',
          'biscuit', 'biscuits', 'sabun', 'soap', 'saman', 'saaman', 'groceries',
          'grocery', 'maggi', 'eggs', 'ande', 'paneer', 'dahi', 'ghee', 'cold',
          'drink', 'chips', 'masala', 'surf', 'vim', 'butter', 'cheese',
          'ration', 'items', 'item', 'kuch', 'walk-in', 'customer',
        ]);

        const nameTokens: string[] = [];
        let splitIdx = 0;
        for (let i = 0; i < tokens.length && i < 2; i++) {
          const clean = tokens[i].replace(/[^\u0900-\u097Fa-zA-Z]/g, '').toLowerCase();
          if (!clean || /^\d/.test(tokens[i]) || itemWords.has(clean)) {
            break;
          }
          // Stop if token is a connector
          if (/^(aur|and|for|with|mein|me|hai|liya|diya)$/i.test(clean)) {
            break;
          }
          nameTokens.push(tokens[i]);
          splitIdx = i + 1;
        }

        if (nameTokens.length > 0) {
          customerName = nameTokens.join(' ');
          itemsRaw = tokens.slice(splitIdx).join(' ');
        }
      }
    }
  }

  // Clean up filler verbs/particles from itemsRaw
  itemsRaw = itemsRaw
    .replace(/\b(?:ne|ka|ki|ke|se|ko|liya|liye|diya|diye|mila|mile|likho|likh\s*do|karo|kar\s*do|hai|hain|mein|me|rupaye|rupees|rs)\b/gi, ' ')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Clean up customerName
  customerName = customerName
    .replace(/\b(?:ne|ka|ki|ke|se|ko|hai|hain|rupaye|rupees)\b/gi, ' ')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!customerName) {
    customerName = 'Walk-in Customer';
  } else {
    customerName = toTitleCase(customerName);
  }

  const formattedItems = itemsRaw ? toTitleCase(itemsRaw) : 'General Kirana Items';

  return {
    customerName,
    items: formattedItems,
  };
}

export function parseHinglishTranscript(
  rawTranscript: string,
  existingEntries: LedgerEntry[] = []
): ParsedHinglishResult | null {
  const trimmed = rawTranscript.trim();
  if (!trimmed) return null;

  const normalized = normalizeTranscript(trimmed);

  // 1. Check if the user is correcting the latest/matching entry
  if (isSelfCorrection(normalized, existingEntries)) {
    const correction = parseCorrection(normalized, existingEntries);
    if (
      correction.updates.amount !== undefined ||
      correction.updates.paymentType !== undefined ||
      correction.updates.customerName !== undefined
    ) {
      return correction;
    }
  }

  // 2. Otherwise parse as a new ledger entry
  const { amount, matchedToken } = extractAmount(normalized);
  const paymentType = extractPaymentType(normalized) ?? 'Cash';
  const { customerName, items } = extractCustomerAndItems(normalized, matchedToken);

  const createAction: ParsedCreateAction = {
    kind: 'create',
    customerName,
    items,
    amount: amount ?? 0,
    paymentType,
  };

  return createAction;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatEntryTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (isToday) {
    return `Today · ${timeStr}`;
  }

  const dateStr = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  return `${dateStr} · ${timeStr}`;
}

export function buildWhatsAppReminder(entry: LedgerEntry): string {
  const amountFormatted = formatINR(entry.amount);
  const itemsText = entry.items && entry.items !== 'General Kirana Items' ? ` (${entry.items})` : '';
  return `Namaste ${entry.customerName} ji, BolKhata se yaad dila rahe hain — aapka ${amountFormatted}${itemsText} udhaar baaki hai. Kripya suvidha anusar payment kar dein. Dhanyavaad!`;
}
