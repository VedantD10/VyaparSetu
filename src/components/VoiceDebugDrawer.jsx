import React from 'react';
import { CloseIcon } from './Icons.jsx';
import { UI_STRINGS } from '../voice/uiCopy.js';

export default function VoiceDebugDrawer({
  isOpen,
  onClose,
  lang,
  shopArea,
  areas,
  onChangeArea,
  transcript,
  asrConfidence,
  unclearStreak,
  dialogueState,
  parsedResult,
  onSimulateLowConfidence,
  onSimulateUnclearNoise,
  onSimulateSilence
}) {
  if (!isOpen) return null;
  const t = UI_STRINGS[lang] || UI_STRINGS.hi;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="debug-drawer"
        data-testid="voice-debug-panel"
        aria-label={t.debugTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <h2 className="drawer-title">{t.debugTitle}</h2>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <div className="drawer-field">
          <label className="drawer-label" htmlFor="nagpur-area-select">
            {t.areaLabel}
          </label>
          <select
            id="nagpur-area-select"
            className="drawer-select"
            value={shopArea}
            onChange={(e) => onChangeArea(e.target.value)}
          >
            {areas.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        </div>

        <div className="debug-metrics-grid">
          <div className="debug-metric">
            <span className="debug-k">{t.stateLabel}</span>
            <strong className="debug-v" data-testid="dialogue-state">
              State: {dialogueState}
            </strong>
          </div>
          <div className="debug-metric">
            <span className="debug-k">{t.asrConfLabel}</span>
            <strong className="debug-v">{Math.round((asrConfidence ?? 1) * 100)}%</strong>
          </div>
          <div className="debug-metric">
            <span className="debug-k">{t.parseConfLabel}</span>
            <strong className="debug-v">
              {parsedResult ? `${Math.round((parsedResult.overallConfidence || 0) * 100)}%` : '—'}
            </strong>
          </div>
          <div className="debug-metric">
            <span className="debug-k">{t.unclearLabel}</span>
            <strong className="debug-v">{unclearStreak} / 2</strong>
          </div>
        </div>

        <div className="drawer-field">
          <span className="debug-k">{t.transcriptLabel}</span>
          <code className="debug-transcript">{transcript || '—'}</code>
        </div>

        <div className="debug-sim-row">
          <button
            type="button"
            className="debug-sim-btn"
            data-testid="sim-low-conf-btn"
            onClick={onSimulateLowConfidence}
          >
            {t.simLowBtn}
          </button>
          <button
            type="button"
            className="debug-sim-btn"
            data-testid="sim-unclear-btn"
            onClick={onSimulateUnclearNoise}
          >
            {t.simNoiseBtn}
          </button>
          <button
            type="button"
            className="debug-sim-btn"
            data-testid="sim-silence-btn"
            onClick={onSimulateSilence}
          >
            {t.simSilenceBtn}
          </button>
        </div>

        <div className="drawer-field">
          <span className="debug-k">{t.jsonLabel}</span>
          <pre className="debug-json" data-testid="voice-debug-json">
            {parsedResult ? JSON.stringify(parsedResult, null, 2) : '{}'}
          </pre>
        </div>
      </aside>
    </div>
  );
}
