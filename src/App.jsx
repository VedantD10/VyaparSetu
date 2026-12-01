import React, { useEffect, useRef, useState } from 'react';
import {
  isSpeechRecognitionSupported,
  speakText,
  startSpeechCapture,
  stopSpeaking
} from './voice/speech.js';
import { DIALOGUE_COPY } from './voice/messages.js';
import { UI_STRINGS, UNIT_LABELS } from './voice/uiCopy.js';
import {
  CheckIcon,
  CloseIcon,
  CrossIcon,
  DebugIcon,
  HelpIcon,
  LogoMark,
  MicIcon,
  PlayIcon,
  RepeatIcon,
  SendIcon,
  StopIcon
} from './components/Icons.jsx';
import OrderConfirmScreen from './components/OrderConfirmScreen.jsx';
import ProposalScreen from './components/ProposalScreen.jsx';
import TrackingScreen from './components/TrackingScreen.jsx';
import TapOrderScreen, { QuickProductIcons } from './components/TapOrderScreen.jsx';
import VoiceDebugDrawer from './components/VoiceDebugDrawer.jsx';

const NAGPUR_SHOPS = {
  Sitabuldi: { id: 'shop-user', name: 'Apna Kirana Store', area: 'Sitabuldi', lat: 21.1458, lng: 79.0882 },
  Dharampeth: { id: 'shop-user-dh', name: 'Apna Kirana Store', area: 'Dharampeth', lat: 21.1435, lng: 79.0695 },
  Itwari: { id: 'shop-user-it', name: 'Apna Kirana Store', area: 'Itwari', lat: 21.1532, lng: 79.1098 },
  Sadar: { id: 'shop-user-sd', name: 'Apna Kirana Store', area: 'Sadar', lat: 21.1605, lng: 79.0830 },
  'Manish Nagar': { id: 'shop-user-mn', name: 'Apna Kirana Store', area: 'Manish Nagar', lat: 21.0948, lng: 79.0625 }
};

