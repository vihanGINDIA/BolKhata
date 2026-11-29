import {
  CustomerAccountSummary,
  CustomerUdhaarSummary,
  LedgerEntry,
  ParsedCorrectionAction,
  ParsedCreateAction,
  ParsedHinglishResult,
  ParsedQueryAction,
  ParsedRepaymentAction,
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
  [/वापस कर दिए|वापस कर दिया|वापस दिया|वापस दिए|वापस दे दिए|वापस आ गए|वापस आ गया|वापस मिला|वापस मिले|लौटा दिए|लौटा दिया|चुका दिए|चुका दिया/g, 'wapas diye'],
  [/वापस|लौटा|लौटाया|लौटाए|चुकता|जमा/g, 'wapas'],
  [/दिए|दिया|दे दिए|दे दिया/g, 'diye'],
  [/कितना|कितने/g, 'kitna'],
  [/दिखाओ|बताओ/g, 'dikhao'],
  [/सब|सभी/g, 'sab'],
  [/पूरा|पूरे|पूरी|सारा|सारे|सारी|तमाम/g, 'poora'],
  [/पैसे|पैसा/g, 'paise'],
  [/का|के|की/g, 'ka'],
  [/ने/g, 'ne'],
  [/से/g, 'se'],
  [/को/g, 'ko'],
  [/और/g, 'aur'],
  [/नाम/g, 'naam'],
  [/गलत/g, 'galat'],
  [/है|हैं/g, 'hai'],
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

const SPOKEN_NUMBER_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bdedh\s+sau\b/gi, '150'],
  [/\bdhai\s+sau\b/gi, '250'],
  [/\bsaadhe\s+teen\s+sau\b/gi, '350'],
  [/\bsaadhe\s+chaar\s+sau\b/gi, '450'],
  [/\bsaadhe\s+paanch\s+sau\b/gi, '550'],
  [/\bdedh\s*(?:haz[a]+r|hajar)\b/gi, '1500'],
  [/\bdhai\s*(?:haz[a]+r|hajar)\b/gi, '2500'],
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
  'owe',
  'likhlo',
  'likho',
];

