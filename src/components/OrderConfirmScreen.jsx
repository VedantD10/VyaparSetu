import React from 'react';
import { CheckIcon, CrossIcon, MicIcon, PackageIcon } from './Icons.jsx';
import { PRODUCT_NAMES, UI_STRINGS, UNIT_LABELS } from '../voice/uiCopy.js';

export default function OrderConfirmScreen({
  lang,
  items,
  deadlineLabel,
  deadline,
  onUpdateQty,
  onRemoveItem,
  onConfirmHaan,
  onEditSpeech
}) {
  const t = UI_STRINGS[lang] || UI_STRINGS.hi;
  const prodDict = PRODUCT_NAMES[lang] || PRODUCT_NAMES.hi;
  const unitDict = UNIT_LABELS[lang] || UNIT_LABELS.hi;

  return (
    <section className="surface-card" aria-label={t.confirmTitle}>
      <div className="section-header">
        <span className="eyebrow-tag">{t.confirmStep}</span>
        <h2 className="section-title">{t.confirmTitle}</h2>
        <p className="section-sub">
          {t.deliveryBy}: <strong>{deadlineLabel}</strong> ({deadline})
        </p>
      </div>

      <div className="item-list">
        {items.map((item, idx) => {
          const displayName = prodDict[item.productId] || item.productName;
          const displayUnit = unitDict[item.unit] || item.unit;

          return (
            <div key={`${item.productId}-${idx}`} className="editable-item-card">
              <div className="item-left">
                <span className="item-icon-circle">
                  <PackageIcon size={22} />
                </span>
                <div>
                  <div className="item-name">{displayName}</div>
                  <div className="item-meta">
                    {t.confidenceLabel}: {Math.round((item.confidence || 0.9) * 100)}%
                  </div>
                </div>
              </div>

              <div className="qty-controls">
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => onUpdateQty(idx, Math.max(5, item.quantity - 5))}
                  aria-label="-5"
                >
                  −5
                </button>
                <div className="qty-readout">
                  <strong>{item.quantity}</strong> <span>{displayUnit}</span>
                </div>
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => onUpdateQty(idx, item.quantity + 5)}
                  aria-label="+5"
                >
                  +5
                </button>
                {items.length > 1 && (
                  <button
                    type="button"
                    className="remove-item-btn"
                    onClick={() => onRemoveItem(idx)}
                    aria-label="Remove"
                  >
                    <CrossIcon size={18} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="primary-cta-row">
        <button type="button" className="btn-primary-green" onClick={onConfirmHaan}>
          <CheckIcon size={20} />
          <span>{t.confirmCta}</span>
        </button>
        <button type="button" className="btn-secondary-neutral" onClick={onEditSpeech}>
          <MicIcon size={20} />
          <span>{t.speakAgainCta}</span>
        </button>
      </div>
    </section>
  );
}
