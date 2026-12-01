import test from 'node:test';
import assert from 'node:assert/strict';
import {
  levenshteinDistance,
  detectLanguage,
  detectIntent,
  extractDeadline,
  parseOrderOffline,
  parseOrder
} from '../server/parser.js';

// Fixed Monday reference date: 2026-11-30 (Monday) -> Friday is 2026-12-04
const REF_DATE = new Date('2026-11-30T10:00:00+05:30');

test('1. Parses canonical Hinglish multi-item order with Friday deadline', () => {
  const res = parseOrderOffline('Mujhe 20 kilo chawal aur 10 kilo cheeni chahiye, Friday tak.', {
    referenceDate: REF_DATE
  });
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].productId, 'chawal');
  assert.equal(res.items[0].quantity, 20);
  assert.equal(res.items[0].unit, 'kg');
  assert.equal(res.items[1].productId, 'cheeni');
  assert.equal(res.items[1].quantity, 10);
  assert.equal(res.items[1].unit, 'kg');
  assert.equal(res.deadline, '2026-12-04');
  assert.equal(res.needsFollowup, false);
  assert.equal(res.parserSource, 'offline');
});

test('2. Parses Marathi synonyms (tandul, sakhar) and Marathi spoken numbers (vees, pannas)', () => {
  const res = parseOrderOffline('Mala vees kilo tandul ani pannas kilo sakhar pahije udya', {
    referenceDate: REF_DATE
  });
  assert.equal(res.detectedLanguage, 'mr');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].productId, 'chawal');
  assert.equal(res.items[0].quantity, 20);
  assert.equal(res.items[1].productId, 'cheeni');
  assert.equal(res.items[1].quantity, 50);
  assert.equal(res.deadline, '2026-12-01');
});

test('3. Parses Devanagari Hindi voice transcript with spoken numbers', () => {
  const res = parseOrderOffline('मुझे बीस किलो चावल और दस लीटर तेल चाहिए शुक्रवार तक', {
    referenceDate: REF_DATE
  });
  assert.equal(res.detectedLanguage, 'hi');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].productId, 'chawal');
  assert.equal(res.items[0].quantity, 20);
  assert.equal(res.items[1].productId, 'tel');
  assert.equal(res.items[1].quantity, 10);
  assert.equal(res.items[1].unit, 'litre');
  assert.equal(res.deadline, '2026-12-04');
});

test('4. Parses Hindi spoken numerals (ek, do, paanch, das, bees, tees, pachas, sau)', () => {
  const cases = [
    ['ek kilo chai patti', 1],
    ['do kilo namak', 2],
    ['paanch kilo dal', 5],
    ['das kilo atta', 10],
    ['bees kilo chawal', 20],
    ['tees kilo cheeni', 30],
    ['pachas kilo atta', 50],
    ['sau kilo chawal', 100]
  ];
  for (const [phrase, expectedQty] of cases) {
    const res = parseOrderOffline(phrase, { referenceDate: REF_DATE });
    assert.equal(res.items[0].quantity, expectedQty, `Failed for: ${phrase}`);
  }
});

test('5. Normalizes quintal to 100 kg and dozen to 12 pack', () => {
  const qRes = parseOrderOffline('Mujhe 2 quintal gehu aur 3 dozen saboon chahiye', {
    referenceDate: REF_DATE
  });
  assert.equal(qRes.items.length, 2);
  assert.equal(qRes.items[0].productId, 'atta');
  assert.equal(qRes.items[0].quantity, 200);
  assert.equal(qRes.items[0].unit, 'kg');
  assert.equal(qRes.items[1].productId, 'saboon');
  assert.equal(qRes.items[1].quantity, 36);
  assert.equal(qRes.items[1].unit, 'pack');
});

test('6. Normalizes ltr/liter to litre and packet/pkt to pack', () => {
  const res = parseOrderOffline('15 ltr oil aur 40 packet sabun do', {
    referenceDate: REF_DATE
  });
  assert.equal(res.items[0].productId, 'tel');
  assert.equal(res.items[0].unit, 'litre');
  assert.equal(res.items[1].productId, 'saboon');
  assert.equal(res.items[1].unit, 'pack');
});

test('7. Recognizes all 8 core kirana product families via synonyms', () => {
  const checks = [
    ['10 kg chaval', 'chawal'],
    ['10 kg chini', 'cheeni'],
    ['10 kg gahu', 'atta'],
    ['10 ltr tel', 'tel'],
    ['10 kg daal', 'dal'],
    ['10 kg meeth', 'namak'],
    ['10 packet sabun', 'saboon'],
    ['10 kg chai patti', 'chai_patti']
  ];
  for (const [text, expectedId] of checks) {
    const res = parseOrderOffline(text, { referenceDate: REF_DATE });
    assert.equal(res.items[0].productId, expectedId, `Expected ${expectedId} for ${text}`);
  }
});

