/**
 * Web Speech API wrapper for VyaparSetu
 * Supports SpeechRecognition (hi-IN / mr-IN / en-IN), speechSynthesis with barge-in interrupt,
 * and safe timeout resolution when browser TTS voices are unavailable or muted.
 */

export const LANG_TO_LOCALE = {
  hi: 'hi-IN',
  mr: 'mr-IN',
  en: 'en-IN'
};

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors on unsupported browsers
    }
  }
}

/**
 * Speak text aloud in the target language and resolve when finished (or after a safe max duration).
 */
export function speakText(text, lang = 'hi', { onStart, onEnd } = {}) {
  if (!text) return Promise.resolve();
  stopSpeaking();

  const fallbackMs = Math.min(4200, Math.max(1400, text.length * 32));

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onStart?.();
    return new Promise((resolve) => {
      setTimeout(() => {
        onEnd?.();
        resolve();
      }, Math.min(1800, fallbackMs));
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      onEnd?.();
      resolve();
    };

    const timer = setTimeout(finish, fallbackMs);

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const targetLocale = LANG_TO_LOCALE[lang] || 'hi-IN';
      utterance.lang = targetLocale;
      utterance.rate = 0.96;

      const voices = window.speechSynthesis.getVoices?.() || [];
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
        voices.find((v) => v.lang.toLowerCase().includes('in'));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onstart = () => onStart?.();
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  });
}

/**
 * Create a single-utterance SpeechRecognition session with optional silence timeout.
 */
export function startSpeechCapture({
  lang = 'hi',
  silenceTimeoutMs = 5000,
  onInterim,
  onFinal,
  onSilence,
  onError,
  onEnd
}) {
  const SpeechRec = typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition)
    : null;

  if (!SpeechRec) {
    onError?.({ code: 'unsupported', message: 'Voice works best in Chrome' });
    return { stop: () => {} };
  }

  // Interrupt any ongoing TTS immediately when user taps mic
  stopSpeaking();

  const recognition = new SpeechRec();
  recognition.lang = LANG_TO_LOCALE[lang] || 'hi-IN';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let heardSpeech = false;
  let finalized = false;

  const silenceTimer = setTimeout(() => {
    if (!heardSpeech && !finalized) {
      finalized = true;
      try {
        recognition.stop();
      } catch {
        // Ignore stop error
      }
      onSilence?.();
    }
  }, silenceTimeoutMs);

  recognition.onresult = (event) => {
    heardSpeech = true;
    clearTimeout(silenceTimer);
    let interimText = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const transcript = res[0]?.transcript || '';
      const confidence = typeof res[0]?.confidence === 'number' && res[0].confidence > 0
        ? res[0].confidence
        : 0.9;

      if (res.isFinal) {
        finalized = true;
        onFinal?.({ transcript: transcript.trim(), confidence });
      } else {
        interimText += transcript;
      }
    }
    if (interimText) {
      onInterim?.(interimText.trim());
    }
  };

  recognition.onerror = (err) => {
    clearTimeout(silenceTimer);
    if (finalized) return;
    finalized = true;
    if (err.error === 'no-speech') {
      onSilence?.();
    } else {
      onError?.({ code: err.error || 'recognition-error', message: err.message || 'Recognition error' });
    }
  };

  recognition.onend = () => {
    clearTimeout(silenceTimer);
    onEnd?.();
  };

  try {
    recognition.start();
  } catch (e) {
    clearTimeout(silenceTimer);
    onError?.({ code: 'start-failed', message: e.message });
  }

  return {
    stop: () => {
      clearTimeout(silenceTimer);
      try {
        recognition.stop();
      } catch {
        // Ignore stop error
      }
    }
  };
}
