import {
  ArrowLeft,
  Camera,
  ImagePlus,
  RefreshCw,
  ScanLine,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScanResult } from '../types';
import { captureAndAssessFrame } from '../utils/frameQuality';

interface LiveScannerViewProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onResult: (result: ScanResult, thumbnail?: string) => void;
  onSelectPhoto: (file: File) => void;
}

const AUTO_SCAN_INTERVAL_MS = 2300;
const INITIAL_DELAY_MS = 1000;

export function LiveScannerView({
  soundEnabled,
  onToggleSound,
  onBack,
  onResult,
  onSelectPhoto,
}: LiveScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const isScanningRef = useRef(false);
  const uncertainStreakRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'requesting' | 'ready' | 'error'>('requesting');
  const [cameraError, setCameraError] = useState<string>('');
  const [autoScan, setAutoScan] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('Point camera clearly at any food');
  const [apiError, setApiError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraState('requesting');
      setCameraError('');
      setApiError(null);
      uncertainStreakRef.current = 0;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError(
          'Live camera is not supported on this browser. You can upload or take a photo instead.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available camera (e.g., laptop webcam)
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!isMountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        setCameraState('ready');
        setStatusMessage('Point camera clearly at any food');
      } catch (err: unknown) {
        if (!isMountedRef.current) return;
        const name = err instanceof DOMException ? err.name : '';
        setCameraState('error');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Please allow camera access in your browser settings and tap Retry, or upload a photo.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            'No camera was found on this device. You can tap Upload Photo below to play right away.'
          );
        } else {
          setCameraError(
            'Could not start the camera right now. Close any other app using it and try again, or upload a photo.'
          );
        }
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    isMountedRef.current = true;
    void startCamera(facingMode);
    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, [facingMode, startCamera, stopCamera]);

  const performScan = useCallback(
    async (isManual: boolean) => {
      if (isScanningRef.current || cameraState !== 'ready' || !isMountedRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const captured = captureAndAssessFrame(video, canvas);
      if (!captured) return;

      if (captured.isTooDark || captured.isTooBlurry) {
        if (isManual) {
          onResult(
            {
              classification: 'UNCERTAIN',
              foodName: '',
              reason: captured.hint || 'Hold the food steady in brighter light.',
              speechText:
                'Uncertain. Please hold the food clearly in good light and scan again.',
              confidence: 'LOW',
              isFoodDetected: false,
            },
            captured.dataUrl
          );
        } else {
          setStatusMessage(captured.hint || 'Hold steady and move closer');
        }
        return;
      }

      isScanningRef.current = true;
      setIsAnalyzing(true);
      setApiError(null);
      setStatusMessage('Checking food...');

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: captured.base64,
            mimeType: captured.mimeType,
          }),
          signal: controller.signal,
        });

        const payload = (await res.json()) as ScanResult & { error?: string };

        if (!isMountedRef.current) return;

        if (!res.ok) {
          setApiError(payload.error || 'Could not scan right now. Retrying...');
          setStatusMessage('Hold steady — retrying');
          return;
        }

        if (payload.classification === 'HEALTHY' || payload.classification === 'JUNK_LIMIT') {
          uncertainStreakRef.current = 0;
          stopCamera();
          onResult(payload, captured.dataUrl);
          return;
        }

        // UNCERTAIN result: never guess! Show immediately on manual scan, or after 2 unclear auto frames
        uncertainStreakRef.current += 1;
        if (isManual || uncertainStreakRef.current >= 2) {
          uncertainStreakRef.current = 0;
          stopCamera();
          onResult(payload, captured.dataUrl);
          return;
        }

        setStatusMessage(payload.reason || 'Hold one clear food item in the frame');
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!isMountedRef.current) return;
        setApiError('Connection issue. Check internet and try again.');
        setStatusMessage('Waiting to retry...');
      } finally {
        if (isMountedRef.current) {
          isScanningRef.current = false;
          setIsAnalyzing(false);
        }
        abortRef.current = null;
      }
    },
    [cameraState, onResult, stopCamera]
  );

  // Automatic periodic scanning loop
  useEffect(() => {
    if (cameraState !== 'ready' || !autoScan) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const schedule = (delay: number) => {
      timerRef.current = window.setTimeout(async () => {
        if (cancelled || !isMountedRef.current) return;
        if (document.visibilityState === 'visible') {
          await performScan(false);
        }
        if (!cancelled && isMountedRef.current && autoScan) {
          schedule(AUTO_SCAN_INTERVAL_MS);
        }
      }, delay);
    };

    schedule(INITIAL_DELAY_MS);

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [autoScan, cameraState, performScan]);

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      stopCamera();
      onSelectPhoto(file);
    }
    e.target.value = '';
  };

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-neutral-950 text-white">
      {/* Hidden capture canvas */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Full-viewport live video feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
      />

      {/* Measured contrast scrims top and bottom */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/85 via-black/50 to-transparent"
      />

      {/* Top Overlay Header */}
      <header className="pt-safe relative z-20 flex items-center justify-between gap-3 px-4 pb-2 sm:px-6">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          aria-label="Back to start screen"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-black/45 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </button>

        <span className="font-display text-lg font-extrabold tracking-tight text-white">
          FOOD AI
        </span>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundEnabled ? 'Mute voice' : 'Turn on voice'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
      </header>

      {/* Center Framing Viewfinder / Permission Recovery */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        {cameraState === 'requesting' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/15 backdrop-blur-md">
              <Camera className="h-8 w-8 text-white" aria-hidden="true" />
            </div>
            <p className="font-display text-2xl font-bold">Opening Camera</p>
            <p className="max-w-xs text-sm text-white/80">
              Please allow camera access when your device asks.
            </p>
          </div>
        )}

        {cameraState === 'error' && (
          <div className="w-full max-w-sm rounded-3xl bg-neutral-900/95 p-6 text-center shadow-2xl backdrop-blur-md">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
              <Camera className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-bold text-white">Camera Needed</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-300">{cameraError}</p>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-base font-bold text-white transition-colors hover:bg-emerald-500"
              >
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
                Allow / Retry Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-base font-bold text-neutral-950 transition-colors hover:bg-neutral-100"
              >
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
                Take or Pick Photo
              </button>
            </div>
          </div>
        )}

        {cameraState === 'ready' && (
          <div className="flex w-full max-w-[340px] flex-col items-center sm:max-w-[380px]">
            {/* Clean Scanner Reticle Frame */}
            <div className="relative aspect-square w-full overflow-hidden rounded-3xl">
              {/* 4 Corner Brackets */}
              <span className="absolute top-0 left-0 h-12 w-12 rounded-tl-3xl border-t-4 border-l-4 border-white" />
              <span className="absolute top-0 right-0 h-12 w-12 rounded-tr-3xl border-t-4 border-r-4 border-white" />
              <span className="absolute bottom-0 left-0 h-12 w-12 rounded-bl-3xl border-b-4 border-l-4 border-white" />
              <span className="absolute right-0 bottom-0 h-12 w-12 rounded-br-3xl border-r-4 border-b-4 border-white" />

              {/* Subtle sweep beam during active scan */}
              {(autoScan || isAnalyzing) && (
                <div
                  aria-hidden="true"
                  className="animate-scan-sweep absolute inset-x-3 top-0 h-1 rounded-full bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_24px_rgba(52,211,153,0.9)]"
                />
              )}
            </div>

            {/* Live plain-language prompt below viewfinder */}
            <p className="mt-5 text-center text-base font-semibold text-white drop-shadow-sm">
              {statusMessage}
            </p>
            {apiError && (
              <p
                role="alert"
                className="mt-2 rounded-xl bg-red-600/90 px-3.5 py-2 text-center text-xs font-semibold text-white"
              >
                {apiError}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Bottom Thumb-Zone Controls */}
      <footer className="pb-safe relative z-20 mx-auto w-full max-w-lg px-5 pt-2">
        {cameraState === 'ready' && (
          <div className="flex flex-col gap-3">
            {/* Instant Scan Trigger */}
            <button
              type="button"
              onClick={() => void performScan(true)}
              disabled={isAnalyzing}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-6 py-3.5 text-lg font-bold text-neutral-950 shadow-xl transition-transform active:scale-[0.98] disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ScanLine className="h-5 w-5" aria-hidden="true" />
              {isAnalyzing ? 'Checking...' : 'Check Now'}
            </button>

            {/* Secondary Controls Row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setAutoScan((prev) => !prev)}
                className={`inline-flex min-h-[46px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  autoScan
                    ? 'bg-emerald-600/90 text-white hover:bg-emerald-600'
                    : 'bg-white/15 text-white/90 hover:bg-white/25 backdrop-blur-md'
                }`}
              >
                {autoScan ? 'Auto: On' : 'Auto: Off'}
              </button>

              <button
                type="button"
                onClick={handleFlipCamera}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Flip
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Photo
              </button>
            </div>
          </div>
        )}

        <p className="mt-3 text-center text-xs font-medium text-white/75">
          Made by Burhan Lakdawala
        </p>
      </footer>
    </div>
  );
}