const CASH_KEYWORDS = [
  'cash',
  'nakad',
  'nagad',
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

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTranscript(raw: string): string {
  let text = raw.trim();

  // Strip thousands commas in numbers: e.g. "1,500" -> "1500", "1,00,000" -> "100000"
  text = text.replace(/(?<=\d),(?=\d)/g, '');

  text = text.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);

  // Common Hindi numbers in Devanagari text (No \b because JavaScript \b does NOT match Unicode Hindi word boundaries!)
  const devanagariNumberReplacements: Array<[RegExp, string]> = [
    [/एक/g, ' 1 '],
    [/दो/g, ' 2 '],
    [/तीन/g, ' 3 '],
    [/चार/g, ' 4 '],
    [/पांच|पाँच/g, ' 5 '],
    [/छह|छः/g, ' 6 '],
    [/सात/g, ' 7 '],
    [/आठ/g, ' 8 '],
    [/नौ/g, ' 9 '],
    [/दस/g, ' 10 '],
    [/ग्यारह/g, ' 11 '],
    [/बारह/g, ' 12 '],
    [/तेरह/g, ' 13 '],
    [/चौदह/g, ' 14 '],
    [/पंद्रह|पन्द्रह/g, ' 15 '],
    [/सोलह/g, ' 16 '],
    [/सत्रह/g, ' 17 '],
    [/अट्ठारह|अठारह/g, ' 18 '],
    [/उन्नीस/g, ' 19 '],
    [/बीस/g, ' 20 '],
    [/पच्चीस/g, ' 25 '],
    [/तीस/g, ' 30 '],
    [/चालीस/g, ' 40 '],
    [/पचास/g, ' 50 '],
    [/साठ/g, ' 60 '],
    [/सत्तर/g, ' 70 '],
    [/अस्सी/g, ' 80 '],
    [/नब्बे/g, ' 90 '],
    [/डेढ़|डेढ/g, ' dedh '],
    [/ढाई/g, ' dhai '],
    [/साढ़े|साढे/g, ' saadhe '],
    [/हज़ार|हजार|हजारा/g, ' hazar '],
    [/सौ/g, ' sau '],
    [/लाख|लाखा/g, ' lakh '],
  ];

  for (const [pattern, replacement] of devanagariNumberReplacements) {
    text = text.replace(pattern, replacement);
  }

  // Common English & Hindi/Hinglish phrases for money returned / repayment / credit reset
  text = text.replace(
    /\b(?:have been returned|has been returned|has returned|returned back|paid back|got back|gave back|received back)\b/gi,
    ' wapas diye '
  );
  // Hinglish variants for lauta diye / lautaye / chuka diye / wapas diye
  text = text.replace(
    /\b(?:lauta\s+diye|lauta\s+diya|louta\s+diye|louta\s+diya|lautaye|loutaye|lautaya|loutaya|chuka\s+diye|chuka\s+diya|chukaye|chukaya)\b/gi,
    ' wapas diye '
  );
  text = text.replace(
    /\b(?:lauta|louta|lautai)\b/gi,
    ' wapas '
  );

  for (const [pattern, replacement] of DEVANAGARI_KEYWORD_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }

  // Spoken English compound numbers (e.g. "twelve hundred", "five thousand", "one thousand two hundred")
  text = text.replace(/\b(?:one|1)\s*thousand\s*(?:and\s*)?(?:two|2)\s*hundred\b/gi, ' 1200 ');
  text = text.replace(/\b(?:one|1)\s*thousand\s*(?:and\s*)?(?:five|5)\s*hundred\b/gi, ' 1500 ');
  text = text.replace(/\btwelve\s*hundred\b/gi, ' 1200 ');
  text = text.replace(/\bfifteen\s*hundred\b/gi, ' 1500 ');
  text = text.replace(/\beleven\s*hundred\b/gi, ' 1100 ');
  text = text.replace(/\bthirteen\s*hundred\b/gi, ' 1300 ');
  text = text.replace(/\bfourteen\s*hundred\b/gi, ' 1400 ');
  text = text.replace(/\bsixteen\s*hundred\b/gi, ' 1600 ');
  text = text.replace(/\bseventeen\s*hundred\b/gi, ' 1700 ');
  text = text.replace(/\beighteen\s*hundred\b/gi, ' 1800 ');
  text = text.replace(/\bnineteen\s*hundred\b/gi, ' 1900 ');
  text = text.replace(/\btwo\s*thousand\s*(?:and\s*)?(?:five|5)\s*hundred\b/gi, ' 2500 ');
  text = text.replace(/\btwenty\s*five\s*hundred\b/gi, ' 2500 ');

  // Standard English words for single & tens thousands
  text = text.replace(/\bone\s*thousand\b/gi, ' 1000 ');
  text = text.replace(/\btwo\s*thousand\b/gi, ' 2000 ');
  text = text.replace(/\bthree\s*thousand\b/gi, ' 3000 ');
  text = text.replace(/\bfour\s*thousand\b/gi, ' 4000 ');
  text = text.replace(/\bfive\s*thousand\b/gi, ' 5000 ');
  text = text.replace(/\bsix\s*thousand\b/gi, ' 6000 ');
  text = text.replace(/\bseven\s*thousand\b/gi, ' 7000 ');
  text = text.replace(/\beight\s*thousand\b/gi, ' 8000 ');
  text = text.replace(/\bnine\s*thousand\b/gi, ' 9000 ');
  text = text.replace(/\bten\s*thousand\b/gi, ' 10000 ');
  text = text.replace(/\btwenty\s*thousand\b/gi, ' 20000 ');
  text = text.replace(/\bthirty\s*thousand\b/gi, ' 30000 ');
  text = text.replace(/\bforty\s*thousand\b/gi, ' 40000 ');
  text = text.replace(/\bfifty\s*thousand\b/gi, ' 50000 ');

  // English hundred words
  text = text.replace(/\bone\s*hundred\b/gi, ' 100 ');
  text = text.replace(/\btwo\s*hundred\b/gi, ' 200 ');
  text = text.replace(/\bthree\s*hundred\b/gi, ' 300 ');
  text = text.replace(/\bfour\s*hundred\b/gi, ' 400 ');
  text = text.replace(/\bfive\s*hundred\b/gi, ' 500 ');
  text = text.replace(/\bsix\s*hundred\b/gi, ' 600 ');
  text = text.replace(/\bseven\s*hundred\b/gi, ' 700 ');
  text = text.replace(/\beight\s*hundred\b/gi, ' 800 ');
  text = text.replace(/\bnine\s*hundred\b/gi, ' 900 ');

  // Special fractional expressions
  text = text.replace(/\bdedh\s*(?:haz[a]+r|hajar)\b/gi, ' 1500 ');
  text = text.replace(/\bdhai\s*(?:haz[a]+r|hajar)\b/gi, ' 2500 ');
  text = text.replace(/\bdedh\s*sau\b/gi, ' 150 ');
  text = text.replace(/\bdhai\s*sau\b/gi, ' 250 ');

  // Romanized Hinglish base number words (MUST convert to digits BEFORE multiplier rules!)
  // Order: compound tens first, then teens, then single digits, so "ikkees" doesn't match "ek"
  const hinglishNumberReplacements: Array<[RegExp, string]> = [
    [/\b(?:pachaas|pachas)\b/gi, ' 50 '],
    [/\b(?:chalees|chalis)\b/gi, ' 40 '],
    [/\b(?:paitees|paitis)\b/gi, ' 35 '],
    [/\b(?:tees|tis)\b/gi, ' 30 '],
    [/\b(?:pachees|pachis)\b/gi, ' 25 '],
    [/\b(?:chaubees|chaubis)\b/gi, ' 24 '],
    [/\b(?:teyees|teees|teis)\b/gi, ' 23 '],
    [/\b(?:baaees|baais)\b/gi, ' 22 '],
    [/\b(?:ikkees|ikkis)\b/gi, ' 21 '],
    [/\b(?:bees|bis)\b/gi, ' 20 '],
    [/\b(?:unnis|unnees)\b/gi, ' 19 '],
    [/\b(?:athaarah|atthaarah|atharah)\b/gi, ' 18 '],
    [/\b(?:satrah|satra)\b/gi, ' 17 '],
    [/\b(?:solah|sola)\b/gi, ' 16 '],
    [/\b(?:pandrah|pandra)\b/gi, ' 15 '],
    [/\b(?:chaudah|chauda)\b/gi, ' 14 '],
    [/\b(?:terah|tera)\b/gi, ' 13 '],
    [/\b(?:barah|bara)\b/gi, ' 12 '],
    [/\b(?:gyarah|gyara)\b/gi, ' 11 '],
    [/\b(?:das|dus)\b/gi, ' 10 '],
    [/\b(?:nau)\b/gi, ' 9 '],
    [/\b(?:aath|ath)\b/gi, ' 8 '],
    [/\b(?:saat)\b/gi, ' 7 '],
    [/\b(?:chhe|chhah|che)\b/gi, ' 6 '],
    [/\b(?:paanch|panch)\b/gi, ' 5 '],
    [/\b(?:chaar|char)\b/gi, ' 4 '],
    [/\b(?:teen)\b/gi, ' 3 '],
    [/\b(?:do)\b/gi, ' 2 '],
    [/\b(?:ek)\b/gi, ' 1 '],
    [/\b(?:saath)\b/gi, ' 60 '],
    [/\b(?:sattar)\b/gi, ' 70 '],
    [/\b(?:assi)\b/gi, ' 80 '],
    [/\b(?:nabbe)\b/gi, ' 90 '],
  ];

  for (const [pattern, replacement] of hinglishNumberReplacements) {
    text = text.replace(pattern, replacement);
  }

  // English thousand & hundred multipliers: e.g. "50 thousand" -> 50000, "12 hundred" -> 1200
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*thousand\b/gi, (_, n) => String(Math.round(parseFloat(n) * 1000)));
  text = text.replace(/\b(\d+)\s*hundred\b/gi, (_, n) => String(parseInt(n, 10) * 100));

  // Multiply any number + lakh (supports 1 lakh, 2 lakh, 10 lakh, 1.5 lakh etc.)
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*lakh\b/gi, (_, n) => String(Math.round(parseFloat(n) * 100000)));

  // Multiply any number + hazar (supports 1 hazar, 12 hazar, 15 hazar, 25 hazar, 50 hazar, 99 hazar)
  text = text.replace(/\b(\d+(?:\.\d+)?)\s*(?:haz[a]+r|hajar)\b/gi, (_, n) => String(Math.round(parseFloat(n) * 1000)));

  // Multiply any number + sau (e.g. "12 sau" -> 1200, "15 sau" -> 1500, "5 sau" -> 500)
  text = text.replace(/\b(\d+)\s*sau\b/gi, (_, n) => String(parseInt(n, 10) * 100));

  // Standalone units (only when not preceded by digits!)
  text = text.replace(/\blakh\b/gi, ' 100000 ');
  text = text.replace(/\b(?:haz[a]+r|hajar)\b/gi, ' 1000 ');
  text = text.replace(/\bsau\b/gi, ' 100 ');

  for (const [pattern, replacement] of SPOKEN_NUMBER_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/₹\s*/g, '₹');
  text = text.replace(/[,;:]+/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

function toTitleCase(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (/^(aur|and|ke|ka|ki)$/i.test(word)) return word.toLowerCase();
      if (/^\d+(kg|g|gm|l|ml|ltr)$/i.test(word)) return word;
      if (/^[\u0900-\u097F]/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

const CUSTOMER_NAME_FILLERS = new Set([
  'rupee', 'rupees', 'rupaye', 'rupaya', 'rs', 'inr', 'da', 'se', 'sa',
  'ne', 'ka', 'ki', 'ke', 'ko', 'ji', 'bhai', 'bhaiya', 'didi', 'aunty', 'uncle',
  'customer', 'walkin', 'walk', 'cash', 'udhaar', 'udhar', 'credit', 'paid',
  'returned', 'return', 'wapas', 'diye', 'diya', 'jama', 'have', 'has', 'been',
  'aata', 'atta', 'chawal', 'rice', 'tel', 'oil', 'doodh', 'milk', 'bread',
  'chai', 'tea', 'chini', 'cheeni', 'sugar', 'daal', 'dal', 'namak', 'salt',
  'biscuit', 'biscuits', 'sabun', 'soap', 'saman', 'saaman', 'groceries',
  'grocery', 'maggi', 'eggs', 'ande', 'paneer', 'dahi', 'ghee', 'chips', 'masala',
]);

function cleanCustomerName(candidate: string): string {
  const words = candidate
    .split(/\s+/)
    .map((word) => word.replace(/^[,.'’\-]+|[,.'’\-]+$/g, ''))
    .filter(Boolean)
    .filter((word) => {
      const key = word.toLowerCase().replace(/[^\u0900-\u097Fa-z]/g, '');
      return key.length > 0 && !CUSTOMER_NAME_FILLERS.has(key);
    });

  // A short second token is usually a recognition artifact (for example, "Malika K").
  // Keep a second name only when it has at least four letters/code points.
  const nameParts = words.slice(0, 2).filter((word, index) => {
    const letters = Array.from(word.replace(/[^\u0900-\u097Fa-z]/gi, ''));
    return letters.length > 3 && (index === 0 || letters.length > 3);
  });

  if (nameParts.length === 0) return 'Walk-in Customer';
  return toTitleCase(nameParts.join(' '));
}

function extractPaymentType(normalized: string): PaymentType | undefined {
  const lower = normalized.toLowerCase();

  const udhaarNahiCash =
    /\b(?:udhaar|udhar|baaki|baki|credit)\s+nahi\b.*\b(?:cash|nakad|nagad|upi|gpay|paytm|phonepe|online)\b/i;
  if (udhaarNahiCash.test(lower)) return 'Cash';

  const cashNahiUdhaar =
    /\b(?:cash|nakad|nagad|online|upi)\s+nahi\b.*\b(?:udhaar|udhar|baaki|baki|khata|credit)\b/i;
  if (cashNahiUdhaar.test(lower)) return 'Udhaar';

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

function extractAmount(normalized: string): { amount: number | null; matchedToken: string | null } {
  // Strip thousands commas in numbers: e.g. "1,000" -> "1000"
  const clean = normalized.replace(/(?<=\d),(?=\d)/g, '');

  const explicitCurrency =
    clean.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d{1,2})?)/i) ||
    clean.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupaye|rupees|rupee|rs\.?|\/-)/i);

  if (explicitCurrency && explicitCurrency[1]) {
    const val = Math.round(parseFloat(explicitCurrency[1]));
    if (!Number.isNaN(val) && val > 0) {
      return { amount: val, matchedToken: explicitCurrency[0] };
    }
  }

  const withoutQuantities = clean.replace(
    new RegExp(`\\b\\d+(?:\\.\\d+)?\\s*[-]?\\s*${QUANTITY_UNITS}\\b`, 'gi'),
    ' '
  );
  const withoutPackCounts = withoutQuantities.replace(/\b\d+-(?:pack|pcs|pc|kg|gm|ml|ltr)\b/gi, ' ');

  const allNumbers = [...withoutPackCounts.matchAll(/\b(\d{1,8})\b/g)];
  if (allNumbers.length === 0) {
    return { amount: null, matchedToken: null };
  }

  for (const match of allNumbers) {
    const numStr = match[1];
    const after = withoutPackCounts.slice((match.index ?? 0) + numStr.length).trim().toLowerCase();
    if (
      /^(?:ka|ke|ki|udhaar|udhar|baaki|cash|nakad|karo|kar|hai|liya|diya|diye|mila|wapas|returned|back|jama)\b/.test(
        after
      )
    ) {
      const val = parseInt(numStr, 10);
      if (val > 0) return { amount: val, matchedToken: numStr };
    }
  }

  const lastMatch = allNumbers[allNumbers.length - 1];
  const val = parseInt(lastMatch[1], 10);
  return Number.isNaN(val) || val <= 0
    ? { amount: null, matchedToken: null }
    : { amount: val, matchedToken: lastMatch[1] };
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