export default function App() {
  const [config, setConfig] = useState({
    geminiEnabled: false,
    modeMessage: 'key not set - using offline mode'
  });
  const [keyBannerDismissed, setKeyBannerDismissed] = useState(false);

  // 10-state dialogue machine:
  // IDLE -> LISTENING -> PARSED -> CONFIRM_ORDER -> FOLLOWUP -> AGGREGATING -> PROPOSAL -> CONFIRM_JOIN -> ORDER_PLACED -> TRACKING
  const [dialogueState, setDialogueState] = useState('IDLE');
  const [lang, setLang] = useState('hi');
  const [shopArea, setShopArea] = useState('Sitabuldi');
  const [speechSupported] = useState(() => isSpeechRecognitionSupported());

  // Live captions appear ONLY after first interaction; never show stale user caption on IDLE
  const [hasInteracted, setHasInteracted] = useState(false);
  const [userCaption, setUserCaption] = useState('');
  const [botCaption, setBotCaption] = useState('');
  const [typedInput, setTypedInput] = useState('');

  // Robustness & debug state
  const [lastAsrConfidence, setLastAsrConfidence] = useState(1.0);
  const [unclearStreak, setUnclearStreak] = useState(0);
  const unclearStreakRef = useRef(0);
  const [showNoisyTip, setShowNoisyTip] = useState(false);
  const [bigTapMode, setBigTapMode] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);

  // Order, aggregation & tracking data
  const [parsedResult, setParsedResult] = useState(null);
  const [items, setItems] = useState([]);
  const [deadline, setDeadline] = useState('');
  const [deadlineLabel, setDeadlineLabel] = useState('Friday');
  const [followupQuestion, setFollowupQuestion] = useState('');
  const [aggregation, setAggregation] = useState(null);
  const [selectedSuppliers, setSelectedSuppliers] = useState({});
  const [activeOrder, setActiveOrder] = useState(null);
  const [trackingStage, setTrackingStage] = useState(1);

  // Demo mode runner
  const [demoRunning, setDemoRunning] = useState(false);
  const demoAbortRef = useRef(false);
  const recRef = useRef(null);
  const lastSpokenRef = useRef(DIALOGUE_COPY.hi.greeting);

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setConfig((prev) => ({ ...prev, ...data })))
      .catch(() => {});
  }, []);

  const resetUnclear = () => {
    unclearStreakRef.current = 0;
    setUnclearStreak(0);
  };

  const goIdleClean = () => {
    setDialogueState('IDLE');
    setUserCaption('');
  };

  const say = async (text, targetLang = lang) => {
    if (!text) return;
    setHasInteracted(true);
    lastSpokenRef.current = text;
    setBotCaption(text);
    await speakText(text, targetLang);
  };

  const triggerUnclearFallback = async (activeLang = lang) => {
    const nextStreak = unclearStreakRef.current + 1;
    unclearStreakRef.current = nextStreak;
    setUnclearStreak(nextStreak);
    setShowNoisyTip(true);

    if (nextStreak >= 2) {
      setBigTapMode(true);
      await say(
        'Awaaz saaf nahi aayi, dobara boliye. Baazaar mein shor zyada hai — bade button dabaakar saamaan chunein.',
        activeLang
      );
    } else {
      await say('Awaaz saaf nahi aayi, dobara boliye.', activeLang);
    }
  };

  const runAggregationFlow = async (orderItems, dl, dlLabel, activeLang) => {
    const t = UI_STRINGS[activeLang] || UI_STRINGS.hi;
    setDialogueState('AGGREGATING');
    setHasInteracted(true);
    setBotCaption(t.aggregatingTitle);

    const res = await fetch('/api/aggregate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: orderItems,
        deadline: dl,
        deadlineLabel: dlLabel,
        lang: activeLang,
        userShop: NAGPUR_SHOPS[shopArea]
      })
    });
    const aggData = await res.json();
    setAggregation(aggData);

    const defaults = {};
    for (const g of aggData.groups || []) {
      if (g.bestQuote) defaults[g.productId] = g.bestQuote.supplierId;
    }
    setSelectedSuppliers(defaults);

    setDialogueState('PROPOSAL');
    await say(aggData.spokenSummary, activeLang);
    setDialogueState('CONFIRM_JOIN');
  };

  const finalizeJoinOrder = async (activeLang = lang, aggOverride = null) => {
    const aggToUse = aggOverride || aggregation;
    if (!aggToUse) return;

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        explicitHaan: true,
        aggregation: aggToUse,
        selectedSuppliers,
        userShop: NAGPUR_SHOPS[shopArea]
      })
    });
    if (!res.ok) return;
    const orderRecord = await res.json();
    setActiveOrder(orderRecord);
    setTrackingStage(1);
    setDialogueState('ORDER_PLACED');

    const copy = DIALOGUE_COPY[activeLang] || DIALOGUE_COPY.hi;
    await say(
      copy.orderPlacedSpeech(
        orderRecord.orderId,
        aggToUse.totalUserPayable,
        aggToUse.totalUserSavings
      ),
      activeLang
    );
    setDialogueState('TRACKING');
  };

  const handleUtterance = async (rawText, asrConfidence = 1.0) => {
    const text = (rawText || '').trim();
    if (!text) return;
    setHasInteracted(true);
    setUserCaption(text);
    setLastAsrConfidence(asrConfidence);

    if (asrConfidence < 0.55) {
      const parsedLow = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, asrConfidence })
      }).then((r) => r.json());
      setParsedResult(parsedLow);
      await triggerUnclearFallback(lang);
      return;
    }

    if (dialogueState === 'FOLLOWUP' && items.length > 0) {
      const numMatch = text.match(/\b(\d+)\b/);
      const parsedFollow = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, asrConfidence })
      }).then((r) => r.json());

      setParsedResult(parsedFollow);

      const resolvedQty =
        parsedFollow.items?.[0]?.quantity ||
        (numMatch ? Number(numMatch[1]) : null);

      if (resolvedQty && resolvedQty > 0) {
        const updated = items.map((it, idx) =>
          idx === 0 ? { ...it, quantity: resolvedQty, confidence: 0.96 } : it
        );
        setItems(updated);
        resetUnclear();
        setShowNoisyTip(false);
        setBigTapMode(false);
        setFollowupQuestion('');
        setDialogueState('CONFIRM_ORDER');
        const copy = DIALOGUE_COPY[lang] || DIALOGUE_COPY.hi;
        await say(copy.confirmReadback(updated, deadlineLabel), lang);
        return;
      }
    }

    const parsed = await fetch('/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, asrConfidence })
    }).then((r) => r.json());

    setParsedResult(parsed);

    let activeLang = lang;
    if (parsed.detectedLanguage && ['hi', 'mr', 'en'].includes(parsed.detectedLanguage)) {
      activeLang = parsed.detectedLanguage;
      setLang(activeLang);
    }
    const copy = DIALOGUE_COPY[activeLang] || DIALOGUE_COPY.hi;

    if (parsed.intent === 'repeat') {
      await say(lastSpokenRef.current, activeLang);
      return;
    }
    if (parsed.intent === 'help') {
      await say(copy.helpText, activeLang);
      return;
    }
    if (parsed.intent === 'cancel') {
      setItems([]);
      setAggregation(null);
      setBigTapMode(false);
      setShowNoisyTip(false);
      resetUnclear();
      goIdleClean();
      await say(copy.cancelled, activeLang);
      return;
    }
    if (parsed.intent === 'track') {
      if (activeOrder) {
        setDialogueState('TRACKING');
        await say(copy.trackingNotifications[trackingStage] || copy.trackingNotifications[1], activeLang);
      } else {
        await say(copy.noActiveOrder, activeLang);
      }
      return;
    }
    if (parsed.intent === 'change') {
      if (items.length > 0) {
        setDialogueState('CONFIRM_ORDER');
        await say(copy.changePrompt, activeLang);
      } else {
        goIdleClean();
        await say(copy.greeting, activeLang);
      }
      return;
    }
    if (parsed.intent === 'yes') {
      resetUnclear();
      setShowNoisyTip(false);
      if (dialogueState === 'CONFIRM_ORDER' && items.length > 0) {
        await runAggregationFlow(items, deadline, deadlineLabel, activeLang);
        return;
      }
      if ((dialogueState === 'PROPOSAL' || dialogueState === 'CONFIRM_JOIN') && aggregation) {
        await finalizeJoinOrder(activeLang);
        return;
      }
    }
    if (parsed.intent === 'no') {
      if (dialogueState === 'PROPOSAL' || dialogueState === 'CONFIRM_JOIN') {
        setDialogueState('CONFIRM_ORDER');
        await say(copy.changePrompt, activeLang);
        return;
      }
      if (dialogueState === 'CONFIRM_ORDER') {
        goIdleClean();
        await say(copy.greeting, activeLang);
        return;
      }
    }

    setDialogueState('PARSED');
    if (parsed.items && parsed.items.length > 0) {
      setItems(parsed.items);
      setDeadline(parsed.deadline);
      setDeadlineLabel(parsed.deadlineLabel);
      setBigTapMode(false);

      if (parsed.needsFollowup) {
        setShowNoisyTip(true);
        const q = parsed.followupQuestion || '20 ya 30 kilo?';
        setFollowupQuestion(q);
        setDialogueState('FOLLOWUP');
        await say(q, activeLang);
      } else {
        resetUnclear();
        setShowNoisyTip(false);
        setFollowupQuestion('');
        setDialogueState('CONFIRM_ORDER');
        await say(copy.confirmReadback(parsed.items, parsed.deadlineLabel), activeLang);
      }
    } else {
      await triggerUnclearFallback(activeLang);
    }
  };

  const handleMicTap = () => {
    stopSpeaking();
    setHasInteracted(true);

    if (dialogueState === 'LISTENING') {
      recRef.current?.stop();
      if (items.length) setDialogueState('CONFIRM_ORDER');
      else goIdleClean();
      return;
    }

    const copy = DIALOGUE_COPY[lang] || DIALOGUE_COPY.hi;
    setDialogueState('LISTENING');
    setBotCaption(copy.listeningPrompt);

    recRef.current = startSpeechCapture({
      lang,
      silenceTimeoutMs: 5000,
      onInterim: (interim) => setUserCaption(interim),
      onFinal: ({ transcript, confidence }) => {
        handleUtterance(transcript, confidence);
      },
      onSilence: async () => {
        if (items.length) setDialogueState('CONFIRM_ORDER');
        else goIdleClean();
        await say(copy.silenceReprompt, lang);
      },
      onError: async () => {
        if (items.length) setDialogueState('CONFIRM_ORDER');
        else goIdleClean();
        await triggerUnclearFallback(lang);
      }
    });
  };

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    if (!typedInput.trim()) return;
    const text = typedInput.trim();
    setTypedInput('');
    handleUtterance(text, 0.98);
  };

  const startDemoMode = async () => {
    if (demoRunning) {
      demoAbortRef.current = true;
      stopSpeaking();
      setDemoRunning(false);
      return;
    }

    demoAbortRef.current = false;
    setDemoRunning(true);
    setHasInteracted(true);
    setBigTapMode(false);
    setShowNoisyTip(false);
    resetUnclear();
    setLang('hi');
    setShopArea('Sitabuldi');
    setActiveOrder(null);
    setAggregation(null);
    setItems([]);

    const pause = (ms) => new Promise((r) => setTimeout(r, ms));

    try {
      goIdleClean();
      await say('Namaste! Bataiye, kya chahiye?', 'hi');
      if (demoAbortRef.current) return;
      await pause(350);

      setDialogueState('LISTENING');
      const demoUtterance = 'Mujhe 20 kilo chawal chahiye, Friday tak';
      setUserCaption(demoUtterance);
      await pause(650);
      if (demoAbortRef.current) return;

      setDialogueState('PARSED');
      const parsed = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: demoUtterance, asrConfidence: 0.96 })
      }).then((r) => r.json());
      setParsedResult(parsed);
      setLastAsrConfidence(0.96);
      setItems(parsed.items);
      setDeadline(parsed.deadline);
      setDeadlineLabel('Friday');

      setDialogueState('CONFIRM_ORDER');
      await say(DIALOGUE_COPY.hi.confirmReadback(parsed.items, 'Friday'), 'hi');
      if (demoAbortRef.current) return;
      await pause(450);

      setUserCaption('Haan, sahi hai');
      setDialogueState('AGGREGATING');
      setBotCaption(UI_STRINGS.hi.aggregatingTitle);
      await pause(600);
      if (demoAbortRef.current) return;

      const aggData = await fetch('/api/aggregate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: parsed.items,
          deadline: parsed.deadline,
          deadlineLabel: 'Friday',
          lang: 'hi',
          userShop: NAGPUR_SHOPS.Sitabuldi
        })
      }).then((r) => r.json());

      setAggregation(aggData);
      setSelectedSuppliers({ chawal: aggData.groups[0]?.bestQuote?.supplierId });
      setDialogueState('PROPOSAL');
      await say(aggData.spokenSummary, 'hi');
      if (demoAbortRef.current) return;
      setDialogueState('CONFIRM_JOIN');
      await pause(500);

      setUserCaption('Haan, join karo!');
      await finalizeJoinOrder('hi', aggData);
      if (demoAbortRef.current) return;

      for (let st = 2; st <= 3; st++) {
        await pause(800);
        if (demoAbortRef.current) return;
        setTrackingStage(st);
        await say(DIALOGUE_COPY.hi.trackingNotifications[st], 'hi');
      }
    } finally {
      setDemoRunning(false);
    }
  };

  const handleQuickAction = async (action) => {
    stopSpeaking();
    setHasInteracted(true);
    if (action === 'haan') {
      await handleUtterance(lang === 'mr' ? 'हो' : lang === 'en' ? 'Yes' : 'Haan', 0.99);
    } else if (action === 'nahi') {
      await handleUtterance(lang === 'mr' ? 'नाही, बदलो' : lang === 'en' ? 'No, change' : 'Nahi, badlo', 0.99);
    } else if (action === 'repeat') {
      await say(lastSpokenRef.current, lang);
    } else if (action === 'help') {
      const copy = DIALOGUE_COPY[lang] || DIALOGUE_COPY.hi;
      await say(copy.helpText, lang);
    }
  };

  const t = UI_STRINGS[lang] || UI_STRINGS.hi;
  const unitDict = UNIT_LABELS[lang] || UNIT_LABELS.hi;
  const isHomeView =
    !bigTapMode &&
    (dialogueState === 'IDLE' || dialogueState === 'LISTENING' || dialogueState === 'PARSED');

  // Never show a stale user caption on IDLE
  const visibleUserCaption = dialogueState === 'IDLE' ? '' : userCaption;

  return (
    <div className="page-root">
      {/* 1. Thin Dismissible Offline/Key Notice Banner at Very Top */}
      {!config.geminiEnabled && !keyBannerDismissed && (
        <div className="top-key-banner" data-testid="mode-pill" role="status">
          <span>{t.offlineBanner}</span>
          <button
            type="button"
            className="banner-dismiss-btn"
            onClick={() => setKeyBannerDismissed(true)}
            aria-label="Dismiss"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}

      <div className="app-shell">
        {/* 2. Minimal Header: Small Logo + "VyaparSetu" Left, Language Toggle + Debug Icon Right */}
        <header className="clean-header">
          <div className="brand-left">
            <span className="brand-logo">
              <LogoMark size={20} />
            </span>
            <span className="brand-name">VyaparSetu</span>
          </div>

          <div className="header-right">
            <div className="lang-toggle" role="group" aria-label="Language">
              {[
                { code: 'hi', label: 'हिंदी' },
                { code: 'mr', label: 'मराठी' },
                { code: 'en', label: 'EN' }
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`lang-btn ${lang === l.code ? 'lang-btn-active' : ''}`}
                  onClick={() => setLang(l.code)}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="debug-corner-btn"
              data-testid="voice-debug-toggle"
              aria-label={t.debugTitle}
              onClick={() => setDebugOpen(true)}
            >
              <DebugIcon size={19} />
            </button>
          </div>
        </header>

        {!speechSupported && (
          <div className="chrome-banner" role="status">
            {t.chromeNotice}
          </div>
        )}

        {/* Stop Demo Strip When Demo Runs Across Non-Home Screens */}
        {demoRunning && !isHomeView && (
          <div className="demo-running-row">
            <button
              type="button"
              className="demo-secondary-btn demo-active-stop"
              data-testid="demo-mode-btn"
              onClick={startDemoMode}
            >
              <StopIcon size={18} />
              <span>{t.demoStop}</span>
            </button>
          </div>
        )}

        {/* 3. Live Captions: Light Chat Bubbles Only After First Interaction */}
        {hasInteracted && (botCaption || visibleUserCaption) && (
          <section className="chat-captions" aria-live="polite" data-testid="live-captions">
            {botCaption && (
              <div className="chat-bubble bubble-assistant">
                <span className="bubble-sender">{t.assistantLabel}</span>
                <p className="bubble-text">{botCaption}</p>
              </div>
            )}
            {visibleUserCaption && (
              <div className="chat-bubble bubble-user">
                <span className="bubble-sender">{t.userLabel}</span>
                <p className="bubble-text">{visibleUserCaption}</p>
              </div>
            )}
          </section>
        )}

        {/* Main Screen Content */}
        {bigTapMode ? (
          <TapOrderScreen
            lang={lang}
            onSubmitTapOrder={(phrase) => {
              setBigTapMode(false);
              resetUnclear();
              setShowNoisyTip(false);
              handleUtterance(phrase, 0.99);
            }}
            onBackToVoice={() => {
              setBigTapMode(false);
              resetUnclear();
            }}
          />
        ) : (
          <>
            {isHomeView && (
              <main className="home-hero">
                <h1 className="hero-greeting">{t.greetingHeading}</h1>

                <button
                  type="button"
                  className={`hero-mic-circle ${dialogueState === 'LISTENING' ? 'mic-pulsing' : ''}`}
                  data-testid="huge-mic-btn"
                  onClick={handleMicTap}
                  aria-label={t.micIdleLabel}
                >
                  {dialogueState === 'LISTENING' ? <StopIcon size={42} /> : <MicIcon size={48} />}
                  <span className="hero-mic-label">
                    {dialogueState === 'LISTENING' ? t.micListeningLabel : t.micIdleLabel}
                  </span>
                </button>

                <p className="hero-example-text">{t.exampleLine}</p>

                <button
                  type="button"
                  className={`demo-secondary-btn ${demoRunning ? 'demo-active-stop' : ''}`}
                  data-testid="demo-mode-btn"
                  onClick={startDemoMode}
                >
                  {demoRunning ? <StopIcon size={18} /> : <PlayIcon size={18} />}
                  <span>{demoRunning ? t.demoStop : t.demoStart}</span>
                </button>

                {showNoisyTip && (
                  <QuickProductIcons
                    lang={lang}
                    onPickProduct={(p) =>
                      handleUtterance(`${p.defaultQty} ${p.unit} ${p.id} Friday tak`, 0.99)
                    }
                  />
                )}
              </main>
            )}

            {dialogueState === 'FOLLOWUP' && (
              <section className="surface-card" data-testid="followup-card">
                <span className="eyebrow-tag">{t.followupStep}</span>
                <h2 className="section-title">{followupQuestion}</h2>
                <div className="quick-qty-row">
                  {[10, 20, 30, 50].map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="big-qty-btn"
                      onClick={() => handleUtterance(`${q} kilo`, 0.99)}
                    >
                      {q} {unitDict.kg}
                    </button>
                  ))}
                </div>
                {showNoisyTip && (
                  <QuickProductIcons
                    lang={lang}
                    onPickProduct={(p) =>
                      handleUtterance(`${p.defaultQty} ${p.unit} ${p.id} Friday tak`, 0.99)
                    }
                  />
                )}
              </section>
            )}

            {dialogueState === 'CONFIRM_ORDER' && (
              <OrderConfirmScreen
                lang={lang}
                items={items}
                deadlineLabel={deadlineLabel}
                deadline={deadline}
                onUpdateQty={(idx, newQty) => {
                  const next = items.map((it, i) => (i === idx ? { ...it, quantity: newQty } : it));
                  setItems(next);
                  const copy = DIALOGUE_COPY[lang] || DIALOGUE_COPY.hi;
                  say(copy.confirmReadback(next, deadlineLabel), lang);
                }}
                onRemoveItem={(idx) => setItems(items.filter((_, i) => i !== idx))}
                onConfirmHaan={() => handleQuickAction('haan')}
                onEditSpeech={handleMicTap}
              />
            )}

            {dialogueState === 'AGGREGATING' && (
              <section className="surface-card loading-card">
                <div className="spinner-ring" aria-hidden="true" />
                <h2 className="section-title">{t.aggregatingTitle}</h2>
                <p className="section-sub">{t.aggregatingSub}</p>
              </section>
            )}

            {(dialogueState === 'PROPOSAL' || dialogueState === 'CONFIRM_JOIN') && (
              <ProposalScreen
                lang={lang}
                aggregation={aggregation}
                selectedSuppliers={selectedSuppliers}
                onSelectSupplier={(productId, supplierId) => {
                  setSelectedSuppliers((prev) => ({ ...prev, [productId]: supplierId }));
                  const grp = aggregation?.groups?.find((g) => g.productId === productId);
                  const q = grp?.quotes?.find((x) => x.supplierId === supplierId);
                  if (q) {
                    say(
                      `${q.supplierName} chuna gaya: ${q.landedPerUnit} rupaye per ${grp.unit}, aapki bachat ${Math.round(q.userSavings)} rupaye. Join karein?`,
                      lang
                    );
                  }
                }}
                onJoinGroupHaan={() => handleQuickAction('haan')}
                onDeclineNahi={() => handleQuickAction('nahi')}
              />
            )}

            {dialogueState === 'ORDER_PLACED' && (
              <section className="surface-card loading-card">
                <h2 className="section-title">{t.orderPlacedTitle(activeOrder?.orderId || '')}</h2>
                <p className="section-sub">{t.orderPlacedSub}</p>
              </section>
            )}

            {dialogueState === 'TRACKING' && (
              <TrackingScreen
                lang={lang}
                activeOrder={activeOrder}
                stageIndex={trackingStage}
                onAdvanceStage={async () => {
                  const nextStage = Math.min(3, trackingStage + 1);
                  setTrackingStage(nextStage);
                  const copy = DIALOGUE_COPY[lang] || DIALOGUE_COPY.hi;
                  await say(copy.trackingNotifications[nextStage], lang);
                }}
                onNewOrder={() => {
                  setItems([]);
                  setAggregation(null);
                  setHasInteracted(false);
                  goIdleClean();
                }}
              />
            )}
          </>
        )}

        {/* 5. Simple Rounded Typed Input with SVG Send Icon Button */}
        <form className="rounded-typed-form" onSubmit={handleTypedSubmit}>
          <input
            type="text"
            className="rounded-typed-input"
            data-testid="typed-order-input"
            value={typedInput}
            onChange={(e) => setTypedInput(e.target.value)}
            placeholder={t.inputPlaceholder}
            aria-label={t.inputPlaceholder}
          />
          <button
            type="submit"
            className="send-icon-btn"
            data-testid="typed-send-btn"
            aria-label={t.sendLabel}
          >
            <SendIcon size={20} />
          </button>
        </form>
      </div>

      {/* 7. Slide-Over Voice Debug Drawer (State + Location Dropdown Inside) */}
      <VoiceDebugDrawer
        isOpen={debugOpen}
        onClose={() => setDebugOpen(false)}
        lang={lang}
        shopArea={shopArea}
        areas={Object.keys(NAGPUR_SHOPS)}
        onChangeArea={setShopArea}
        transcript={userCaption}
        asrConfidence={lastAsrConfidence}
        unclearStreak={unclearStreak}
        dialogueState={dialogueState}
        parsedResult={parsedResult}
        onSimulateLowConfidence={() => handleUtterance('20 kilo chawal', 0.48)}
        onSimulateUnclearNoise={() => handleUtterance('shor bazaar awaaz krrr', 0.42)}
        onSimulateSilence={() => {
          const copy = DIALOGUE_COPY[lang] || DIALOGUE_COPY.hi;
          say(copy.silenceReprompt, lang);
        }}
      />

      {/* 6. Fixed Bottom Action Bar: 4 Equal Buttons (min-height 64px, font 18px, single language, inline SVG) */}
      <nav className="bottom-action-bar" aria-label="Quick Actions">
        <div className="bottom-bar-inner">
          <button
            type="button"
            className="action-btn action-haan"
            data-testid="bar-haan-btn"
            onClick={() => handleQuickAction('haan')}
          >
            <CheckIcon size={20} />
            <span>{t.barHaan}</span>
          </button>
          <button
            type="button"
            className="action-btn action-nahi"
            data-testid="bar-nahi-btn"
            onClick={() => handleQuickAction('nahi')}
          >
            <CrossIcon size={20} />
            <span>{t.barNahi}</span>
          </button>
          <button
            type="button"
            className="action-btn action-dobara"
            data-testid="bar-repeat-btn"
            onClick={() => handleQuickAction('repeat')}
          >
            <RepeatIcon size={20} />
            <span>{t.barDobara}</span>
          </button>
          <button
            type="button"
            className="action-btn action-madad"
            data-testid="bar-help-btn"
            onClick={() => handleQuickAction('help')}
          >
            <HelpIcon size={20} />
            <span>{t.barMadad}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
