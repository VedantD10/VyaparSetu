import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadSeedData,
  haversineKm,
  windowsOverlap,
  selectSlabPrice,
  aggregateItemRequest,
  aggregateOrder
} from '../server/aggregator.js';
import { createApp } from '../server/index.js';

const REF_DATE = new Date('2026-11-30T10:00:00+05:30');

test('17. Seed JSON contains 15 shopkeepers across all 5 Nagpur localities and 6 suppliers', () => {
  const seed = loadSeedData();
  assert.equal(seed.shopkeepers.length, 15);
  assert.equal(seed.suppliers.length, 6);
  const areas = new Set(seed.shopkeepers.map((s) => s.area));
  for (const area of ['Sitabuldi', 'Dharampeth', 'Itwari', 'Sadar', 'Manish Nagar']) {
    assert.ok(areas.has(area), `Missing area ${area}`);
  }
});

test('18. Haversine distance places Dharampeth/Sadar/Itwari within 3 km of Sitabuldi and Manish Nagar > 5 km away', () => {
  const seed = loadSeedData();
  const sitabuldi = seed.defaultUserShop;
  const dharampethShop = seed.shopkeepers.find((s) => s.area === 'Dharampeth');
  const sadarShop = seed.shopkeepers.find((s) => s.area === 'Sadar');
  const itwariShop = seed.shopkeepers.find((s) => s.area === 'Itwari');
  const manishNagarShop = seed.shopkeepers.find((s) => s.area === 'Manish Nagar');

  assert.ok(haversineKm(sitabuldi.lat, sitabuldi.lng, dharampethShop.lat, dharampethShop.lng) <= 3.0);
  assert.ok(haversineKm(sitabuldi.lat, sitabuldi.lng, sadarShop.lat, sadarShop.lng) <= 3.0);
  assert.ok(haversineKm(sitabuldi.lat, sitabuldi.lng, itwariShop.lat, itwariShop.lng) <= 3.0);
  assert.ok(haversineKm(sitabuldi.lat, sitabuldi.lng, manishNagarShop.lat, manishNagarShop.lng) > 5.0);
});

test('19. Groups 20 kg user rice order in Sitabuldi with nearby 30 kg + 50 kg shops = 100 kg (3 shops) and excludes non-overlapping/far shops', () => {
  const summary = aggregateItemRequest(
    { productId: 'chawal', quantity: 20, unit: 'kg', deadline: '2026-12-04', deadlineLabel: 'Friday' },
    { referenceDate: REF_DATE }
  );

  // Sitabuldi shop-01 (30 kg) + Dharampeth shop-04 (50 kg) match;
  // Itwari shop-09 has earliestOffsetDays=8 (non-overlapping); Manish Nagar shops are >5km away.
  assert.equal(summary.shopCount, 3);
  assert.equal(summary.partnerQuantity, 80);
  assert.equal(summary.totalQuantity, 100);
});

test('20. Computes exact Shree Traders 100 kg rice quote: ₹38/kg landed, ₹4/kg savings, ₹80 user savings, ₹400 total savings', () => {
  const summary = aggregateItemRequest(
    { productId: 'chawal', quantity: 20, unit: 'kg', deadline: '2026-12-04', deadlineLabel: 'Friday' },
    { referenceDate: REF_DATE }
  );

  assert.ok(summary.quotes.length >= 3);
  assert.equal(summary.bestQuote.supplierName, 'Shree Traders');
  assert.equal(summary.bestQuote.baseUnitPrice, 36.5);
  assert.equal(summary.bestQuote.transportPerUnit, 1.5);
  assert.equal(summary.bestQuote.landedPerUnit, 38.0);
  assert.equal(summary.bestQuote.savingsPerUnit, 4.0);
  assert.equal(summary.bestQuote.userSavings, 80.0);
  assert.equal(summary.bestQuote.totalGroupSavings, 400.0);
});

test('21. Splits transport cost strictly in proportion to each shopkeeper quantity', () => {
  const summary = aggregateItemRequest(
    { productId: 'chawal', quantity: 20, unit: 'kg', deadline: '2026-12-04', deadlineLabel: 'Friday' },
    { referenceDate: REF_DATE }
  );

  const breakdown = summary.bestQuote.shopBreakdown;
  const sumTransport = breakdown.reduce((s, b) => s + b.transportShare, 0);
  assert.equal(Number(sumTransport.toFixed(2)), summary.bestQuote.totalTransportCost);
  // User ordered 20 of 100 kg (20%) of ₹150 transport = ₹30
  assert.equal(breakdown[0].transportShare, 30);
});

test('22. Generates exact Hinglish spoken proposal with shop count, rate, savings, and "Join karein?"', () => {
  const summary = aggregateItemRequest(
    { productId: 'chawal', quantity: 20, unit: 'kg', deadline: '2026-12-04', deadlineLabel: 'Friday' },
    { referenceDate: REF_DATE, lang: 'hi' }
  );
  assert.match(summary.spokenProposal, /3 dukaandaar milkar 100 kilo chawal le rahe hain/);
  assert.match(summary.spokenProposal, /Shree Traders ka bhaav 38 rupaye per kilo hai/);
  assert.match(summary.spokenProposal, /Aap 4 rupaye per kilo bachayenge, total 80 rupaye/);
  assert.match(summary.spokenProposal, /Join karein\?/);
});