/**
 * 1. Detect Voice Query / Filter intent:
 *    e.g., "Ramesh ka kitna baaki hai?", "show udhaar", "show cash", "show all", "check Suresh balance"
 */
function detectVoiceQuery(
  normalized: string,
  existingEntries: LedgerEntry[]
): ParsedQueryAction | null {
  const lower = normalized.toLowerCase().replace(/[?!.]+$/g, '').trim();

  // Pure filter commands
  if (/^(?:show|filter|open|view|dikhao|batao)\s+(?:only\s+)?(?:all|sab|sabhi|entries|khata)$/i.test(lower) || /^(?:all\s+entries|clear\s+filter|reset\s+filter|sab\s+dikhao)$/i.test(lower)) {
    return { kind: 'query', filterType: 'All' };
  }
  if (/^(?:show|filter|only|dikhao|batao)\s+(?:only\s+)?(?:udhaar|udhar|credit|pending|baaki|baki)(?:\s+dikhao|\s+entries)?$/i.test(lower) || /^(?:udhaar|baaki|pending)\s+(?:dikhao|batao|list)$/i.test(lower)) {
    return { kind: 'query', filterType: 'Udhaar' };
  }
  if (/^(?:show|filter|only|dikhao|batao)\s+(?:only\s+)?(?:cash|nakad|nagad)(?:\s+dikhao|\s+entries)?$/i.test(lower) || /^(?:cash|nakad)\s+(?:dikhao|batao|list)$/i.test(lower)) {
    return { kind: 'query', filterType: 'Cash' };
  }

  // Customer balance query: "Ramesh ka kitna baaki hai", "how much does Ramesh owe", "Ramesh balance", "Ramesh udhaar dikhao"
  const isBalanceQuestion =
    /\b(?:kitna|kitne|how\s+much|balance|hisab|hisaab|owe|owes|total)\b/i.test(lower) ||
    /\b(?:baaki\s+hai|baki\s+hai|udhaar\s+hai|pending\s+hai|dikhao|batao|check)\b/i.test(lower);

  const hasNumber = /\b\d+\b/.test(lower);
  if (isBalanceQuestion && !hasNumber) {
    const matchedHint = findMatchingEntryHint(normalized, existingEntries);
    if (matchedHint) {
      return { kind: 'query', filterType: 'Udhaar', customerQuery: matchedHint };
    }

    // Extract leading customer name before "ka/ki/ke/balance/owe/udhaar"
    const nameMatch =
      normalized.match(/^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z\s.'-]{1,28}?)\s+(?:ka|ki|ke|owes?|balance|hisab|hisaab|udhaar|udhar|baaki|baki|kitna)\b/i) ||
      normalized.match(/(?:does|for|of|check|show)\s+([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z\s.'-]{1,24}?)\s+(?:owe|balance|udhaar|baaki|baki|pending)/i);

    if (nameMatch && nameMatch[1]) {
      const candidate = nameMatch[1]
        .replace(/\b(?:how|much|does|show|check|tell|me|what|is)\b/gi, '')
        .trim();
      if (candidate.length >= 2) {
        return { kind: 'query', filterType: 'Udhaar', customerQuery: toTitleCase(candidate) };
      }
    }
  }

  return null;
}

/**
 * 2. Detect Self-Correction intent:
 *    e.g., "nahi 200 karo", "make it 200", "cash nahi udhaar", "nahi 500 nahi 450 karo"
 */
function isSelfCorrection(normalized: string, existingEntries: LedgerEntry[]): boolean {
  if (existingEntries.length === 0) return false;
  const lower = normalized.toLowerCase();

  const hasCorrectionVerb =
    /\b(?:kar\s*do|kardo|karo|badal\s*do|badlo|change|update|fix|theek\s*karo|sahi\s*karo|make\s+it|set\s+(?:it\s+)?to|convert\s+to)\b/i.test(
      lower
    );
  const hasNegationCorrection =
    /\b(?:nahi|nai|galat|sorry|actually|oops|matlab|instead)\b/i.test(lower);
  const hasReplacementPattern =
    /\b\d+\s+(?:nahi|nai|ki\s+jagah|se|to)\s+\d+\b/i.test(lower) ||
    /\b(?:udhaar|udhar|cash|nakad|credit)\s+(?:nahi|nai|ki\s+jagah|to)\s+(?:udhaar|udhar|cash|nakad|credit)\b/i.test(
      lower
    );

  if (hasReplacementPattern) return true;

  if (hasCorrectionVerb && (hasNegationCorrection || lower.split(/\s+/).length <= 8)) {
    return true;
  }

  if (
    hasNegationCorrection &&
    (/\d+/.test(lower) || /\b(?:cash|udhaar|udhar|baaki|credit)\b/i.test(lower))
  ) {
    const hasNewSaleCue =
      /\b(?:liya|khareeda|bheja|saman|aata|atta|doodh|bread|chai|sugar|chini|oil|tel)\b/i.test(
        lower
      );
    if (!hasNewSaleCue) return true;
  }

  return false;
}

function parseCorrection(
  normalized: string,
  existingEntries: LedgerEntry[]
): ParsedCorrectionAction {
  const lower = normalized.toLowerCase();
  const updates: ParsedCorrectionAction['updates'] = {};
  const changedParts: string[] = [];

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

  const paymentType = extractPaymentType(normalized);
  if (paymentType) {
    updates.paymentType = paymentType;
    changedParts.push(`Type → ${paymentType}`);
  }

  const nameCorrectionMatch =
    normalized.match(
      /\bnaam\s+([\u0900-\u097Fa-zA-Z]+(?:\s+(?:ji|bhai|didi|aunty|uncle|sharma|verma|gupta|singh))?)/i
    ) ||
    normalized.match(
      /\b([\u0900-\u097Fa-zA-Z]{2,})\s+nahi\s+([\u0900-\u097Fa-zA-Z]{2,}(?:\s+(?:ji|bhai|didi|aunty|uncle))?)\s+(?:hai|karo|kar\s*do)/i
    );

  if (nameCorrectionMatch) {
    const newName = nameCorrectionMatch[2] || nameCorrectionMatch[1];
    if (newName && !/^(udhaar|udhar|cash|nakad|karo|hai|credit)$/i.test(newName.trim())) {
      updates.customerName = cleanCustomerName(newName.trim());
      changedParts.push(`Name → ${updates.customerName}`);
    }
  }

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

/**
 * 3. Detect Repayment / Settlement intent:
 *    e.g., "Ramesh ne 100 wapas diye", "Ramesh paid 100", "Ramesh settled 100", "Ramesh 100 jama"
 */
function detectRepayment(
  normalized: string,
  existingEntries: LedgerEntry[]
): ParsedRepaymentAction | null {
  const lower = normalized.toLowerCase();

  const hasStrongRepaymentWord =
    /\b(?:wapas|vaapas|wapis|lauta|louta|lautaye|loutaye|lautaya|chuka|chukaye|chukaya|jama|settled|settle|chukta|repay|repayment|returned|return|gave\s+back|paid\s+back|clear\s+kiya|cleared)\b/i.test(
      lower
    );
  const hasPaidWord = /\b(?:paid|de\s+diye|wapas\s+diye|lauta\s+diye|lauta\s+diya|chuka\s+diye|jama\s+kiye)\b/i.test(lower);
  const isRepaymentWindowRequest = /^(?:repayment|repay|return|returned|return\s+window|udhaar\s+wapas|udhar\s+wapas|wapas|vapas)$/i.test(lower.trim());

  const isFullSettlement =
    /\b(?:poora|pura|poore|pure|saara|sara|saare|sare|full|complete|all)\s*(?:udhaar|udhar|baaki|baki|balance|hisab|paise|paisa|rupaye|money)?\b/i.test(
      lower
    ) && (hasStrongRepaymentWord || hasPaidWord);

  if (!hasStrongRepaymentWord && !hasPaidWord && !isRepaymentWindowRequest) return null;

  // If someone says "Suresh paid 120 cash for doodh", that's a Cash sale unless they have no item words or used a strong repayment verb
  const hasShopItemWord =
    /\b(?:aata|atta|chawal|rice|tel|oil|doodh|milk|bread|chai|tea|chini|cheeni|sugar|daal|dal|namak|salt|biscuit|sabun|soap|maggi|eggs|ande|paneer|dahi|ghee|for\s+[a-z]+)\b/i.test(
      lower
    );
  if (!hasStrongRepaymentWord && hasShopItemWord) {
    return null;
  }

  const { amount } = extractAmount(normalized);
  if (amount === null && !isFullSettlement && !isRepaymentWindowRequest) return null;

  const matchedCustomer = findMatchingEntryHint(normalized, existingEntries);
  let customerName = matchedCustomer || '';

  if (!customerName) {
    const nameMatch =
      normalized.match(
        /^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z\s.'-]{1,28}?)[,\s]+(?:\d+|₹|rs|ne|se|ko|ka|ke|paid|gave|settled|returned|repaid|cleared|wapas|poora|pura|all|full)/i
      ) ||
      normalized.match(
        /^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z\s.'-]{1,28}?)\s+(?:ne|se|ko|ka|ke|paid|gave|settled|returned|repaid|cleared|\d)/i
      );

    if (nameMatch && nameMatch[1]) {
      const candidate = nameMatch[1].trim();
      const notNameWords = /^(wapas|diye|paid|returned|jama|rupaye|rupees|rs|cash|udhaar|udhar|have|has|been|poora|pura|all|full)$/i;
      if (!notNameWords.test(candidate)) {
        customerName = cleanCustomerName(candidate);
        if (customerName === 'Walk-in Customer') customerName = '';
      }
    }
  }

  // customerName remains '' if no customer was stated (e.g. "₹400 have been returned", "400 wapas aa gaye")
  return {
    kind: 'repayment',
    customerName,
    amount,
    isFullSettlement,
  };
}

function extractCustomerAndItems(
  normalized: string,
  amountToken: string | null
): { customerName: string; items: string } {
  let working = normalized;

  working = working.replace(/(?:₹|rs\.?|inr)\s*\d+(?:[.,]\d{1,2})?/gi, ' ');
  working = working.replace(/\b\d+(?:[.,]\d{1,2})?\s*(?:rupaye|rupees|rupee|rs\.?|\/-)\b/gi, ' ');
  if (amountToken) {
    const escaped = escapeRegex(amountToken);
    working = working.replace(new RegExp(`\\b${escaped}\\b`, 'i'), ' ');
  }

  const allPaymentWords = [...UDHAAR_KEYWORDS, ...CASH_KEYWORDS, 'google pay', 'paid'];
  for (const kw of allPaymentWords) {
    working = working.replace(new RegExp(`\\b${escapeRegex(kw)}\\b`, 'gi'), ' ');
  }

  working = working.replace(/\s+/g, ' ').trim();

  let customerName = '';
  let itemsRaw = working;

  const explicitCustomerMatch = working.match(
    /^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z\s.'-]{1,28}?)\s+(?:ne|ka|ki|ke|se|ko)\b(.*)$/i
  );

  if (explicitCustomerMatch) {
    customerName = explicitCustomerMatch[1].trim();
    itemsRaw = explicitCustomerMatch[2].trim();
  } else {
    const honorificMatch = working.match(
      /^([\u0900-\u097Fa-zA-Z][\u0900-\u097Fa-zA-Z.'-]{1,20}\s+(?:ji|bhai|bhaiya|didi|aunty|uncle|sahab|sir|madam|kirana|store))\b(.*)$/i
    );

    if (honorificMatch) {
      customerName = honorificMatch[1].trim();
      itemsRaw = honorificMatch[2].trim();
    } else {
      const trailingNameMatch = working.match(
        /^(.*?)\b([\u0900-\u097Fa-zA-Z]{2,20})\s+(?:se|ko|ka)$/i
      );
      if (trailingNameMatch && trailingNameMatch[2]) {
        customerName = trailingNameMatch[2].trim();
        itemsRaw = trailingNameMatch[1].trim();
      } else {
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

  itemsRaw = itemsRaw
    .replace(
      /\b(?:ne|ka|ki|ke|se|ko|for|liya|liye|diya|diye|mila|mile|likho|likh\s*do|karo|kar\s*do|hai|hain|mein|me|rupaye|rupees|rs)\b/gi,
      ' '
    )
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  customerName = customerName
    .replace(/\b(?:ne|ka|ki|ke|se|ko|hai|hain|rupaye|rupees)\b/gi, ' ')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  customerName = cleanCustomerName(customerName);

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

  // 1. Voice Query / Filter ("Ramesh ka kitna baaki hai?", "show udhaar")
  const queryAction = detectVoiceQuery(normalized, existingEntries);
  if (queryAction) {
    return queryAction;
  }

  // 2. Self-Correction ("nahi 200 karo", "make it 200", "cash nahi udhaar")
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

  // 3. Repayment / Settlement ("Ramesh ne 100 wapas diye", "Ramesh paid 100")
  const repaymentAction = detectRepayment(normalized, existingEntries);
  if (repaymentAction) {
    return repaymentAction;
  }

  // 4. New Sale / Credit ("Ramesh ko 250 udhaar", "Suresh 120 cash", "Suresh 120" -> defaults to Cash)
  const { amount, matchedToken } = extractAmount(normalized);
  if (amount === null || amount <= 0) {
    return {
      kind: 'unrecognized',
      reason: `No amount or command recognized in "${trimmed}". Try "Ramesh ko 250 udhaar" or "Ramesh ne 100 wapas diye".`,
    };
  }

  const paymentType = extractPaymentType(normalized) ?? 'Cash';
  const { customerName, items } = extractCustomerAndItems(normalized, matchedToken);

  const createAction: ParsedCreateAction = {
    kind: 'create',
    customerName,
    items,
    amount,
    paymentType,
  };

  return createAction;
}

export function groupPendingUdhaarByCustomer(entries: LedgerEntry[]): CustomerUdhaarSummary[] {
  const map = new Map<string, CustomerUdhaarSummary>();

  for (const entry of entries) {
    if (entry.paymentType !== 'Udhaar' || entry.amount <= 0) continue;
    const key = entry.customerName.trim().toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.totalPending += entry.amount;
      existing.entryCount += 1;
    } else {
      map.set(key, {
        customerName: entry.customerName.trim(),
        totalPending: entry.amount,
        entryCount: 1,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.totalPending - a.totalPending);
}

export function groupAllCustomers(entries: LedgerEntry[]): CustomerAccountSummary[] {
  const map = new Map<string, CustomerAccountSummary>();

  for (const entry of entries) {
    const cleanName = entry.customerName.trim() || 'Walk-in Customer';
    const key = cleanName.toLowerCase();
    const existing = map.get(key);

    if (existing) {
      if (entry.paymentType === 'Udhaar') {
        existing.pendingUdhaar += entry.amount;
      } else {
        existing.totalCash += entry.amount;
      }
      existing.totalVolume += entry.amount;
      existing.entryCount += 1;
      if (new Date(entry.createdAt).getTime() > new Date(existing.lastVisit).getTime()) {
        existing.lastVisit = entry.createdAt;
      }
      existing.entries.push(entry);
    } else {
      map.set(key, {
        customerName: cleanName,
        pendingUdhaar: entry.paymentType === 'Udhaar' ? entry.amount : 0,
        totalCash: entry.paymentType === 'Cash' ? entry.amount : 0,
        totalVolume: entry.amount,
        entryCount: 1,
        lastVisit: entry.createdAt,
        entries: [entry],
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.pendingUdhaar !== a.pendingUdhaar) return b.pendingUdhaar - a.pendingUdhaar;
    return b.totalVolume - a.totalVolume;
  });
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

export function buildWhatsAppReminder(entry: LedgerEntry, shopName?: string): string {
  const amountFormatted = formatINR(entry.amount);
  const itemsText = entry.items && entry.items !== 'General Kirana Items' ? ` (${entry.items})` : '';
  const sender = shopName?.trim() ? `${shopName.trim()} (BolKhata)` : 'BolKhata';
  return `Namaste ${entry.customerName} ji, ${sender} se yaad dila rahe hain — aapka ${amountFormatted}${itemsText} udhaar baaki hai. Kripya suvidha anusar payment kar dein. Dhanyavaad!`;
}

export function buildCustomerSummaryReminder(
  customerName: string,
  totalPending: number,
  entryCount: number,
  shopName?: string
): string {
  const amountFormatted = formatINR(totalPending);
  const countNote = entryCount > 1 ? ` (${entryCount} entries)` : '';
  const sender = shopName?.trim() ? `${shopName.trim()} (BolKhata)` : 'BolKhata';
  return `Namaste ${customerName} ji, ${sender} se yaad dila rahe hain — aapka kul ${amountFormatted}${countNote} udhaar baaki hai. Kripya suvidha anusar payment kar dein. Dhanyavaad!`;
}

export function exportEntriesToCSV(entries: LedgerEntry[]): void {
  const headers = ['Date', 'Customer Name', 'Items / Notes', 'Payment Type', 'Amount (INR)'];
  const escapeCSV = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows = entries.map((e) => [
    escapeCSV(new Date(e.createdAt).toLocaleString('en-IN')),
    escapeCSV(e.customerName),
    escapeCSV(e.items),
    escapeCSV(e.paymentType),
    String(e.amount),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bolkhata-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

