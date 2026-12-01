/**
 * VyaparSetu Order & Dialogue Parser
 * Offline rule-based Hindi / Marathi / Hinglish parser with Levenshtein fuzzy matching,
 * spoken numeral conversion, unit normalization, relative/weekday date resolution,
 * item-level confidence scoring, and optional Gemini API enhancement returning the exact same JSON shape.
 */

const PRODUCT_LEXICON = [
  {
    id: 'chawal',
    name: 'Chawal (Rice)',
    defaultUnit: 'kg',
    synonyms: [
      'chawal', 'chaval', 'tandul', 'tandool', 'rice', 'basmati', 'kolam',
      'चावल', 'तांदूळ', 'तांदुल', 'भात'
    ]
  },
  {
    id: 'cheeni',
    name: 'Cheeni (Sugar)',
    defaultUnit: 'kg',
    synonyms: [
      'cheeni', 'chini', 'sakhar', 'saakhar', 'sugar', 'shakkar',
      'चीनी', 'शक्कर', 'साखर'
    ]
  },
  {
    id: 'atta',
    name: 'Atta (Wheat Flour)',
    defaultUnit: 'kg',
    synonyms: [
      'atta', 'aata', 'gehu', 'gehun', 'gahu', 'wheat', 'flour', 'peeth',
      'आटा', 'गेहूं', 'गेहू', 'गहू', 'पीठ'
    ]
  },
  {
    id: 'tel',
    name: 'Cooking Tel (Oil)',
    defaultUnit: 'litre',
    synonyms: [
      'tel', 'oil', 'soyabean', 'sunflower', 'phalli', 'moongfali',
      'तेल', 'ऑयल'
    ]
  },
  {
    id: 'dal',
    name: 'Toor Dal (Lentils)',
    defaultUnit: 'kg',
    synonyms: [
      'dal', 'daal', 'toor', 'tur', 'moong', 'chana', 'lentil', 'lentils',
      'दाल', 'डाळ', 'तूर', 'मूंग'
    ]
  },
  {
    id: 'namak',
    name: 'Namak (Salt)',
    defaultUnit: 'kg',
    synonyms: [
      'namak', 'meeth', 'mith', 'salt',
      'नमक', 'मीठ'
    ]
  },
  {
    id: 'saboon',
    name: 'Saboon (Soap)',
    defaultUnit: 'pack',
    synonyms: [
      'saboon', 'sabun', 'saban', 'soap',
      'साबुन', 'साबण', 'सोप'
    ]
  },
  {
    id: 'chai_patti',
    name: 'Chai Patti (Tea)',
    defaultUnit: 'kg',
    synonyms: [
      'chai patti', 'chaipatti', 'chai', 'chaha', 'tea', 'patti',
      'चाय पत्ती', 'चायपत्ती', 'चाय', 'चहा पत्ती', 'चहा'
    ]
  }
];

