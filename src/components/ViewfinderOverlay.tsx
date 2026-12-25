import React from 'react';
import type { AspectRatio, CameraMode, GridMode } from '../types/camera';

interface ViewfinderOverlayProps {
  gridMode: GridMode;
  aspectRatio: AspectRatio;
  mode: CameraMode;
  focusPoint: { x: number; y: number; key: number } | null;
  countdown: number | null;
  shutterFlashKey: number;
  nightCapturing: boolean;
}

export const ViewfinderOverlay: React.FC<ViewfinderOverlayProps> = ({
  gridMode,
  aspectRatio,
  mode,
  focusPoint,
  countdown,
  shutterFlashKey,
  nightCapturing,
}) => {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Aspect ratio framing letterbox mask for visual composition accuracy */}
      {aspectRatio === '1:1' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="aspect-square h-full max-w-full border border-white/25 shadow-[0_0_0_9999px_rgba(7,9,13,0.68)]" />
        </div>
      )}
      {aspectRatio === '16:9' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="aspect-video w-full max-h-full border border-white/25 shadow-[0_0_0_9999px_rgba(7,9,13,0.68)]" />
        </div>
      )}
      {aspectRatio === '4:3' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="aspect-[4/3] w-full max-h-full border border-white/20 shadow-[0_0_0_9999px_rgba(7,9,13,0.52)]" />
        </div>
      )}

      {/* Grid Lines */}
      {gridMode === 'thirds' && (
        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
          <line x1="33.33%" y1="0" x2="33.33%" y2="100%" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="66.66%" y1="0" x2="66.66%" y2="100%" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="0" y1="33.33%" x2="100%" y2="33.33%" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="0" y1="66.66%" x2="100%" y2="66.66%" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        </svg>
      )}

      {gridMode === 'golden' && (
        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
          <line x1="38.2%" y1="0" x2="38.2%" y2="100%" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
          <line x1="61.8%" y1="0" x2="61.8%" y2="100%" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
          <line x1="0" y1="38.2%" x2="100%" y2="38.2%" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
          <line x1="0" y1="61.8%" x2="100%" y2="61.8%" stroke="rgba(212,175,55,0.28)" strokeWidth="1" />
        </svg>
      )}

      {gridMode === 'crosshair' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative h-12 w-12">
            <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cyan-400/45" />
            <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-cyan-400/45" />
            <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-400/70" />
          </div>
        </div>
      )}

      {/* Portrait Framing Guide */}
      {mode === 'portrait' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-56 w-40 rounded-[999px] border border-dashed border-amber-300/40" />
        </div>
      )}

      {/* Night Mode Multi-Frame Guide */}
      {mode === 'night' && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 rounded-lg bg-black/65 px-3 py-1 text-xs font-medium text-amber-200 backdrop-blur-sm border border-amber-400/25">
          {nightCapturing
            ? 'Capturing 3-frame low-light stack — hold steady'
            : 'Night Multi-Frame Stacking Ready'}
        </div>
      )}

      {/* Tap-to-Focus Reticle */}
      {focusPoint && (
        <div
          key={focusPoint.key}
          style={{ left: `${focusPoint.x * 100}%`, top: `${focusPoint.y * 100}%` }}
          className="animate-focus-reticle absolute h-16 w-16 rounded-lg border border-cyan-400 shadow-[0_0_0_1px_rgba(7,9,13,0.7)]"
        >
          <span className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono-num text-[10px] font-medium tracking-wider text-cyan-300">
            AF LOCK
          </span>
        </div>
      )}

      {/* Timer Countdown */}
      {countdown !== null && countdown > 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
          <span className="font-mono-num text-7xl font-bold text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]">
            {countdown}
          </span>
        </div>
      )}

      {/* Shutter Flash */}
      {shutterFlashKey > 0 && (
        <div
          key={shutterFlashKey}
          className="animate-shutter-flash absolute inset-0 bg-white"
        />
      )}
    </div>
  );
};