test('23. Applies 0, 50, 100, and 200 unit price slabs accurately', () => {
  const slabs = [
    { minQty: 0, price: 40.5 },
    { minQty: 50, price: 38.5 },
    { minQty: 100, price: 36.5 },
    { minQty: 200, price: 35.0 }
  ];
  assert.equal(selectSlabPrice(slabs, 25).appliedSlab.price, 40.5);
  assert.equal(selectSlabPrice(slabs, 50).appliedSlab.price, 38.5);
  assert.equal(selectSlabPrice(slabs, 140).appliedSlab.price, 36.5);
  assert.equal(selectSlabPrice(slabs, 220).appliedSlab.price, 35.0);
});

test('24. Clusters Manish Nagar shops independently within 3 km when user shop is in Manish Nagar', () => {
  const summary = aggregateItemRequest(
    { productId: 'chawal', quantity: 25, unit: 'kg', deadline: '2026-12-04', deadlineLabel: 'Friday' },
    {
      referenceDate: REF_DATE,
      userShop: { id: 'shop-mn', name: 'Manish Kirana', area: 'Manish Nagar', lat: 21.0950, lng: 79.0620 }
    }
  );
  // Manish Nagar has shop-13 (40 kg) + shop-14 (35 kg) = 75 kg + 25 kg user = 100 kg
  assert.equal(summary.shopCount, 3);
  assert.equal(summary.totalQuantity, 100);
  assert.ok(summary.matchedPartners.every((p) => p.area === 'Manish Nagar'));
});

test('25. Suggests next best option when total quantity is below all wholesale supplier minimums', () => {
  // Remote highway shop with no nearby shops within 3 km ordering 10 kg rice (min supplier order is 40 kg)
  const summary = aggregateItemRequest(
    { productId: 'chawal', quantity: 10, unit: 'kg', deadline: '2026-12-04', deadlineLabel: 'Friday' },
    {
      referenceDate: REF_DATE,
      userShop: { id: 'shop-remote', name: 'Highway Tapri', area: 'Outer Ring', lat: 21.3000, lng: 79.3000 }
    }
  );
  assert.equal(summary.belowAllMinimums, true);
  assert.equal(summary.bestQuote, null);
  assert.ok(summary.nextBestOption);
  assert.equal(summary.nextBestOption.requiredMinQty, 40);
  assert.equal(summary.nextBestOption.shortfallQty, 30);
});

test('26. Delivery window overlap helper rejects disjoint windows and accepts same-day boundary overlap', () => {
  assert.equal(windowsOverlap('2026-11-30', '2026-12-02', '2026-12-03', '2026-12-05'), false);
  assert.equal(windowsOverlap('2026-11-30', '2026-12-03', '2026-12-03', '2026-12-06'), true);
});

test('27. Every one of the 8 kirana products returns at least 3 supplier quotes', () => {
  const productIds = ['chawal', 'cheeni', 'atta', 'tel', 'dal', 'namak', 'saboon', 'chai_patti'];
  for (const productId of productIds) {
    const res = aggregateItemRequest(
      { productId, quantity: 30, deadline: '2026-12-04' },
      { referenceDate: REF_DATE }
    );
    assert.ok(res.quotes.length >= 3, `Expected >=3 quotes for ${productId}, got ${res.quotes.length}`);
  }
});

test('28. Aggregates multi-item cart (chawal + cheeni) and sums user & group savings accurately', () => {
  const multi = aggregateOrder(
    [
      { productId: 'chawal', quantity: 20, unit: 'kg' },
      { productId: 'cheeni', quantity: 10, unit: 'kg' }
    ],
    { referenceDate: REF_DATE, deadline: '2026-12-04', deadlineLabel: 'Friday' }
  );
  assert.equal(multi.groups.length, 2);
  assert.equal(multi.groups[0].totalQuantity, 100); // 20 + 30 + 50
  assert.equal(multi.groups[1].totalQuantity, 100); // 10 + 40 + 50
  assert.ok(multi.totalUserSavings > 80);
});

test('29. Express API /api/health, /api/parse, /api/aggregate, and /api/orders enforce explicitHaan safety guard', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.deepEqual(health, { status: 'ok' });

    const parsed = await fetch(`${base}/api/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '20 kilo chawal Friday tak', referenceDate: REF_DATE.toISOString() })
    }).then((r) => r.json());
    assert.equal(parsed.items[0].productId, 'chawal');

    const agg = await fetch(`${base}/api/aggregate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: parsed.items, deadline: parsed.deadline, deadlineLabel: parsed.deadlineLabel })
    }).then((r) => r.json());
    assert.equal(agg.groups[0].totalQuantity, 100);

    // Reject order placement without explicit "haan"
    const rejected = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ explicitHaan: false, aggregation: agg })
    });
    assert.equal(rejected.status, 400);

    // Accept order placement with explicitHaan === true
    const placed = await fetch(`${base}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ explicitHaan: true, aggregation: agg })
    });
    assert.equal(placed.status, 201);
    const placedJson = await placed.json();
    assert.match(placedJson.orderId, /^VS-/);
  } finally {
    server.close();
  }
});