const SPOKEN_NUMBERS = {
  aadha: 0.5, ardha: 0.5, 'आधा': 0.5, 'अर्धा': 0.5,
  ek: 1, one: 1, 'एक': 1,
  dedh: 1.5, 'डेढ़': 1.5, 'दीड': 1.5,
  do: 2, don: 2, two: 2, 'दो': 2, 'दोन': 2,
  dhai: 2.5, adich: 2.5, 'ढाई': 2.5, 'अडीच': 2.5,
  teen: 3, tin: 3, three: 3, 'तीन': 3,
  char: 4, chaar: 4, four: 4, 'चार': 4,
  paanch: 5, panch: 5, pach: 5, five: 5, 'पांच': 5, 'पाँच': 5, 'पाच': 5,
  chhah: 6, che: 6, chhe: 6, saha: 6, six: 6, 'छह': 6, 'सहा': 6,
  saat: 7, sat: 7, seven: 7, 'सात': 7,
  aath: 8, ath: 8, eight: 8, 'आठ': 8,
  nau: 9, nav: 9, nine: 9, 'नौ': 9, 'नऊ': 9,
  das: 10, daha: 10, ten: 10, 'दस': 10, 'दहा': 10,
  gyarah: 11, akra: 11, eleven: 11, 'ग्यारह': 11, 'अकरा': 11,
  barah: 12, bara: 12, twelve: 12, 'बारह': 12, 'बारा': 12,
  pandra: 15, pandrah: 15, pandhra: 15, fifteen: 15, 'पंद्रह': 15, 'पंधरा': 15,
  bees: 20, bis: 20, vees: 20, vis: 20, twenty: 20, 'बीस': 20, 'वीस': 20,
  pachees: 25, pachis: 25, panchvis: 25, 'पच्चीस': 25, 'पंचवीस': 25,
  tees: 30, tis: 30, thirty: 30, 'तीस': 30,
  paintees: 35, pashtis: 35, 'पैंतीस': 35, 'पस्तीस': 35,
  chalees: 40, chalis: 40, chaalis: 40, forty: 40, 'चालीस': 40, 'चाळीस': 40,
  pachas: 50, pachaas: 50, pannas: 50, fifty: 50, 'पचास': 50, 'पन्नास': 50,
  saath: 60, sath: 60, sixty: 60, 'साठ': 60,
  sattar: 70, seventy: 70, 'सत्तर': 70,
  assi: 80, aisi: 80, eighty: 80, 'अस्सी': 80, 'ऐंशी': 80,
  nabbe: 90, navvad: 90, ninety: 90, 'नब्बे': 90, 'नव्वद': 90,
  sau: 100, shambhar: 100, hundred: 100, 'सौ': 100, 'शंभर': 100,
  'दोंसौ': 200, dosau: 200
};

const UNIT_MAP = {
  kilo: { unit: 'kg', multiplier: 1 },
  kg: { unit: 'kg', multiplier: 1 },
  kgs: { unit: 'kg', multiplier: 1 },
  kilogram: { unit: 'kg', multiplier: 1 },
  kilograms: { unit: 'kg', multiplier: 1 },
  'किलो': { unit: 'kg', multiplier: 1 },
  'केजी': { unit: 'kg', multiplier: 1 },

  quintal: { unit: 'kg', multiplier: 100 },
  kwintal: { unit: 'kg', multiplier: 100 },
  quintals: { unit: 'kg', multiplier: 100 },
  'क्विंटल': { unit: 'kg', multiplier: 100 },

  litre: { unit: 'litre', multiplier: 1 },
  litres: { unit: 'litre', multiplier: 1 },
  liter: { unit: 'litre', multiplier: 1 },
  liters: { unit: 'litre', multiplier: 1 },
  ltr: { unit: 'litre', multiplier: 1 },
  ltrs: { unit: 'litre', multiplier: 1 },
  'लीटर': { unit: 'litre', multiplier: 1 },
  'लिटर': { unit: 'litre', multiplier: 1 },

  packet: { unit: 'pack', multiplier: 1 },
  packets: { unit: 'pack', multiplier: 1 },
  pack: { unit: 'pack', multiplier: 1 },
  packs: { unit: 'pack', multiplier: 1 },
  pkt: { unit: 'pack', multiplier: 1 },
  puda: { unit: 'pack', multiplier: 1 },
  'पैकेट': { unit: 'pack', multiplier: 1 },
  'पुडा': { unit: 'pack', multiplier: 1 },

  dozen: { unit: 'pack', multiplier: 12 },
  dozens: { unit: 'pack', multiplier: 12 },
  darjan: { unit: 'pack', multiplier: 12 },
  'दर्जन': { unit: 'pack', multiplier: 12 },
  'डझन': { unit: 'pack', multiplier: 12 }
};

const WEEKDAYS = {
  sunday: 0, ravivar: 0, ravivaar: 0, itwaar: 0, 'रविवार': 0,
  monday: 1, somvar: 1, somvaar: 1, 'सोमवार': 1,
  tuesday: 2, mangalvar: 2, mangalvaar: 2, 'मंगलवार': 2, 'मंगळवार': 2,
  wednesday: 3, budhvar: 3, budhvaar: 3, 'बुधवार': 3,
  thursday: 4, guruvar: 4, guruvaar: 4, brihaspativar: 4, 'गुरुवार': 4,
  friday: 5, shukrawar: 5, shukravaar: 5, shukravar: 5, 'शुक्रवार': 5,
  saturday: 6, shanivar: 6, shanivaar: 6, 'शनिवार': 6
};

