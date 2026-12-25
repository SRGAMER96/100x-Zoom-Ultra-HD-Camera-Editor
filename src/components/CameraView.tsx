import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Aperture,
  Camera,
  CameraOff,
  Flame,
  Loader2,
  Power,
  RefreshCw,
  Sliders,
  Sparkles,
  SwitchCamera,
  Video,
} from 'lucide-react';
import type {
  AspectRatio,
  CameraMode,
  CameraSettings,
  GridMode,
  MediaItem,
  TimerDelay,
} from '../types/camera';
import { useCameraEngine } from '../hooks/useCameraEngine';
import { enhancePhotoWithGemini } from '../utils/enhanceBlob';
import { playShutterSound, playTimerBeep } from '../utils/sound';
import { clampZoom, formatDuration } from '../utils/zoomEngine';
import { ManualControlsDeck } from './ManualControlsDeck';
import { ViewfinderOverlay } from './ViewfinderOverlay';
import { ZoomEngineBar } from './ZoomEngineBar';

interface CameraViewProps {
  isActive: boolean;
  settings: CameraSettings;
  latestMedia: MediaItem | null;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onSavePhoto: (
    blob: Blob,
    meta: {
      width: number;
      height: number;
      zoom: number;
      zoomMethod: MediaItem['zoomMethod'];
      mode: CameraMode;
      aspectRatio: AspectRatio;
      cameraLabel: string;
      location: MediaItem['location'];
      enhanced?: boolean;
      enhancementSummary?: string;
      enhancementParams?: MediaItem['enhancementParams'];
    }
  ) => Promise<void>;
  onSaveVideo: (
    blob: Blob,
    meta: {
      mimeType: string;
      durationSec: number;
      width: number;
      height: number;
      zoom: number;
      zoomMethod: MediaItem['zoomMethod'];
      aspectRatio: AspectRatio;
      cameraLabel: string;
    }
  ) => Promise<void>;
  onOpenGallery: () => void;
}

const MODES: { id: CameraMode; label: string }[] = [
  { id: 'photo', label: 'PHOTO' },
  { id: 'video', label: 'VIDEO' },
  { id: 'pro', label: 'PRO' },
  { id: 'night', label: 'NIGHT' },
  { id: 'portrait', label: 'PORTRAIT' },
];