test('8. Fuzzy-matches noisy/misspelled transcripts via Levenshtein distance', () => {
  assert.equal(levenshteinDistance('chawal', 'chawall'), 1);
  assert.equal(levenshteinDistance('sakhar', 'sakharr'), 1);

  const res = parseOrderOffline('20 kilo chawall aur 10 kilo cheenii chahiye', {
    referenceDate: REF_DATE
  });
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].productId, 'chawal');
  assert.equal(res.items[0].matchType, 'fuzzy');
  assert.equal(res.items[1].productId, 'cheeni');
  assert.equal(res.items[1].matchType, 'fuzzy');
});

test('9. Resolves aaj, kal, parso, Somvar, Shukrawar, and "do din mein" to real ISO dates', () => {
  assert.equal(extractDeadline('aaj chahiye', REF_DATE).deadline, '2026-11-30');
  assert.equal(extractDeadline('kal shaam tak', REF_DATE).deadline, '2026-12-01');
  assert.equal(extractDeadline('parso tak bhejo', REF_DATE).deadline, '2026-12-02');
  assert.equal(extractDeadline('do din mein chahiye', REF_DATE).deadline, '2026-12-02');
  assert.equal(extractDeadline('Shukrawar tak', REF_DATE).deadline, '2026-12-04');
  // Next Somvar from Monday 2026-11-30 is 2026-12-07
  assert.equal(extractDeadline('Somvar tak', REF_DATE).deadline, '2026-12-07');
});

test('10. Flags confidence < 0.8 and generates ONE short clarifying question when quantity is missing', () => {
  const res = parseOrderOffline('Mujhe chawal chahiye kal tak', { referenceDate: REF_DATE });
  assert.equal(res.items.length, 1);
  assert.ok(res.items[0].confidence < 0.8);
  assert.equal(res.needsFollowup, true);
  assert.ok(res.followupQuestion && res.followupQuestion.length > 5);
});

test('11. Flags confidence < 0.8 and asks "20 ya 30 kilo" on ambiguous spoken quantity', () => {
  const res = parseOrderOffline('Mujhe 20 ya 30 kilo chawal chahiye', { referenceDate: REF_DATE });
  assert.ok(res.items[0].confidence < 0.8);
  assert.equal(res.needsFollowup, true);
  assert.match(res.followupQuestion, /20.*30/);
});

test('12. Low ASR recognition confidence lowers item confidence below 0.8 and triggers followup', () => {
  const res = parseOrderOffline('20 kilo chawal', {
    referenceDate: REF_DATE,
    asrConfidence: 0.55
  });
  assert.ok(res.items[0].confidence < 0.8);
  assert.equal(res.needsFollowup, true);
  assert.ok(Boolean(res.followupQuestion));
});

test('13. Classifies yes/no/change/repeat/help/track/cancel intents across Hindi/Marathi/English', () => {
  assert.equal(detectIntent('Haan join karo'), 'yes');
  assert.equal(detectIntent('Ho pakka'), 'yes');
  assert.equal(detectIntent('Nahi nako'), 'no');
  assert.equal(detectIntent('Nahi, badlo'), 'change');
  assert.equal(detectIntent('Dobara bolo'), 'repeat');
  assert.equal(detectIntent('Madad chahiye'), 'help');
  assert.equal(detectIntent('Mera order kahan hai?'), 'track');
  assert.equal(detectIntent('Order cancel karo'), 'cancel');
});

test('14. Async parseOrder cleanly falls back to offline mode when GEMINI_API_KEY is unset', async () => {
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const res = await parseOrder('20kg chawal kal tak', { referenceDate: REF_DATE });
  if (prev !== undefined) process.env.GEMINI_API_KEY = prev;

  assert.equal(res.parserSource, 'offline');
  assert.equal(res.items[0].productId, 'chawal');
  assert.equal(res.items[0].quantity, 20);
  assert.equal(res.requiresExplicitHaan, true);
});

test('15. Handles attached digits+units like "50kg atta" without spaces', () => {
  const res = parseOrderOffline('50kg atta aur 20ltr tel parso tak', { referenceDate: REF_DATE });
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].quantity, 50);
  assert.equal(res.items[1].quantity, 20);
});

test('16. Detects language accurately between Marathi, Hindi/Hinglish, and English', () => {
  assert.equal(detectLanguage('Mala vees kilo tandul pahije'), 'mr');
  assert.equal(detectLanguage('Mujhe bees kilo chawal chahiye'), 'hi');
  assert.equal(detectLanguage('20 kg rice by Friday'), 'en');
});
