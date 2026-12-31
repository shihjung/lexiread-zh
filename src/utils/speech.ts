let cachedVoice: SpeechSynthesisVoice | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let pendingTimer: number | null = null;
let watchdogTimer: number | null = null;
let speakSeq = 0;

function selectTaiwaneseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const twVoices = voices.filter((v) => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    return (
      lang === 'zh-tw' ||
      lang.startsWith('zh-hant-tw') ||
      v.name.includes('Taiwan') ||
      v.name.includes('臺灣') ||
      v.name.includes('台灣')
    );
  });

  if (twVoices.length > 0) {
    // Prefer reliable local zh-TW voices first (avoids remote TTS socket stalls in Chrome),
    // then high-quality Taiwan voices.
    const localPreferred = twVoices.find(
      (v) => v.localService && /meijia|yating|hsiaochen|yun|taiwan|國語/i.test(v.name)
    );
    const anyLocal = twVoices.find((v) => v.localService);
    const namedPreferred = twVoices.find((v) => /google|meijia|yating|hsiaochen|yun/i.test(v.name));
    cachedVoice = localPreferred || anyLocal || namedPreferred || twVoices[0];
    return cachedVoice;
  }

  const zhVoice =
    voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('zh')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
  if (zhVoice) {
    cachedVoice = zhVoice;
    return zhVoice;
  }

  return null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    cachedVoice = null;
    selectTaiwaneseVoice();
  });
}

function clearTimers() {
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  if (watchdogTimer !== null) {
    window.clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  speakSeq += 1;
  clearTimers();
  activeUtterance = null;
  if (isSpeechSupported()) {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending || synth.paused) {
        synth.cancel();
      }
    } catch {
      // ignore browser speech errors
    }
  }
}

export function speakTaiwaneseMandarin(
  text: string,
  rate = 0.92,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (!isSpeechSupported() || !text.trim()) {
    callbacks?.onError?.();
    return false;
  }

  const synth = window.speechSynthesis;
  const currentSeq = ++speakSeq;
  clearTimers();

  // Only call cancel() if speechSynthesis is actually busy; unconditional cancel()
  // when idle can wedge Chromium's speech queue on the 2nd+ click.
  const wasBusy = synth.speaking || synth.pending || synth.paused;
  if (wasBusy) {
    try {
      if (synth.paused) synth.resume();
      synth.cancel();
    } catch {
      // ignore
    }
  }
  activeUtterance = null;

  const speakAttempt = (useExplicitVoice: boolean) => {
    if (currentSeq !== speakSeq) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-TW';
    utterance.rate = Math.min(1.4, Math.max(0.5, rate));

    if (useExplicitVoice) {
      const voice = cachedVoice || selectTaiwaneseVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = 'zh-TW';
      }
    }

    // Hold strong reference so GC cannot prematurely drop utterance before onend
    activeUtterance = utterance;

    let finished = false;
    const finish = (isError: boolean) => {
      if (finished) return;
      finished = true;
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (activeUtterance === utterance) {
        activeUtterance = null;
      }
      if (isError) callbacks?.onError?.();
      else callbacks?.onEnd?.();
    };

    utterance.onstart = () => {
      if (currentSeq === speakSeq) {
        callbacks?.onStart?.();
      }
    };

    utterance.onend = () => finish(false);

    utterance.onerror = (event) => {
      const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error;
      // If interrupted/canceled by a newer click, just close quietly
      if (errCode === 'canceled' || errCode === 'interrupted') {
        finish(false);
        return;
      }
      // Retry once with bare lang='zh-TW' if the selected voice failed (e.g. remote Google voice glitch)
      if (useExplicitVoice && currentSeq === speakSeq) {
        finished = true;
        if (activeUtterance === utterance) activeUtterance = null;
        pendingTimer = window.setTimeout(() => {
          pendingTimer = null;
          speakAttempt(false);
        }, 60);
        return;
      }
      finish(true);
    };

    // Safety watchdog so UI never gets permanently stuck in "Speaking…" if browser drops onend
    const maxDurationMs = Math.max(6000, Math.min(90000, text.length * 650));
    watchdogTimer = window.setTimeout(() => {
      if (currentSeq === speakSeq && !finished) {
        finish(false);
      }
    }, maxDurationMs);

    try {
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utterance);
    } catch {
      finish(true);
    }
  };

  if (wasBusy) {
    // Wait briefly after cancel() so Chrome doesn't cancel the new utterance synchronously
    pendingTimer = window.setTimeout(() => {
      pendingTimer = null;
      speakAttempt(true);
    }, 85);
  } else {
    speakAttempt(true);
  }

  return true;
}

export function getActiveTaiwanVoiceName(): string {
  const v = selectTaiwaneseVoice();
  return v ? `${v.name} (${v.lang})` : 'System default zh-TW voice';
}