export const CameraView: React.FC<CameraViewProps> = ({
  isActive,
  settings,
  latestMedia,
  onUpdateSettings,
  onSavePhoto,
  onSaveVideo,
  onOpenGallery,
}) => {
  const [mode, setMode] = useState<CameraMode>('photo');
  const [showMobileControls, setShowMobileControls] = useState<boolean>(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number; key: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shutterFlashKey, setShutterFlashKey] = useState<number>(0);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [isEnhancing, setIsEnhancing] = useState<boolean>(false);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);

  const pinchRef = useRef<{ initialDistance: number; initialZoom: number } | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const {
    videoRef,
    status,
    errorMessage,
    activeFacing,
    capabilities,
    manualValues,
    streamResolution,
    zoom,
    zoomBreakdown,
    isRecording,
    recordingSeconds,
    recordingError,
    supportedVideoMime,
    startCamera,
    stopCamera,
    switchFacing,
    setZoom,
    updateManualControl,
    triggerAutoFocus,
    capturePhoto,
    startRecording,
    stopRecording,
  } = useCameraEngine({
    isCameraTabActive: isActive,
    settings,
    mode,
  });

  useEffect(() => {
    if (mode === 'pro') {
      setShowMobileControls(true);
    }
  }, [mode]);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setCaptureNotice(msg);
    window.setTimeout(() => {
      setCaptureNotice((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const executePhotoCapture = useCallback(async () => {
    if (isCapturing || status !== 'active') return;
    setIsCapturing(true);
    if (settings.shutterSound) {
      playShutterSound();
    }
    setShutterFlashKey((k) => k + 1);

    try {
      const result = await capturePhoto(settings.aspectRatio);
      if (!result) return;

      const baseMeta = {
        width: result.width,
        height: result.height,
        zoom: zoomBreakdown.totalZoom,
        zoomMethod: zoomBreakdown.method,
        mode,
        aspectRatio: settings.aspectRatio,
        cameraLabel: result.cameraLabel,
        location: result.location,
      };

      if (settings.autoEnhanceOnCapture) {
        setIsCapturing(false);
        setIsEnhancing(true);
        try {
          const enhanced = await enhancePhotoWithGemini(result.blob, {
            zoom: zoomBreakdown.totalZoom,
            mode,
          });
          await onSavePhoto(enhanced.blob, {
            ...baseMeta,
            enhanced: true,
            enhancementSummary: enhanced.summary,
            enhancementParams: enhanced.params,
          });
          showToast(`AI Enhanced & Saved (${result.width}×${result.height})`);
        } catch (err) {
          await onSavePhoto(result.blob, {
            ...baseMeta,
            enhanced: false,
          });
          const msg = err instanceof Error ? err.message : 'Gemini AI unavailable';
          showToast(`Saved original photo (${msg})`);
        } finally {
          setIsEnhancing(false);
        }
      } else {
        await onSavePhoto(result.blob, baseMeta);
        showToast(`Saved ${result.width}×${result.height} (${zoomBreakdown.totalZoom.toFixed(1)}X)`);
      }
    } finally {
      setIsCapturing(false);
    }
  }, [
    capturePhoto,
    isCapturing,
    mode,
    onSavePhoto,
    settings.aspectRatio,
    settings.autoEnhanceOnCapture,
    settings.shutterSound,
    showToast,
    status,
    zoomBreakdown.method,
    zoomBreakdown.totalZoom,
  ]);

  const handlePrimaryShutter = useCallback(async () => {
    if (status !== 'active') return;

    if (mode === 'video') {
      if (isRecording) {
        const rec = await stopRecording();
        if (rec && rec.blob.size > 0) {
          await onSaveVideo(rec.blob, {
            mimeType: rec.mimeType,
            durationSec: rec.durationSec,
            width: rec.width,
            height: rec.height,
            zoom: zoomBreakdown.totalZoom,
            zoomMethod: zoomBreakdown.method,
            aspectRatio: settings.aspectRatio,
            cameraLabel: rec.cameraLabel,
          });
          showToast(`Video saved (${formatDuration(rec.durationSec)})`);
        }
      } else {
        await startRecording(settings.aspectRatio);
      }
      return;
    }

    // Photo / Pro / Night / Portrait shutter with optional countdown timer
    if (countdown !== null) {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setCountdown(null);
      return;
    }

    if (settings.timerDelay > 0) {
      let remaining: number = settings.timerDelay;
      setCountdown(remaining);
      if (settings.shutterSound) playTimerBeep(false);

      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdown(null);
          if (settings.shutterSound) playTimerBeep(true);
          void executePhotoCapture();
        } else {
          setCountdown(remaining);
          if (settings.shutterSound) playTimerBeep(false);
        }
      }, 1000);
      return;
    }

    await executePhotoCapture();
  }, [
    countdown,
    executePhotoCapture,
    isRecording,
    mode,
    onSaveVideo,
    settings.aspectRatio,
    settings.shutterSound,
    settings.timerDelay,
    showToast,
    startRecording,
    status,
    stopRecording,
    zoomBreakdown.method,
    zoomBreakdown.totalZoom,
  ]);

  const handleViewfinderTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (status !== 'active') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(0.92, Math.max(0.08, (e.clientX - rect.left) / rect.width));
    const y = Math.min(0.92, Math.max(0.08, (e.clientY - rect.top) / rect.height));
    setFocusPoint({ x, y, key: Date.now() });
    void triggerAutoFocus();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        initialDistance: Math.hypot(dx, dy),
        initialZoom: zoom,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchRef.current.initialDistance > 10) {
        const ratio = dist / pinchRef.current.initialDistance;
        void setZoom(clampZoom(pinchRef.current.initialZoom * ratio));
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
  };

  const shouldMirrorPreview = activeFacing === 'user' && settings.mirrorFrontCamera;
  const previewTransform = `scale(${shouldMirrorPreview ? -zoomBreakdown.digitalScale : zoomBreakdown.digitalScale}, ${zoomBreakdown.digitalScale})`;

  const handleGridChange = (gridMode: GridMode) => onUpdateSettings({ gridMode });
  const handleAspectChange = (aspectRatio: AspectRatio) => onUpdateSettings({ aspectRatio });
  const handleTimerChange = (timerDelay: TimerDelay) => onUpdateSettings({ timerDelay });

  return (
    <div className="flex h-full w-full flex-col bg-[#07090D] pb-14 lg:flex-row lg:pb-0">
      {/* Primary Viewfinder Stage */}
      <div className="relative flex flex-1 flex-col overflow-hidden bg-black">
        {/* Top DSLR HUD Strip */}
        <header className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#07090D]/85 px-3 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <Aperture className="h-4 w-4 shrink-0 text-cyan-400" />
            <span className="font-display text-xs font-semibold tracking-wide text-white whitespace-nowrap sm:text-sm">
              100X<span className="hidden sm:inline"> ZOOM</span> PRO
            </span>
            {streamResolution && status === 'active' && (
              <span className="hidden font-mono-num text-[11px] text-slate-400 sm:inline whitespace-nowrap">
                {streamResolution.width}×{streamResolution.height}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isRecording && (
              <div
                data-testid="recording-indicator"
                className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 font-mono-num text-xs font-semibold text-red-300"
              >
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <span>REC {formatDuration(recordingSeconds)}</span>
              </div>
            )}

            {capabilities.torch && status === 'active' && (
              <button
                type="button"
                onClick={() => void updateManualControl({ torch: !manualValues.torch })}
                aria-label="Toggle camera torch"
                aria-pressed={manualValues.torch}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                  manualValues.torch
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-300'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
                }`}
              >
                <Flame className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ autoEnhanceOnCapture: !settings.autoEnhanceOnCapture })
              }
              aria-label="Toggle automatic Gemini AI photo enhancement"
              aria-pressed={settings.autoEnhanceOnCapture}
              className={`flex h-9 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-2.5 ${
                settings.autoEnhanceOnCapture
                  ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI {settings.autoEnhanceOnCapture ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMobileControls((v) => !v)}
              aria-label="Toggle manual camera controls"
              aria-expanded={showMobileControls}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors lg:hidden ${
                showMobileControls
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                  : 'border-white/10 bg-white/[0.04] text-slate-300'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Controls</span>
            </button>

            {status === 'active' ? (
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Stop camera stream"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-red-500/40 hover:text-red-300 whitespace-nowrap"
              >
                <Power className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera({ userInitiated: true })}
                aria-label="Start camera stream"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/25 whitespace-nowrap"
              >
                <Power className="h-3.5 w-3.5" />
                <span>Start</span>
              </button>
            )}
          </div>
        </header>

        {/* Live Video Viewfinder Surface */}
        <div
          data-testid="camera-viewfinder"
          onClick={handleViewfinderTap}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative flex-1 overflow-hidden bg-[#05070A] select-none touch-none"
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              transform: previewTransform,
              filter:
                mode === 'night'
                  ? 'brightness(1.12) contrast(1.06)'
                  : mode === 'portrait'
                    ? 'contrast(1.03) saturate(1.04)'
                    : 'none',
            }}
            className={`h-full w-full object-cover transition-transform duration-100 ease-out ${
              status === 'active' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {status === 'active' && (
            <ViewfinderOverlay
              gridMode={settings.gridMode}
              aspectRatio={settings.aspectRatio}
              mode={mode}
              focusPoint={focusPoint}
              countdown={countdown}
              shutterFlashKey={shutterFlashKey}
              nightCapturing={isCapturing && mode === 'night'}
            />
          )}

          {/* Status / Error / Permission States */}
          {status !== 'active' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 text-center">
              <div className="max-w-sm rounded-2xl border border-white/10 bg-[#0E1219]/95 p-6 backdrop-blur-md">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                  {status === 'permission-denied' || status === 'error' ? (
                    <AlertTriangle className="h-6 w-6 text-amber-400" />
                  ) : status === 'stopped' ? (
                    <CameraOff className="h-6 w-6 text-slate-400" />
                  ) : (
                    <Camera className="h-6 w-6 text-cyan-400" />
                  )}
                </div>

                <h2 className="font-display text-lg font-semibold text-white">
                  {status === 'requesting'
                    ? 'Initializing Camera Sensor'
                    : status === 'permission-denied'
                      ? 'Camera Permission Required'
                      : status === 'unavailable'
                        ? 'Camera Hardware Unavailable'
                        : status === 'stopped'
                          ? 'Camera Sensor Paused'
                          : 'Camera Standby'}
                </h2>

                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {status === 'requesting'
                    ? 'Requesting live MediaDevices stream and reading hardware optical capabilities.'
                    : status === 'stopped'
                      ? 'Camera tracks were cleanly stopped to preserve battery and privacy.'
                      : errorMessage ||
                        'Tap Start Camera to activate the live viewfinder.'}
                </p>

                {status !== 'requesting' && (
                  <div className="mt-5 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void startCamera({ userInitiated: true });
                      }}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-[#07090D] transition-colors hover:bg-cyan-400"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>{status === 'stopped' ? 'Resume Camera' : 'Enable Camera'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Ephemeral capture/enhancing/recording feedback */}
          {(isEnhancing || captureNotice || recordingError) && (
            <div
              data-testid="capture-status-banner"
              className="pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/15 bg-[#0B0E14]/92 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md whitespace-nowrap"
            >
              {isEnhancing && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />}
              <span>
                {isEnhancing
                  ? 'Enhancing photo with Gemini AI...'
                  : recordingError || captureNotice}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Optical Dock (Mobile + Desktop Shutter/Mode Deck) */}
        <div className="relative z-20 shrink-0 space-y-2.5 border-t border-white/[0.08] bg-[#07090D]/95 px-3 py-2.5 backdrop-blur-md">
          {/* Mobile expandable Manual Controls & Zoom Deck */}
          <div className="space-y-2 lg:hidden">
            {showMobileControls && (
              <div className="max-h-[34vh] overflow-y-auto rounded-2xl">
                <ManualControlsDeck
                  capabilities={capabilities}
                  manualValues={manualValues}
                  gridMode={settings.gridMode}
                  aspectRatio={settings.aspectRatio}
                  timerDelay={settings.timerDelay}
                  onUpdateManual={(patch) => void updateManualControl(patch)}
                  onTriggerAutoFocus={() => void triggerAutoFocus()}
                  onChangeGrid={handleGridChange}
                  onChangeAspect={handleAspectChange}
                  onChangeTimer={handleTimerChange}
                />
              </div>
            )}

            <ZoomEngineBar
              zoom={zoom}
              breakdown={zoomBreakdown}
              hardwareMaxZoom={capabilities.zoom?.max ?? null}
              onZoomChange={(z) => void setZoom(z)}
            />
          </div>

          {/* Camera Modes Selector */}
          <div
            role="tablist"
            aria-label="Camera modes"
            className="no-scrollbar flex items-center justify-center gap-1 overflow-x-auto"
          >
            {MODES.map((m) => {
              const selected = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  disabled={isRecording}
                  onClick={() => setMode(m.id)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 font-display text-xs font-semibold tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                    selected
                      ? 'bg-white/10 text-amber-300 border border-amber-400/35'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Shutter / Record / Flip / Thumbnail Bar */}
          <div className="flex items-center justify-between px-2 sm:px-6">
            {/* Latest Capture Thumbnail */}
            <button
              type="button"
              onClick={onOpenGallery}
              aria-label="Open media gallery"
              className={`relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border bg-[#10141C] transition-transform active:scale-95 ${
                isEnhancing ? 'border-amber-400/70' : 'border-white/15'
              }`}
            >
              {isEnhancing ? (
                <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
              ) : latestMedia ? (
                latestMedia.type === 'video' ? (
                  <div className="flex h-full w-full items-center justify-center bg-slate-900 text-cyan-300">
                    <Video className="h-5 w-5" />
                  </div>
                ) : (
                  <img
                    src={latestMedia.dataUrl}
                    alt="Latest capture"
                    className="h-full w-full object-cover"
                  />
                )
              ) : (
                <span className="font-mono-num text-[10px] text-slate-500">EMPTY</span>
              )}
            </button>

            {/* Primary Shutter / Video Record Button */}
            <button
              type="button"
              onClick={() => void handlePrimaryShutter()}
              disabled={status !== 'active' || isCapturing}
              aria-label={
                mode === 'video'
                  ? isRecording
                    ? 'Stop video recording'
                    : 'Start video recording'
                  : 'Capture photo'
              }
              className={`group relative flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 transition-all active:scale-95 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                mode === 'video'
                  ? 'border-red-400/80 bg-red-500/10'
                  : 'border-white/85 bg-white/5'
              }`}
            >
              {mode === 'video' ? (
                <span
                  className={`transition-all ${
                    isRecording
                      ? 'h-6 w-6 rounded-md bg-red-500'
                      : 'h-12 w-12 rounded-full bg-red-500 group-hover:bg-red-400'
                  }`}
                />
              ) : (
                <span className="h-[54px] w-[54px] rounded-full bg-white transition-transform group-hover:scale-95" />
              )}
            </button>

            {/* Switch Front / Rear Camera */}
            <button
              type="button"
              onClick={() => void switchFacing()}
              disabled={isRecording}
              aria-label="Switch front and rear camera"
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-[#10141C] text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <SwitchCamera className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Studio Optical Control Deck (Right Column on lg+) */}
      <aside className="hidden lg:flex lg:w-[390px] xl:w-[420px] lg:shrink-0 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:border-l lg:border-white/10 lg:bg-[#080B10] lg:p-5">
        <div>
          <h2 className="font-display text-sm font-semibold tracking-wide text-white">
            Optical & Digital Zoom Engine
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {capabilities.zoom
              ? `Hardware zoom ${capabilities.zoom.min.toFixed(1)}X–${capabilities.zoom.max.toFixed(1)}X paired with digital extension to 100X.`
              : 'Digital sensor zoom pipeline from 1.0X to 100.0X.'}
          </p>
        </div>

        <ZoomEngineBar
          zoom={zoom}
          breakdown={zoomBreakdown}
          hardwareMaxZoom={capabilities.zoom?.max ?? null}
          onZoomChange={(z) => void setZoom(z)}
        />

        <div>
          <h2 className="font-display text-sm font-semibold tracking-wide text-white">
            DSLR Manual Controls
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live hardware constraints exposed by the active camera sensor.
          </p>
        </div>

        <ManualControlsDeck
          capabilities={capabilities}
          manualValues={manualValues}
          gridMode={settings.gridMode}
          aspectRatio={settings.aspectRatio}
          timerDelay={settings.timerDelay}
          onUpdateManual={(patch) => void updateManualControl(patch)}
          onTriggerAutoFocus={() => void triggerAutoFocus()}
          onChangeGrid={handleGridChange}
          onChangeAspect={handleAspectChange}
          onChangeTimer={handleTimerChange}
        />

        {/* Video Recording Capabilities Summary */}
        <div className="rounded-2xl border border-white/10 bg-[#0B0E14] p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-300">Video Encoder</span>
            <span className="font-mono-num text-cyan-300">
              {supportedVideoMime || 'Unsupported'}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-slate-400">
            <span>Active Facing</span>
            <span className="font-mono-num uppercase text-slate-200">
              {activeFacing === 'environment' ? 'Rear Sensor' : 'Front Sensor'}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
};
