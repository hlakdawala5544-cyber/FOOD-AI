let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * Must be invoked directly from a user tap/click handler so Android Chrome
 * permits subsequent Web Audio chimes and Web Speech utterances after async API calls.
 */
export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Warm up speech synthesis engine silently inside the user gesture
      window.speechSynthesis.cancel();
      const warmup = new SpeechSynthesisUtterance('');
      warmup.volume = 0;
      window.speechSynthesis.speak(warmup);
    }
  } catch {
    // Ignore autoplay unlock errors on restricted devices
  }
}

export function stopSpeaking(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore speech cancel failures
  }
}

export function speakResult(text: string, enabled: boolean): void {
  if (!enabled || !text.trim()) return;
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.98;
    utterance.pitch = 1.05;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang === 'en-US' && /google|natural|samantha|aria/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith('en-US')) ||
      voices.find((v) => v.lang.startsWith('en'));

    if (preferred) {
      utterance.voice = preferred;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech errors if browser blocks TTS
  }
}

export function playWinnerChime(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    // Bright celebratory C-major fanfare: C5 -> E5 -> G5 -> C6
    const notes = [
      { freq: 523.25, start: 0, dur: 0.14, gain: 0.16 },
      { freq: 659.25, start: 0.11, dur: 0.14, gain: 0.16 },
      { freq: 783.99, start: 0.22, dur: 0.16, gain: 0.18 },
      { freq: 1046.5, start: 0.34, dur: 0.42, gain: 0.22 },
      { freq: 783.99, start: 0.34, dur: 0.38, gain: 0.1 },
    ];

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);
      env.gain.setValueAtTime(0.0001, now + start);
      env.gain.exponentialRampToValueAtTime(gain, now + start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.04);
    });
  } catch {
    // Ignore audio context failures
  }
}

export function playJunkBuzzer(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    // Playful descending two-tone game alert
    const tones = [
      { freq: 311.13, start: 0, dur: 0.18 },
      { freq: 233.08, start: 0.18, dur: 0.3 },
    ];

    tones.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + start + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now + start);

      env.gain.setValueAtTime(0.0001, now + start);
      env.gain.exponentialRampToValueAtTime(0.12, now + start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(filter);
      filter.connect(env);
      env.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.03);
    });
  } catch {
    // Ignore audio context failures
  }
}

export function playUncertainChime(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const notes = [
      { freq: 440, start: 0, dur: 0.14 },
      { freq: 493.88, start: 0.16, dur: 0.2 },
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      env.gain.setValueAtTime(0.0001, now + start);
      env.gain.exponentialRampToValueAtTime(0.14, now + start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.03);
    });
  } catch {
    // Ignore audio context failures
  }
}
