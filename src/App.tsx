/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { LiveScannerView } from './components/LiveScannerView';
import { ResultScreen } from './components/ResultScreen';
import { StartScreen } from './components/StartScreen';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { AppScreen, ScanResult, SessionStats } from './types';
import { resizeImageFile } from './utils/frameQuality';
import { stopSpeaking, unlockAudio } from './utils/sound';

const STATS_KEY = 'food_ai_session_stats_v1';
const SOUND_KEY = 'food_ai_sound_enabled_v1';

function loadStats(): SessionStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { healthy: 0, junk: 0, uncertain: 0 };
    const parsed = JSON.parse(raw) as Partial<SessionStats>;
    return {
      healthy: Number.isFinite(parsed.healthy) ? Number(parsed.healthy) : 0,
      junk: Number.isFinite(parsed.junk) ? Number(parsed.junk) : 0,
      uncertain: Number.isFinite(parsed.uncertain) ? Number(parsed.uncertain) : 0,
    };
  } catch {
    return { healthy: 0, junk: 0, uncertain: 0 };
  }
}

function loadSoundPreference(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [screen, setScreen] = useState<AppScreen>('HOME');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadSoundPreference);
  const [stats, setStats] = useState<SessionStats>(loadStats);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const [lastThumbnail, setLastThumbnail] = useState<string | undefined>(undefined);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Sync Android Chrome status bar theme-color with active full-screen state
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;

    let color = '#059669';
    if (screen === 'HOME') {
      color = '#FAF9F6';
    } else if (screen === 'SCANNING') {
      color = '#0A0A0A';
    } else if (screen === 'RESULT' && lastResult) {
      if (lastResult.classification === 'HEALTHY') color = '#059669';
      else if (lastResult.classification === 'JUNK_LIMIT') color = '#DC2626';
      else color = '#FACC15';
    }
    meta.setAttribute('content', color);
  }, [screen, lastResult]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      if (!next) {
        stopSpeaking();
      } else {
        unlockAudio();
      }
      return next;
    });
  }, []);

  const recordResult = useCallback((result: ScanResult, thumbnail?: string) => {
    setLastResult(result);
    setLastThumbnail(thumbnail);
    setScreen('RESULT');
    setPhotoError(null);
    setStats((prev) => {
      const next: SessionStats = {
        healthy: prev.healthy + (result.classification === 'HEALTHY' ? 1 : 0),
        junk: prev.junk + (result.classification === 'JUNK_LIMIT' ? 1 : 0),
        uncertain: prev.uncertain + (result.classification === 'UNCERTAIN' ? 1 : 0),
      };
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleResetStats = useCallback(() => {
    const empty = { healthy: 0, junk: 0, uncertain: 0 };
    setStats(empty);
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(empty));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleStartScanner = useCallback(() => {
    unlockAudio();
    setPhotoError(null);
    setScreen('SCANNING');
  }, []);

  const handleSelectPhoto = useCallback(
    async (file: File) => {
      unlockAudio();
      setIsUploadingPhoto(true);
      setPhotoError(null);

      try {
        const resized = await resizeImageFile(file);
        const res = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: resized.base64,
            mimeType: resized.mimeType,
          }),
        });

        const payload = (await res.json()) as ScanResult & { error?: string };
        if (!res.ok) {
          setPhotoError(payload.error || 'Could not analyze that photo. Please try again.');
          setScreen('HOME');
          return;
        }

        recordResult(payload, resized.dataUrl);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to read that photo.';
        setPhotoError(msg);
        setScreen('HOME');
      } finally {
        setIsUploadingPhoto(false);
      }
    },
    [recordResult]
  );

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-neutral-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="h-4 w-4 text-amber-400" aria-hidden="true" />
          Offline — connect to internet to scan food
        </div>
      )}

      {screen === 'HOME' && (
        <StartScreen
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onStartScanner={handleStartScanner}
          onSelectPhoto={(file) => void handleSelectPhoto(file)}
          isUploadingPhoto={isUploadingPhoto}
          photoError={photoError}
          stats={stats}
          onResetStats={handleResetStats}
        />
      )}

      {screen === 'SCANNING' && (
        <LiveScannerView
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onBack={() => {
            stopSpeaking();
            setScreen('HOME');
          }}
          onResult={recordResult}
          onSelectPhoto={(file) => void handleSelectPhoto(file)}
        />
      )}

      {screen === 'RESULT' && lastResult && (
        <ResultScreen
          result={lastResult}
          thumbnail={lastThumbnail}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onScanAgain={handleStartScanner}
          onGoHome={() => {
            stopSpeaking();
            setScreen('HOME');
          }}
        />
      )}
    </>
  );
}
