import { Camera, ImagePlus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useRef, useState } from 'react';
import type { SessionStats } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface StartScreenProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onStartScanner: () => void;
  onSelectPhoto: (file: File) => void;
  isUploadingPhoto: boolean;
  photoError: string | null;
  stats: SessionStats;
  onResetStats: () => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/food_ai_hero_1798385965396.jpg';

export function StartScreen({
  soundEnabled,
  onToggleSound,
  onStartScanner,
  onSelectPhoto,
  isUploadingPhoto,
  photoError,
  stats,
  onResetStats,
}: StartScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const totalScans = stats.healthy + stats.junk + stats.uncertain;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectPhoto(file);
    }
    e.target.value = '';
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF9F6] text-[#111315]">
      {/* Clean Top Bar */}
      <header className="pt-safe mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 pb-3 sm:px-8">
        <span className="font-display text-xl font-extrabold tracking-tight text-neutral-950 whitespace-nowrap shrink-0">
          FOOD AI
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute voice and sounds' : 'Turn on voice and sounds'}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-2 text-sm font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span className="hidden sm:inline">Voice On</span>
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                <span className="hidden sm:inline">Voice Off</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Event Hero */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-6 sm:px-8 lg:py-10">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Primary Action & Title Column */}
          <div className="flex flex-col justify-center lg:col-span-6">
            <h1 className="font-display text-[clamp(3.25rem,8vw,5.75rem)] leading-[0.95] font-extrabold tracking-[-0.03em] text-neutral-950 text-balance">
              FOOD AI
            </h1>

            <p className="mt-4 max-w-[38ch] text-lg leading-relaxed text-neutral-700 sm:text-xl">
              Point your camera at any food for an instant live verdict — spoken aloud for the whole crowd.
            </p>

            {/* Primary CTA Stack */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onStartScanner}
                disabled={isUploadingPhoto}
                className="inline-flex min-h-[60px] items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-8 py-4 text-lg font-bold text-white shadow-lg shadow-emerald-600/20 transition-all duration-150 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 whitespace-nowrap shrink-0"
              >
                <Camera className="h-6 w-6" aria-hidden="true" />
                Start Scanner
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingPhoto}
                className="inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl border border-neutral-300 bg-white px-6 py-4 text-base font-semibold text-neutral-900 transition-colors hover:bg-neutral-100 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
                {isUploadingPhoto ? 'Checking Photo...' : 'Upload Photo'}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            {photoError && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                {photoError}
              </p>
            )}

            {/* Clean Color Key — unboxed typography */}
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-neutral-200/80 pt-5 text-sm font-semibold text-neutral-700">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm bg-emerald-600" aria-hidden="true" />
                Green: Healthy
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm bg-red-600" aria-hidden="true" />
                Red: Junk / Limit
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm bg-amber-400" aria-hidden="true" />
                Yellow: Uncertain
              </span>
            </div>

            {/* Real Session Tally (shown only once player scans begin) */}
            {totalScans > 0 && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200/80 pt-4 text-sm text-neutral-600">
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="font-semibold text-emerald-700">{stats.healthy} Healthy</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-red-700">{stats.junk} Junk / Limit</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700">{stats.uncertain} Uncertain</span>
                </div>
                <button
                  type="button"
                  onClick={onResetStats}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-neutral-600 underline-offset-4 hover:text-neutral-950 hover:underline whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Count
                </button>
              </div>
            )}
          </div>

          {/* Focal Hero Photography Column */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-neutral-200 shadow-sm lg:h-full lg:min-h-[420px]">
              {!imageFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Fresh avocado, strawberries, broccoli, blueberries, golden kiwi, and a glazed donut arranged on a light stone surface"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-8 text-center">
                  <Camera className="h-14 w-14 text-emerald-600" aria-hidden="true" />
                  <p className="mt-4 font-display text-2xl font-bold text-neutral-900">
                    Live Camera Food Game
                  </p>
                  <p className="mt-2 max-w-xs text-sm text-neutral-600">
                    Tap Start Scanner and point your phone at any real food item.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Event Footer */}
      <footer className="pb-safe mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-t border-neutral-200/70 px-5 pt-4 text-sm text-neutral-600 sm:px-8">
        <p className="font-medium">No typing required — just point &amp; play</p>
        <p className="font-semibold text-neutral-900 whitespace-nowrap shrink-0">
          Made by Burhan Lakdawala
        </p>
      </footer>
    </div>
  );
}
