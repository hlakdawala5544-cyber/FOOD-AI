import {
  AlertTriangle,
  Camera,
  HelpCircle,
  Home,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect } from 'react';
import type { ScanResult } from '../types';
import {
  playJunkBuzzer,
  playUncertainChime,
  playWinnerChime,
  speakResult,
  stopSpeaking,
} from '../utils/sound';
import { ConfettiCanvas } from './ConfettiCanvas';

interface ResultScreenProps {
  result: ScanResult;
  thumbnail?: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onScanAgain: () => void;
  onGoHome: () => void;
}

export function ResultScreen({
  result,
  thumbnail,
  soundEnabled,
  onToggleSound,
  onScanAgain,
  onGoHome,
}: ResultScreenProps) {
  const isHealthy = result.classification === 'HEALTHY';
  const isJunk = result.classification === 'JUNK_LIMIT';

  // Play sound chime and speak aloud immediately on verdict reveal
  useEffect(() => {
    if (isHealthy) {
      playWinnerChime(soundEnabled);
    } else if (isJunk) {
      playJunkBuzzer(soundEnabled);
    } else {
      playUncertainChime(soundEnabled);
    }

    const speakTimer = window.setTimeout(() => {
      speakResult(result.speechText, soundEnabled);
    }, 220);

    return () => {
      window.clearTimeout(speakTimer);
      stopSpeaking();
    };
    // Trigger once per new verdict screen mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const bgClass = isHealthy
    ? 'bg-emerald-600 text-white'
    : isJunk
      ? 'bg-red-600 text-white'
      : 'bg-amber-400 text-neutral-950';

  const bigLabel = isHealthy
    ? 'HEALTHY'
    : isJunk
      ? 'JUNK / LIMIT'
      : 'UNCERTAIN';

  const topButtonClass = isHealthy || isJunk
    ? 'bg-white/15 text-white hover:bg-white/25'
    : 'bg-neutral-950/10 text-neutral-950 hover:bg-neutral-950/20';

  const primaryCtaClass = isHealthy
    ? 'bg-white text-emerald-900 hover:bg-emerald-50 shadow-xl shadow-emerald-950/20'
    : isJunk
      ? 'bg-white text-red-900 hover:bg-red-50 shadow-xl shadow-red-950/20'
      : 'bg-neutral-950 text-amber-300 hover:bg-neutral-800 shadow-xl shadow-amber-900/20';

  const secondaryCtaClass = isHealthy || isJunk
    ? 'bg-black/20 text-white hover:bg-black/30'
    : 'bg-neutral-950/10 text-neutral-950 hover:bg-neutral-950/20';

  const mutedTextClass = isHealthy
    ? 'text-emerald-50'
    : isJunk
      ? 'text-red-50'
      : 'text-neutral-900';

  return (
    <div className={`relative flex min-h-dvh w-full flex-col overflow-hidden ${bgClass}`}>
      {/* Celebration confetti canvas only on HEALTHY win */}
      {isHealthy && <ConfettiCanvas />}

      {/* Subtle radial stage highlight */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isHealthy
            ? 'bg-[radial-gradient(circle_at_50%_38%,rgba(110,231,183,0.45),transparent_65%)]'
            : isJunk
              ? 'bg-[radial-gradient(circle_at_50%_38%,rgba(252,165,165,0.28),transparent_65%)]'
              : 'bg-[radial-gradient(circle_at_50%_38%,rgba(254,249,195,0.55),transparent_65%)]'
        }`}
      />

      {/* Top Controls */}
      <header className="pt-safe relative z-20 mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-5 pb-2 sm:px-8">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            onGoHome();
          }}
          aria-label="Go to home screen"
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold backdrop-blur-xs transition-colors whitespace-nowrap shrink-0 ${topButtonClass}`}
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          Home
        </button>

        <span className="font-display text-lg font-extrabold tracking-tight">FOOD AI</span>

        <button
          type="button"
          onClick={() => {
            const next = !soundEnabled;
            if (!next) stopSpeaking();
            onToggleSound();
          }}
          aria-label={soundEnabled ? 'Mute voice' : 'Turn on voice'}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full backdrop-blur-xs transition-colors ${topButtonClass}`}
        >
          {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
      </header>

      {/* Huge Event Stage Verdict */}
      <main className="relative z-20 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-6 text-center sm:px-8">
        {/* Icon Badge with Winner Animation */}
        <div className="relative flex items-center justify-center">
          {isHealthy && (
            <>
              <span
                aria-hidden="true"
                className="animate-winner-ring absolute h-28 w-28 rounded-full border-4 border-yellow-200/80"
              />
              <div className="animate-winner-pop flex h-24 w-24 items-center justify-center rounded-full bg-yellow-300 text-emerald-950 shadow-2xl sm:h-28 sm:w-28">
                <Trophy className="animate-winner-float h-12 w-12 sm:h-14 sm:w-14" aria-hidden="true" />
              </div>
            </>
          )}

          {isJunk && (
            <div className="animate-shake-gentle flex h-24 w-24 items-center justify-center rounded-full bg-white text-red-700 shadow-2xl sm:h-28 sm:w-28">
              <AlertTriangle className="h-12 w-12 sm:h-14 sm:w-14" aria-hidden="true" />
            </div>
          )}

          {!isHealthy && !isJunk && (
            <div className="animate-verdict-reveal flex h-24 w-24 items-center justify-center rounded-full bg-neutral-950 text-amber-300 shadow-2xl sm:h-28 sm:w-28">
              <HelpCircle className="h-12 w-12 sm:h-14 sm:w-14" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Fun Winner Kicker on Healthy */}
        {isHealthy && (
          <p className="animate-verdict-reveal mt-5 font-display text-2xl font-extrabold tracking-wide text-yellow-200 sm:text-3xl">
            WINNER!
          </p>
        )}

        {/* Huge Colorful Verdict Headline */}
        <h1 className="animate-verdict-reveal mt-2 font-display text-[clamp(3.25rem,13vw,6.75rem)] leading-[0.95] font-extrabold tracking-[-0.03em] text-balance">
          {bigLabel}
        </h1>

        {/* Detected Food Name */}
        {result.foodName && (
          <p className="animate-verdict-reveal mt-4 font-display text-[clamp(1.75rem,5vw,2.75rem)] font-bold tracking-tight">
            {result.foodName}
          </p>
        )}

        {/* Plain English Explanation */}
        <p
          className={`animate-verdict-reveal mt-2 max-w-md text-lg font-medium leading-snug sm:text-xl ${mutedTextClass}`}
        >
          {result.reason}
        </p>

        {/* Crisp Scanned Snapshot Thumbnail */}
        {thumbnail && (
          <div className="animate-verdict-reveal mt-6 overflow-hidden rounded-2xl border-4 border-white/80 shadow-xl">
            <img
              src={thumbnail}
              alt={result.foodName || 'Scanned camera frame'}
              className="h-28 w-28 object-cover sm:h-32 sm:w-32"
            />
          </div>
        )}
      </main>

      {/* Bottom Action Zone */}
      <footer className="pb-safe relative z-20 mx-auto w-full max-w-lg px-5 pt-2">
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              onScanAgain();
            }}
            className={`inline-flex min-h-[60px] flex-1 items-center justify-center gap-2.5 rounded-2xl px-6 py-4 text-lg font-extrabold transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 ${primaryCtaClass}`}
          >
            <Camera className="h-6 w-6" aria-hidden="true" />
            Scan Again
          </button>

          <button
            type="button"
            onClick={() => speakResult(result.speechText, true)}
            className={`inline-flex min-h-[60px] items-center justify-center gap-2 rounded-2xl px-5 py-4 text-base font-bold transition-colors whitespace-nowrap shrink-0 ${secondaryCtaClass}`}
          >
            <Volume2 className="h-5 w-5" aria-hidden="true" />
            Speak Again
          </button>
        </div>

        <p className={`mt-4 text-center text-xs font-semibold ${mutedTextClass}`}>
          Made by Burhan Lakdawala
        </p>
      </footer>
    </div>
  );
}