const DEVANAGARI_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

/**
 * Compute standard Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a = '', b = '') {
  const s = a.toLowerCase().trim();
  const t = b.toLowerCase().trim();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const dp = Array.from({ length: s.length + 1 }, (_, i) => {
    const row = new Array(t.length + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[s.length][t.length];
}

function normalizeDigits(str) {
  return str.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] || ch);
}

function toIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(baseDate, days) {
  const d = new Date(baseDate.getTime());
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Detect primary language ('mr' | 'hi' | 'en') from spoken/typed utterance.
 */
export function detectLanguage(text = '') {
  const lower = text.toLowerCase();
  const marathiMarkers = [
    'tandul', 'sakhar', 'gahu', 'meeth', 'chaha', 'vees', 'pannas', 'shambhar',
    'udya', 'parva', 'nako', 'mala', 'pahije', 'aahe', 'divasat', 'daha', 'don',
    'तांदूळ', 'साखर', 'गहू', 'मीठ', 'चहा', 'वीस', 'पन्नास', 'नको', 'मला', 'पाहिजे', 'आहे', 'हो'
  ];
  const hindiMarkers = [
    'mujhe', 'chahiye', 'chawal', 'cheeni', 'chini', 'namak', 'saboon', 'sabun',
    'kilo', 'kal', 'parso', 'aaj', 'haan', 'nahi', 'badlo', 'dobara', 'madad',
    'मुझे', 'चाहिए', 'चावल', 'चीनी', 'नमक', 'लीटर', 'शुक्रवार', 'सोमवार', 'हाँ', 'नहीं', 'मदद'
  ];

  let mrScore = 0;
  let hiScore = 0;
  for (const m of marathiMarkers) {
    if (new RegExp(`(^|\\s|[,.!?])${m}($|\\s|[,.!?])`, 'i').test(lower)) mrScore += 2;
  }
  for (const h of hindiMarkers) {
    if (new RegExp(`(^|\\s|[,.!?])${h}($|\\s|[,.!?])`, 'i').test(lower)) hiScore += 1.5;
  }
  if (mrScore > hiScore && mrScore > 0) return 'mr';
  if (hiScore > 0 || /[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

/**
 * Classify conversational intent so dialogue state machine handles commands cleanly.
 */
export function detectIntent(text = '') {
  const clean = normalizeDigits(text)
    .toLowerCase()
    .replace(/[.,!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return 'unknown';

  if (/\b(cancel|radd|radh|band karo|chhod do|रद्द|बंद करो)\b/.test(clean)) {
    return 'cancel';
  }
  if (/\b(mera order kahan|order kahan|track|status|kahan pahuncha|कुठे आहे|ऑर्डर कहाँ|कहाँ है)\b/.test(clean)) {
    return 'track';
  }
  if (/\b(dobara bolo|dobara|phir se bolo|punha sanga|repeat|दोबारा बोलो|फिर से बोलो|पुन्हा सांगा)\b/.test(clean)) {
    return 'repeat';
  }
  if (/\b(madad|help|sahayata|kasa karaycha|मदद|सहायता)\b/.test(clean)) {
    return 'help';
  }
  if (/\b(badlo|change|edit|galat|badalna|बदलो|बदल)\b/.test(clean)) {
    return 'change';
  }

  // Short standalone yes/no responses
  const words = clean.split(' ');
  if (words.length <= 4) {
    if (/\b(nahi|naa|nako|no|nope|नहीं|नाही|नको|मत)\b/.test(clean)) {
      return 'no';
    }
    if (/\b(haan|ha|han|ho|yes|bilkul|join|pakka|theek hai|thik hai|हाँ|हां|हो|ठीक है|पक्का)\b/.test(clean)) {
      return 'yes';
    }
  }

  return 'order';
}

/**
 * Extract delivery deadline date and human-readable label from utterance.
 */
export function extractDeadline(text = '', referenceDate = new Date()) {
  const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const clean = normalizeDigits(text)
    .toLowerCase()
    .replace(/[.,!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. "X din mein" / "X divasat" / "in X days"
  const tokens = clean.split(' ');
  for (let i = 0; i < tokens.length; i++) {
    const next = tokens[i + 1] || '';
    const next2 = tokens[i + 2] || '';
    if (['din', 'divas', 'divasat', 'days', 'day', 'दिन', 'दिवसात', 'दिवस'].includes(next)) {
      const val = parseSingleNumberToken(tokens[i]);
      if (val !== null && val > 0 && val <= 30) {
        const target = addDays(ref, Math.round(val));
        return {
          deadline: toIsoDate(target),
          deadlineLabel: `${Math.round(val)} din mein`,
          inferred: false
        };
      }
    }
    if (tokens[i] === 'in' && ['days', 'day'].includes(next2)) {
      const val = parseSingleNumberToken(next);
      if (val !== null && val > 0 && val <= 30) {
        const target = addDays(ref, Math.round(val));
        return {
          deadline: toIsoDate(target),
          deadlineLabel: `in ${Math.round(val)} days`,
          inferred: false
        };
      }
    }
  }

  // 2. Relative day words (aaj, kal/udya, parso/parva)
  if (/(^|\s)(parso|parson|parva|परसों|परवा)(\s|$)/.test(clean)) {
    const target = addDays(ref, 2);
    return { deadline: toIsoDate(target), deadlineLabel: 'Parso', inferred: false };
  }
  if (/(^|\s)(kal|udya|tomorrow|कल|उद्या)(\s|$)/.test(clean)) {
    const target = addDays(ref, 1);
    return { deadline: toIsoDate(target), deadlineLabel: 'Kal', inferred: false };
  }
  if (/(^|\s)(aaj|today|आज)(\s|$)/.test(clean)) {
    const target = addDays(ref, 0);
    return { deadline: toIsoDate(target), deadlineLabel: 'Aaj', inferred: false };
  }

  // 3. Explicit weekday names (Friday/Shukrawar, Monday/Somvar, etc.)
  for (const token of tokens) {
    if (Object.prototype.hasOwnProperty.call(WEEKDAYS, token)) {
      const targetDow = WEEKDAYS[token];
      const base = new Date(ref.getTime());
      base.setHours(12, 0, 0, 0);
      const currentDow = base.getDay();
      let diff = (targetDow - currentDow + 7) % 7;
      if (diff === 0) diff = 7; // Next occurrence if spoken as deadline
      const target = addDays(base, diff);
      const pretty = token.charAt(0).toUpperCase() + token.slice(1);
      return { deadline: toIsoDate(target), deadlineLabel: pretty, inferred: false };
    }
  }

  // Default fallback window (+3 days)
  const fallback = addDays(ref, 3);
  return { deadline: toIsoDate(fallback), deadlineLabel: '3 din mein', inferred: true };
}

function parseSingleNumberToken(tok = '') {
  if (!tok) return null;
  if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  if (Object.prototype.hasOwnProperty.call(SPOKEN_NUMBERS, tok)) {
    return SPOKEN_NUMBERS[tok];
  }
  // Fuzzy match spoken number words of length >= 4 (e.g., "beees" -> "bees", "pachass" -> "pachas")
  if (tok.length >= 4 && /^[a-z]+$/.test(tok)) {
    for (const [word, val] of Object.entries(SPOKEN_NUMBERS)) {
      if (word.length >= 4 && /^[a-z]+$/.test(word) && levenshteinDistance(tok, word) === 1) {
        return val;
      }
    }
  }
  return null;
}

/**
 * Match a candidate token or bigram to a product in PRODUCT_LEXICON using exact or Levenshtein fuzzy match.
 */
export function matchProductToken(candidate = '') {
  const norm = candidate.toLowerCase().trim();
  if (!norm || norm.length < 2) return null;

  // Ignore common stopwords/units/numbers/weekdays so they never fuzzy-match a product
  const stopWords = new Set([
    'mujhe', 'mala', 'humko', 'chahiye', 'pahije', 'aur', 'ani', 'and', 'tak', 'ko',
    'mein', 'ka', 'ki', 'ke', 'bhi', 'order', 'karo', 'de', 'do', 'lena', 'hai', 'aahe',
    'ya', 'or', 'kilo', 'kg', 'litre', 'ltr', 'packet', 'pack', 'quintal', 'dozen',
    'aaj', 'kal', 'parso', 'din', 'friday', 'monday', 'shukrawar', 'somvar', 'need', 'want',
    'मुझे', 'मला', 'चाहिए', 'पाहिजे', 'और', 'आणि', 'तक', 'में', 'का', 'की', 'है', 'आहे'
  ]);
  if (stopWords.has(norm) || Object.prototype.hasOwnProperty.call(UNIT_MAP, norm) || Object.prototype.hasOwnProperty.call(WEEKDAYS, norm)) {
    return null;
  }
  if (parseSingleNumberToken(norm) !== null) return null;

  // 1. Exact synonym match
  for (const prod of PRODUCT_LEXICON) {
    if (prod.synonyms.includes(norm)) {
      return { product: prod, spokenName: norm, matchType: 'exact', similarity: 1.0 };
    }
  }

  // 2. Levenshtein fuzzy match
  let best = null;
  for (const prod of PRODUCT_LEXICON) {
    for (const syn of prod.synonyms) {
      if (syn.length < 3 || norm.length < 3) continue;
      const dist = levenshteinDistance(norm, syn);
      const maxAllowed = syn.length >= 6 ? 2 : 1;
      if (dist <= maxAllowed) {
        const similarity = Number((1 - dist / Math.max(norm.length, syn.length)).toFixed(2));
        if (!best || similarity > best.similarity) {
          best = { product: prod, spokenName: norm, matchType: 'fuzzy', similarity, distance: dist };
        }
      }
    }
  }
  return best;
}

function buildFollowupQuestion(item, lang = 'hi', ambiguousPair = null) {
  const label = item.productName.split(' (')[0];
  if (ambiguousPair) {
    const [q1, q2] = ambiguousPair;
    if (lang === 'mr') return `${label} किती पाहिजे — ${q1} की ${q2} ${item.unit}?`;
    if (lang === 'en') return `${q1} or ${q2} ${item.unit} of ${label}?`;
    return `${q1} ya ${q2} kilo ${label.toLowerCase()}?`;
  }
  if (!item.quantity || item.quantity <= 0) {
    if (lang === 'mr') return `${label} किती ${item.unit} पाहिजे — 20 की 30?`;
    if (lang === 'en') return `How much ${label} — 20 or 30 ${item.unit}?`;
    return `${label} kitna chahiye — 20 ya 30 ${item.unit}?`;
  }
  const alt = item.quantity === 20 ? 30 : item.quantity + 10;
  if (lang === 'mr') return `${label} ${item.quantity} की ${alt} ${item.unit}?`;
  if (lang === 'en') return `Did you mean ${item.quantity} or ${alt} ${item.unit} of ${label}?`;
  return `${item.quantity} ya ${alt} ${item.unit === 'kg' ? 'kilo' : item.unit}?`;
}

/**
 * Offline rule-based order parser. Always synchronous-safe and deterministic.
 */
export function parseOrderOffline(text = '', options = {}) {
  const referenceDate = options.referenceDate ? new Date(options.referenceDate) : new Date();
  const asrConfidence = typeof options.asrConfidence === 'number' ? options.asrConfidence : 1.0;
  const detectedLanguage = detectLanguage(text);
  const intent = detectIntent(text);
  const deadlineInfo = extractDeadline(text, referenceDate);

  // Strip deadline expressions before clause-splitting so numbers in "do din mein" aren't confused with item quantities
  const cleanedForItems = normalizeDigits(text)
    .toLowerCase()
    // Separate attached units like "20kg" or "10kilo" -> "20 kg", "10 kilo"
    .replace(/(\d+(?:\.\d+)?)\s*(kg|kgs|kilo|ltr|litre|liter|packet|pack|pkt|quintal|dozen)/gi, '$1 $2')
    .replace(/\b(\d+|ek|do|don|teen|char|chaar|paanch|panch|das|bees|vees)\s+(din|divas|divasat|days?)\s*(mein|tak|madhe)?\b/gi, ' ')
    .replace(/(एक|दो|दोन|तीन|चार|पांच|दस)\s+(दिन|दिवस|दिवसात)\s*(में|तक)?/g, ' ')
    .replace(/[.,!?।]/g, ' | ')
    .replace(/\s+(aur|ani|and|tatha|व|और|आणि)\s+/gi, ' | ')
    .replace(/\s+/g, ' ')
    .trim();

  const clauses = cleanedForItems.split('|').map((c) => c.trim()).filter(Boolean);
  const items = [];
  let firstFollowup = null;

  for (const clause of clauses) {
    const tokens = clause.split(' ').filter(Boolean);
    if (!tokens.length) continue;

    // Detect explicit ambiguity inside clause like "20 ya 30 kilo chawal"
    let ambiguousPair = null;
    for (let i = 0; i < tokens.length - 2; i++) {
      if (['ya', 'or', 'ki', 'किंवा', 'या'].includes(tokens[i + 1])) {
        const n1 = parseSingleNumberToken(tokens[i]);
        const n2 = parseSingleNumberToken(tokens[i + 2]);
        if (n1 !== null && n2 !== null) {
          ambiguousPair = [n1, n2];
        }
      }
    }

    // Scan tokens for product(s) in this clause; also handle multiple products in one comma-less clause
    const productHits = [];
    for (let i = 0; i < tokens.length; i++) {
      // Check bigram first (e.g. "chai patti", "चाय पत्ती")
      if (i + 1 < tokens.length) {
        const bigram = `${tokens[i]} ${tokens[i + 1]}`;
        const biMatch = matchProductToken(bigram);
        if (biMatch && biMatch.matchType === 'exact') {
          productHits.push({ ...biMatch, startIdx: i, endIdx: i + 1 });
          i += 1;
          continue;
        }
      }
      const uniMatch = matchProductToken(tokens[i]);
      if (uniMatch) {
        productHits.push({ ...uniMatch, startIdx: i, endIdx: i });
      }
    }

    for (let h = 0; h < productHits.length; h++) {
      const hit = productHits[h];
      const segStart = h === 0 ? 0 : productHits[h - 1].endIdx + 1;
      const segEnd = h + 1 < productHits.length ? productHits[h + 1].startIdx - 1 : tokens.length - 1;
      const windowTokens = tokens.slice(segStart, segEnd + 1);

      // Extract quantity (supports compounds like "do sau" = 200)
      let rawQty = null;
      for (let k = 0; k < windowTokens.length; k++) {
        const t = windowTokens[k];
        const n = parseSingleNumberToken(t);
        if (n !== null) {
          const nextTok = windowTokens[k + 1] || '';
          const nextNum = parseSingleNumberToken(nextTok);
          if (nextNum === 100 && n < 20) {
            rawQty = n * 100;
            k += 1;
          } else {
            rawQty = n;
          }
          break;
        }
      }

      // Extract unit
      let rawUnit = null;
      let unitInfo = null;
      for (const t of windowTokens) {
        if (Object.prototype.hasOwnProperty.call(UNIT_MAP, t)) {
          rawUnit = t;
          unitInfo = UNIT_MAP[t];
          break;
        }
      }

      // Calculate confidence score
      let confidence = hit.matchType === 'exact' ? 0.96 : Math.max(0.68, hit.similarity * 0.92);

      if (rawQty === null) {
        confidence = Math.min(confidence, 0.55);
      }
      if (!unitInfo) {
        unitInfo = { unit: hit.product.defaultUnit, multiplier: 1 };
        rawUnit = hit.product.defaultUnit;
        confidence = Number((confidence - 0.14).toFixed(2));
      }
      if (ambiguousPair) {
        confidence = Math.min(confidence, 0.62);
      }
      confidence = Number(Math.max(0.2, Math.min(0.99, confidence * asrConfidence)).toFixed(2));

      const normalizedQty = rawQty !== null ? Number((rawQty * unitInfo.multiplier).toFixed(2)) : 0;

      const parsedItem = {
        productId: hit.product.id,
        productName: hit.product.name,
        spokenName: hit.spokenName,
        quantity: normalizedQty,
        unit: unitInfo.unit,
        rawQuantity: rawQty,
        rawUnit,
        confidence,
        matchType: hit.matchType
      };

      if (confidence < 0.8 && !firstFollowup) {
        firstFollowup = buildFollowupQuestion(parsedItem, detectedLanguage, ambiguousPair);
      }

      items.push(parsedItem);
    }
  }

  const overallConfidence = items.length > 0
    ? Number((items.reduce((acc, it) => acc + it.confidence, 0) / items.length).toFixed(2))
    : Number((0.35 * asrConfidence).toFixed(2));

  const needsFollowup = items.length === 0
    ? intent === 'order'
    : items.some((it) => it.confidence < 0.8);

  if (intent === 'order' && items.length === 0 && !firstFollowup) {
    firstFollowup = detectedLanguage === 'mr'
      ? 'काय हवं आहे — तांदूळ, साखर की तेल?'
      : detectedLanguage === 'en'
        ? 'Which item do you need — rice, sugar, or oil?'
        : 'Kya chahiye — chawal, cheeni ya tel?';
  }

  return {
    rawText: text,
    detectedLanguage,
    intent,
    items,
    deadline: deadlineInfo.deadline,
    deadlineLabel: deadlineInfo.deadlineLabel,
    deadlineInferred: deadlineInfo.inferred,
    overallConfidence,
    needsFollowup,
    followupQuestion: firstFollowup,
    requiresExplicitHaan: true,
    parserSource: 'offline'
  };
}

/**
 * Unified async parser: uses Gemini 2.0 Flash if GEMINI_API_KEY is configured,
 * returning the exact same JSON shape, and cleanly falls back to offline rule-based parser on any error.
 */
export async function parseOrder(text = '', options = {}) {
  const offlineResult = parseOrderOffline(text, options);
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'your_key_here' || options.forceOffline) {
    return offlineResult;
  }

  try {
    const prompt = `Extract kirana wholesale order from "${text}" (reference date ${toIsoDate(options.referenceDate ? new Date(options.referenceDate) : new Date())}).
Allowed productId values: chawal, cheeni, atta, tel, dal, namak, saboon, chai_patti.
Allowed units: kg, litre, pack (convert quintal=100 kg, dozen=12 pack).
Return strict JSON with keys: items:[{productId,productName,spokenName,quantity,unit,rawQuantity,rawUnit,confidence,matchType}], deadline (YYYY-MM-DD), deadlineLabel, followupQuestion (string or null).`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
        })
      }
    );

    if (!response.ok) return offlineResult;
    const payload = await response.json();
    const rawJson = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJson) return offlineResult;
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed.items)) return offlineResult;

    const items = parsed.items.map((it) => ({
      productId: it.productId,
      productName: it.productName || it.productId,
      spokenName: it.spokenName || it.productId,
      quantity: Number(it.quantity) || 0,
      unit: it.unit || 'kg',
      rawQuantity: Number(it.rawQuantity ?? it.quantity) || 0,
      rawUnit: it.rawUnit || it.unit || 'kg',
      confidence: typeof it.confidence === 'number' ? it.confidence : 0.9,
      matchType: it.matchType || 'gemini'
    }));

    const overallConfidence = items.length
      ? Number((items.reduce((s, i) => s + i.confidence, 0) / items.length).toFixed(2))
      : offlineResult.overallConfidence;
    const needsFollowup = items.length === 0 || items.some((i) => i.confidence < 0.8);

    return {
      ...offlineResult,
      items,
      deadline: parsed.deadline || offlineResult.deadline,
      deadlineLabel: parsed.deadlineLabel || offlineResult.deadlineLabel,
      overallConfidence,
      needsFollowup,
      followupQuestion: needsFollowup ? (parsed.followupQuestion || offlineResult.followupQuestion) : null,
      parserSource: 'gemini'
    };
  } catch {
    return offlineResult;
  }
}

export { PRODUCT_LEXICON };
