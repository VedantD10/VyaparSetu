import React from 'react';
import { CheckIcon, LogoMark, TruckIcon, UsersIcon, VolumeIcon } from './Icons.jsx';
import { UI_STRINGS } from '../voice/uiCopy.js';

const STAGE_ICONS = [UsersIcon, CheckIcon, TruckIcon, LogoMark];

export default function TrackingScreen({
  lang,
  activeOrder,
  stageIndex,
  onAdvanceStage,
  onNewOrder
}) {
  if (!activeOrder) return null;
  const t = UI_STRINGS[lang] || UI_STRINGS.hi;
  const stages = t.stages;

  return (
    <section className="surface-card" aria-label={t.trackingTitle}>
      <div className="section-header">
        <span className="eyebrow-tag">{t.trackingStep(activeOrder.orderId)}</span>
        <h2 className="section-title">{t.trackingTitle}</h2>
        <p className="section-sub">
          {t.payableSummary(
            Math.round(activeOrder.aggregation.totalUserPayable),
            Math.round(activeOrder.aggregation.totalUserSavings)
          )}
        </p>
      </div>

      <ol className="tracking-timeline">
        {stages.map((stageName, idx) => {
          const IconComp = STAGE_ICONS[idx] || CheckIcon;
          const statusKey =
            idx < stageIndex ? 'done' : idx === stageIndex ? 'current' : 'upcoming';

          return (
            <li key={stageName} className={`timeline-step stage-${statusKey}`}>
              <div className="timeline-marker">
                <IconComp size={22} />
              </div>
              <div className="timeline-body">
                <div className="timeline-title">{stageName}</div>
                <div className="timeline-status">{t.stageStatus[statusKey]}</div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="primary-cta-row">
        {stageIndex < stages.length - 1 && (
          <button type="button" className="btn-primary-saffron" onClick={onAdvanceStage}>
            <VolumeIcon size={20} />
            <span>{t.nextUpdateCta}</span>
          </button>
        )}
        <button type="button" className="btn-secondary-neutral" onClick={onNewOrder}>
          <span>{t.newOrderCta}</span>
        </button>
      </div>
    </section>
  );
}
