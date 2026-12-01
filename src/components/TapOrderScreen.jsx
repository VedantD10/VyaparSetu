import React, { useState } from 'react';
import { AlertIcon, CheckIcon, MicIcon, PackageIcon } from './Icons.jsx';
import { PRODUCT_NAMES, UI_STRINGS, UNIT_LABELS } from '../voice/uiCopy.js';

export const TAP_PRODUCTS = [
  { id: 'chawal', unit: 'kg', defaultQty: 20 },
  { id: 'cheeni', unit: 'kg', defaultQty: 10 },
  { id: 'atta', unit: 'kg', defaultQty: 30 },
  { id: 'tel', unit: 'litre', defaultQty: 15 },
  { id: 'dal', unit: 'kg', defaultQty: 20 },
  { id: 'namak', unit: 'kg', defaultQty: 25 },
  { id: 'saboon', unit: 'pack', defaultQty: 24 },
  { id: 'chai_patti', unit: 'kg', defaultQty: 10 }
];

export function QuickProductIcons({ lang, onPickProduct }) {
  const t = UI_STRINGS[lang] || UI_STRINGS.hi;
  const prodDict = PRODUCT_NAMES[lang] || PRODUCT_NAMES.hi;
  const unitDict = UNIT_LABELS[lang] || UNIT_LABELS.hi;

  return (
    <div className="tap-icons-wrap" data-testid="noisy-tap-icons">
      <div className="notice-banner" role="alert">
        <AlertIcon size={20} />
        <span>{t.noisyTip}</span>
      </div>
      <div className="tap-icon-grid">
        {TAP_PRODUCTS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="tap-icon-btn"
            data-testid={`tap-icon-${p.id}`}
            onClick={() => onPickProduct(p)}
          >
            <PackageIcon size={22} />
            <span className="tap-prod-label">{prodDict[p.id]}</span>
            <span className="tap-sub">
              {p.defaultQty} {unitDict[p.unit]}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function TapOrderScreen({ lang, onSubmitTapOrder, onBackToVoice }) {
  const [selectedProd, setSelectedProd] = useState(TAP_PRODUCTS[0]);
  const [selectedQty, setSelectedQty] = useState(20);
  const [selectedDay, setSelectedDay] = useState('Friday');

  const t = UI_STRINGS[lang] || UI_STRINGS.hi;
  const prodDict = PRODUCT_NAMES[lang] || PRODUCT_NAMES.hi;
  const unitDict = UNIT_LABELS[lang] || UNIT_LABELS.hi;
  const currentUnit = unitDict[selectedProd.unit] || selectedProd.unit;

  return (
    <section
      className="surface-card big-tap-screen"
      data-testid="big-button-tap-screen"
      aria-label={t.pickProductHeading}
    >
      <div className="notice-banner" role="alert">
        <AlertIcon size={20} />
        <span>{t.escalatedNotice}</span>
      </div>

      <h3 className="sub-heading">{t.pickProductHeading}</h3>
      <div className="tap-icon-grid">
        {TAP_PRODUCTS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`tap-icon-btn ${selectedProd.id === p.id ? 'tap-icon-selected' : ''}`}
            onClick={() => {
              setSelectedProd(p);
              setSelectedQty(p.defaultQty);
            }}
          >
            <PackageIcon size={22} />
            <span className="tap-prod-label">{prodDict[p.id]}</span>
          </button>
        ))}
      </div>

      <h3 className="sub-heading">{t.pickQtyHeading(currentUnit)}</h3>
      <div className="big-qty-grid">
        {[10, 20, 30, 50, 100].map((q) => (
          <button
            key={q}
            type="button"
            className={`big-qty-btn ${selectedQty === q ? 'big-qty-selected' : ''}`}
            onClick={() => setSelectedQty(q)}
          >
            {q} {currentUnit}
          </button>
        ))}
      </div>

      <h3 className="sub-heading">{t.pickDayHeading}</h3>
      <div className="big-day-grid">
        {t.days.map((d) => (
          <button
            key={d.val}
            type="button"
            className={`big-qty-btn ${selectedDay === d.val ? 'big-qty-selected' : ''}`}
            onClick={() => setSelectedDay(d.val)}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="primary-cta-row">
        <button
          type="button"
          className="btn-primary-green"
          data-testid="submit-big-tap-btn"
          onClick={() =>
            onSubmitTapOrder(`${selectedQty} ${selectedProd.unit} ${selectedProd.id} ${selectedDay} tak`)
          }
        >
          <CheckIcon size={20} />
          <span>{t.submitTapCta(selectedQty, currentUnit, prodDict[selectedProd.id])}</span>
        </button>
        <button type="button" className="btn-secondary-neutral" onClick={onBackToVoice}>
          <MicIcon size={20} />
          <span>{t.backToMicCta}</span>
        </button>
      </div>
    </section>
  );
}
