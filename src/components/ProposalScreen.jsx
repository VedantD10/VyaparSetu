import React from 'react';
import { AlertIcon, CheckIcon, CrossIcon, UsersIcon } from './Icons.jsx';
import { PRODUCT_NAMES, UI_STRINGS, UNIT_LABELS } from '../voice/uiCopy.js';

export default function ProposalScreen({
  lang,
  aggregation,
  selectedSuppliers,
  onSelectSupplier,
  onJoinGroupHaan,
  onDeclineNahi
}) {
  if (!aggregation || !aggregation.groups?.length) return null;
  const t = UI_STRINGS[lang] || UI_STRINGS.hi;
  const prodDict = PRODUCT_NAMES[lang] || PRODUCT_NAMES.hi;
  const unitDict = UNIT_LABELS[lang] || UNIT_LABELS.hi;

  return (
    <section className="surface-card" aria-label={t.proposalTitle}>
      <div className="proposal-header-row">
        <div>
          <span className="eyebrow-tag">{t.proposalStep}</span>
          <h2 className="section-title">{t.proposalTitle}</h2>
        </div>
        <div className="savings-badge" data-testid="total-savings-badge">
          {t.totalSavingsBadge(Math.round(aggregation.totalUserSavings))}
        </div>
      </div>

      {aggregation.groups.map((group) => {
        const chosenId = selectedSuppliers[group.productId] || group.bestQuote?.supplierId;
        const activeQuote =
          group.quotes.find((q) => q.supplierId === chosenId) || group.bestQuote;
        const slabGoal = group.targetSlabQty || 100;
        const pct = Math.min(100, Math.round((group.totalQuantity / slabGoal) * 100));
        const topThreeQuotes = group.quotes.slice(0, 3);
        const prodName = prodDict[group.productId] || group.productMeta.name;
        const unitName = unitDict[group.unit] || group.unit;

        return (
          <div key={group.productId} className="group-product-block">
            <div className="group-summary-header">
              <div>
                <h3 className="group-prod-title">{prodName}</h3>
                <p className="group-shops-line">
                  {t.shopsMatchedLine(group.shopCount, group.userQuantity, group.partnerQuantity, unitName)}
                </p>
              </div>
              {activeQuote && (
                <div className="per-unit-save-pill">
                  {t.perUnitSave(activeQuote.savingsPerUnit, unitName)}
                </div>
              )}
            </div>

            <div className="slab-progress-box">
              <div className="slab-progress-labels">
                <strong>{t.groupVolumeLabel(group.totalQuantity, slabGoal, unitName)}</strong>
                <span className="slab-status-tag">
                  {group.totalQuantity >= slabGoal
                    ? t.slabUnlocked(slabGoal, unitName)
                    : t.slabRemaining(slabGoal - group.totalQuantity, unitName)}
                </span>
              </div>

              <div
                className="progress-track"
                role="progressbar"
                aria-valuenow={group.totalQuantity}
                aria-valuemin={0}
                aria-valuemax={slabGoal}
              >
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>

              {group.matchedPartners.length > 0 && (
                <div className="partner-chips">
                  <span className="partner-chip partner-you">
                    {t.yourShopChip(group.userShop.area, group.userQuantity, unitName)}
                  </span>
                  {group.matchedPartners.map((p) => (
                    <span key={p.shopId} className="partner-chip">
                      <UsersIcon size={15} />
                      <span>{p.shopName} ({p.area}): {p.quantity} {unitName}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {group.belowAllMinimums && (
              <div className="notice-banner" role="alert">
                <AlertIcon size={20} />
                <span>{t.belowMinWarning}</span>
              </div>
            )}

            <h4 className="sub-heading">{t.supplierSectionTitle}</h4>
            <div className="supplier-grid">
              {topThreeQuotes.map((quote, idx) => {
                const isBest = group.bestQuote?.supplierId === quote.supplierId && idx === 0;
                const isSelected = chosenId === quote.supplierId;

                return (
                  <button
                    type="button"
                    key={quote.supplierId}
                    disabled={quote.belowMinOrder}
                    onClick={() => onSelectSupplier(group.productId, quote.supplierId)}
                    className={`supplier-card ${isBest ? 'supplier-best' : ''} ${isSelected ? 'supplier-selected' : ''} ${quote.belowMinOrder ? 'supplier-locked' : ''}`}
                  >
                    {isBest && (
                      <span className="best-ribbon">
                        <CheckIcon size={14} />
                        <span>{t.bestOptionTag}</span>
                      </span>
                    )}
                    {quote.belowMinOrder && (
                      <span className="locked-ribbon">
                        {t.minNeededTag(quote.minOrderQty, unitName)}
                      </span>
                    )}

                    <div className="sup-name">{quote.supplierName}</div>
                    <div className="sup-market">
                      {quote.market} • {t.deliveryDaysText(quote.deliveryDays)}
                    </div>

                    <div className="sup-price-big">
                      ₹{quote.landedPerUnit}
                      <span className="sup-unit">/{unitName}</span>
                    </div>

                    <div className="sup-breakdown">
                      <span>{t.wholesaleRate(quote.baseUnitPrice, unitName)}</span>
                      <span>{t.yourTransport(quote.userTransportShare)}</span>
                    </div>

                    <div className="sup-user-save">
                      {t.yourSavingLine(Math.round(quote.userSavings), quote.soloBaselinePrice, unitName)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="join-prompt-box">
        <div className="join-summary-text">
          {t.payableSummary(
            Math.round(aggregation.totalUserPayable),
            Math.round(aggregation.totalUserSavings)
          )}
        </div>
        <div className="primary-cta-row">
          <button
            type="button"
            className="btn-primary-green"
            data-testid="join-group-haan-btn"
            onClick={onJoinGroupHaan}
          >
            <CheckIcon size={20} />
            <span>{t.joinGroupCta}</span>
          </button>
          <button type="button" className="btn-secondary-neutral" onClick={onDeclineNahi}>
            <CrossIcon size={18} />
            <span>{t.changeOrderCta}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
