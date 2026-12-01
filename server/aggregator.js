/**
 * VyaparSetu Aggregation & Supplier Quote Engine
 * Groups nearby kirana shops within 3 km in Nagpur with overlapping delivery windows,
 * applies 50/100/200 slab pricing, splits transport proportionally by quantity,
 * compares >= 3 supplier quotes, computes per-kg & total savings, and handles below-minimum fallbacks.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultSeedPath = path.resolve(__dirname, './data/seed.json');

export function loadSeedData(customPath = defaultSeedPath) {
  return JSON.parse(fs.readFileSync(customPath, 'utf-8'));
}

/**
 * Great-circle Haversine distance in kilometers between two coordinates.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function toDayStartMs(dateStrOrObj) {
  const d = typeof dateStrOrObj === 'string'
    ? new Date(`${dateStrOrObj.slice(0, 10)}T00:00:00`)
    : new Date(dateStrOrObj.getTime());
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function addDaysIso(baseDate, days) {
  const d = new Date(toDayStartMs(baseDate));
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Check if two [startDate, endDate] windows overlap inclusively.
 */
export function windowsOverlap(startA, endA, startB, endB) {
  return toDayStartMs(startA) <= toDayStartMs(endB) && toDayStartMs(startB) <= toDayStartMs(endA);
}

/**
 * Pick the highest-tier slab whose minQty <= totalQuantity.
 */
export function selectSlabPrice(slabs = [], totalQuantity = 0) {
  const sorted = [...slabs].sort((a, b) => a.minQty - b.minQty);
  let chosen = sorted[0] || { minQty: 0, price: 0 };
  for (const slab of sorted) {
    if (totalQuantity >= slab.minQty) {
      chosen = slab;
    }
  }
  const nextSlab = sorted.find((s) => s.minQty > totalQuantity) || null;
  return { appliedSlab: chosen, nextSlab };
}

/**
 * Generate natural spoken proposal text in Hindi/Marathi/English matching user preference.
 */
export function buildSpokenProposal(groupSummary, lang = 'hi') {
  const {
    shopCount,
    totalQuantity,
    unit,
    productMeta,
    bestQuote,
    deadlineLabel
  } = groupSummary;

  if (!bestQuote) {
    const nb = groupSummary.nextBestOption;
    if (lang === 'mr') {
      return `एकूण ${totalQuantity} ${unit} ${productMeta.mrName} साठी किमान होलसेल ऑर्डर पूर्ण नाही. ${nb?.message || 'जवळच्या दुकानाची वाट पहा किंवा प्रमाण वाढवा.'}`;
    }
    if (lang === 'en') {
      return `Total ${totalQuantity} ${unit} ${productMeta.name} is below wholesale minimum. ${nb?.message || 'Add quantity or wait for one more nearby shop.'}`;
    }
    return `Abhi kul ${totalQuantity} ${unit} ${productMeta.id} hua hai jo thok minimum se kam hai. ${nb?.message || 'Thoda aur jodein ya agle dukaandaar ka intezaar karein.'}`;
  }

  const unitSpokenHi = unit === 'kg' ? 'kilo' : unit;
  const prodSpokenHi = productMeta.id.replace('_', ' ');
  const perUnitRate = Number.isInteger(bestQuote.landedPerUnit)
    ? bestQuote.landedPerUnit
    : bestQuote.landedPerUnit.toFixed(1);
  const savePerUnit = Number.isInteger(bestQuote.savingsPerUnit)
    ? bestQuote.savingsPerUnit
    : bestQuote.savingsPerUnit.toFixed(1);
  const userSave = Math.round(bestQuote.userSavings);
  const deliveryPhrase = deadlineLabel || `${bestQuote.deliveryDays} din mein`;

  if (lang === 'mr') {
    return `${shopCount} दुकानदार मिळून ${totalQuantity} ${unitSpokenHi} ${productMeta.mrName} घेत आहेत. ${bestQuote.supplierName} चा भाव ${perUnitRate} रुपये प्रति ${unitSpokenHi} आहे. तुम्ही ${savePerUnit} रुपये प्रति ${unitSpokenHi} वाचवाल, एकूण ${userSave} रुपये बचत. डिलिव्हरी ${deliveryPhrase} संध्याकाळपर्यंत. सहभागी व्हायचे का?`;
  }
  if (lang === 'en') {
    return `${shopCount} shopkeepers together are ordering ${totalQuantity} ${unit} of ${productMeta.name}. ${bestQuote.supplierName} offers ₹${perUnitRate} per ${unit} including transport. You save ₹${savePerUnit} per ${unit}, total ₹${userSave}. Delivery by ${deliveryPhrase} evening. Would you like to join?`;
  }
  return `${shopCount} dukaandaar milkar ${totalQuantity} ${unitSpokenHi} ${prodSpokenHi} le rahe hain. ${bestQuote.supplierName} ka bhaav ${perUnitRate} rupaye per ${unitSpokenHi} hai. Aap ${savePerUnit} rupaye per ${unitSpokenHi} bachayenge, total ${userSave} rupaye. Delivery ${deliveryPhrase} shaam tak. Join karein?`;
}

/**
 * Aggregate a single item request with nearby shops and rank supplier quotes.
 */
export function aggregateItemRequest(request, options = {}) {
  const seed = options.seedData || loadSeedData();
  const radiusKm = options.radiusKm ?? 3.0;
  const referenceDate = options.referenceDate ? new Date(options.referenceDate) : new Date();
  const todayIso = addDaysIso(referenceDate, 0);
  const lang = options.lang || 'hi';

  const userShop = {
    ...seed.defaultUserShop,
    ...(options.userShop || {})
  };

  const productMeta = seed.products[request.productId];
  if (!productMeta) {
    throw new Error(`Unknown productId: ${request.productId}`);
  }

  const userEarliest = request.earliestDate || todayIso;
  const userDeadline = request.deadline || addDaysIso(referenceDate, 3);
  const userQuantity = Number(request.quantity) || 0;
  const unit = request.unit || productMeta.defaultUnit;
  const soloBaselinePrice = productMeta.soloPricePerUnit;

  // 1. Find nearby shopkeepers within 3 km with matching product and overlapping delivery window
  const matchedPartners = [];
  for (const shop of seed.shopkeepers) {
    const distanceKm = haversineKm(userShop.lat, userShop.lng, shop.lat, shop.lng);
    if (distanceKm > radiusKm) continue;

    for (const need of shop.needs || []) {
      if (need.productId !== request.productId) continue;
      const partnerEarliest = need.earliestDate || addDaysIso(referenceDate, need.earliestOffsetDays ?? 0);
      const partnerLatest = need.latestDate || addDaysIso(referenceDate, need.latestOffsetDays ?? 6);

      if (windowsOverlap(userEarliest, userDeadline, partnerEarliest, partnerLatest)) {
        matchedPartners.push({
          shopId: shop.id,
          shopName: shop.name,
          owner: shop.owner,
          area: shop.area,
          distanceKm,
          quantity: need.quantity,
          unit: need.unit || unit,
          window: { earliest: partnerEarliest, latest: partnerLatest }
        });
      }
    }
  }

  const partnerQuantity = matchedPartners.reduce((sum, p) => sum + p.quantity, 0);
  const totalQuantity = Number((userQuantity + partnerQuantity).toFixed(2));
  const shopCount = 1 + matchedPartners.length;

  // Progress bar metrics toward bulk slab target (100 or 200 units)
  const targetSlabQty = totalQuantity >= 100 ? (totalQuantity >= 200 ? 200 : 100) : 100;

  // 2. Evaluate all suppliers carrying this product
  const allQuotes = [];
  for (const sup of seed.suppliers) {
    const slabs = sup.catalog?.[request.productId];
    if (!slabs) continue;

    const belowMinOrder = totalQuantity < sup.minOrderQty;
    const shortfallQty = belowMinOrder ? Number((sup.minOrderQty - totalQuantity).toFixed(2)) : 0;
    const { appliedSlab, nextSlab } = selectSlabPrice(slabs, totalQuantity);

    const transportPerUnit = totalQuantity > 0 ? sup.transportCost / totalQuantity : 0;
    const landedPerUnit = Number((appliedSlab.price + transportPerUnit).toFixed(2));
    const savingsPerUnit = Number(Math.max(0, soloBaselinePrice - landedPerUnit).toFixed(2));
    const userShareRatio = totalQuantity > 0 ? userQuantity / totalQuantity : 0;
    const userTransportShare = Number((sup.transportCost * userShareRatio).toFixed(2));
    const userTotalCost = Number((landedPerUnit * userQuantity).toFixed(2));
    const userSavings = Number((savingsPerUnit * userQuantity).toFixed(2));
    const totalGroupSavings = Number((savingsPerUnit * totalQuantity).toFixed(2));

    const shopBreakdown = [
      {
        shopId: userShop.id,
        shopName: userShop.name,
        area: userShop.area,
        isUser: true,
        quantity: userQuantity,
        transportShare: userTransportShare,
        totalPayable: userTotalCost,
        savings: userSavings
      },
      ...matchedPartners.map((p) => ({
        shopId: p.shopId,
        shopName: p.shopName,
        area: p.area,
        distanceKm: p.distanceKm,
        isUser: false,
        quantity: p.quantity,
        transportShare: Number((sup.transportCost * (p.quantity / totalQuantity)).toFixed(2)),
        totalPayable: Number((landedPerUnit * p.quantity).toFixed(2)),
        savings: Number((savingsPerUnit * p.quantity).toFixed(2))
      }))
    ];

    allQuotes.push({
      supplierId: sup.id,
      supplierName: sup.name,
      market: sup.market,
      deliveryDays: sup.deliveryDays,
      minOrderQty: sup.minOrderQty,
      belowMinOrder,
      shortfallQty,
      slabMinQty: appliedSlab.minQty,
      baseUnitPrice: appliedSlab.price,
      nextSlab,
      totalTransportCost: sup.transportCost,
      transportPerUnit: Number(transportPerUnit.toFixed(2)),
      landedPerUnit,
      soloBaselinePrice,
      savingsPerUnit,
      userTransportShare,
      userTotalCost,
      userSavings,
      totalGroupSavings,
      shopBreakdown
    });
  }

  // Sort eligible quotes by lowest landed per-unit cost (tie-break: faster delivery)
  const eligibleQuotes = allQuotes
    .filter((q) => !q.belowMinOrder)
    .sort((a, b) => a.landedPerUnit - b.landedPerUnit || a.deliveryDays - b.deliveryDays);

  const ineligibleQuotes = allQuotes
    .filter((q) => q.belowMinOrder)
    .sort((a, b) => a.minOrderQty - b.minOrderQty || a.landedPerUnit - b.landedPerUnit);

  const bestQuote = eligibleQuotes[0] || null;

  // Build next-best-option suggestion whenever below all minimums or a cheaper bulk supplier is locked
  let nextBestOption = null;
  if (!bestQuote && ineligibleQuotes.length > 0) {
    const nearestSupplier = ineligibleQuotes[0];
    nextBestOption = {
      type: 'top_up_or_wait',
      recommendedSupplier: nearestSupplier.supplierName,
      requiredMinQty: nearestSupplier.minOrderQty,
      shortfallQty: nearestSupplier.shortfallQty,
      projectedUnitPrice: Number(
        (selectSlabPrice(seed.suppliers.find((s) => s.id === nearestSupplier.supplierId).catalog[request.productId], nearestSupplier.minOrderQty).appliedSlab.price +
          nearestSupplier.totalTransportCost / nearestSupplier.minOrderQty).toFixed(2)
      ),
      soloFallbackPrice: soloBaselinePrice,
      message: `Add ${nearestSupplier.shortfallQty} ${unit} more (or invite 1 nearby shop) to unlock ${nearestSupplier.supplierName}'s ${nearestSupplier.minOrderQty} ${unit} minimum order, or buy solo locally at ₹${soloBaselinePrice}/${unit}.`
    };
  } else if (bestQuote && ineligibleQuotes.length > 0) {
    const cheaperLocked = ineligibleQuotes.find((q) => q.baseUnitPrice < bestQuote.baseUnitPrice);
    if (cheaperLocked) {
      nextBestOption = {
        type: 'unlock_bigger_slab',
        recommendedSupplier: cheaperLocked.supplierName,
        requiredMinQty: cheaperLocked.minOrderQty,
        shortfallQty: cheaperLocked.shortfallQty,
        message: `${cheaperLocked.shortfallQty} ${unit} more unlocks ${cheaperLocked.supplierName} (min ${cheaperLocked.minOrderQty} ${unit}).`
      };
    }
  }

  const rankedQuotes = [...eligibleQuotes, ...ineligibleQuotes];

  const summary = {
    productId: request.productId,
    productMeta,
    unit,
    userShop,
    userQuantity,
    partnerQuantity,
    totalQuantity,
    targetSlabQty,
    shopCount,
    radiusKm,
    deadline: userDeadline,
    deadlineLabel: request.deadlineLabel || userDeadline,
    matchedPartners,
    quotes: rankedQuotes,
    eligibleQuoteCount: eligibleQuotes.length,
    bestQuote,
    belowAllMinimums: bestQuote === null,
    nextBestOption
  };

  summary.spokenProposal = buildSpokenProposal(summary, lang);
  return summary;
}

/**
 * Aggregate an entire multi-item order and return combined savings + spoken summary.
 */
export function aggregateOrder(items = [], options = {}) {
  const groups = items.map((item) =>
    aggregateItemRequest(
      {
        ...item,
        deadline: item.deadline || options.deadline,
        deadlineLabel: item.deadlineLabel || options.deadlineLabel
      },
      options
    )
  );

  const totalUserSavings = Number(
    groups.reduce((sum, g) => sum + (g.bestQuote?.userSavings || 0), 0).toFixed(2)
  );
  const totalGroupSavings = Number(
    groups.reduce((sum, g) => sum + (g.bestQuote?.totalGroupSavings || 0), 0).toFixed(2)
  );
  const totalUserPayable = Number(
    groups.reduce((sum, g) => sum + (g.bestQuote?.userTotalCost || g.userQuantity * g.productMeta.soloPricePerUnit), 0).toFixed(2)
  );

  const spokenSummary = groups.map((g) => g.spokenProposal).join(' ');

  return {
    groups,
    totalUserSavings,
    totalGroupSavings,
    totalUserPayable,
    spokenSummary
  };
}
