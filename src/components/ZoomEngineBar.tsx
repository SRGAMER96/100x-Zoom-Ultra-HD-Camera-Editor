import React from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  SLIDER_MAX,
  ZOOM_PRESETS,
  type ZoomBreakdown,
  sliderToZoom,
  zoomToSlider,
} from '../utils/zoomEngine';

interface ZoomEngineBarProps {
  zoom: number;
  breakdown: ZoomBreakdown;
  hardwareMaxZoom: number | null;
  onZoomChange: (nextZoom: number) => void;
}

export const ZoomEngineBar: React.FC<ZoomEngineBarProps> = ({
  zoom,
  breakdown,
  hardwareMaxZoom,
  onZoomChange,
}) => {
  const sliderVal = zoomToSlider(zoom);

  const stepZoom = (direction: -1 | 1) => {
    const step = zoom < 5 ? 0.5 : zoom < 20 ? 1 : 5;
    onZoomChange(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + direction * step)));
  };

  const methodBadgeColor =
    breakdown.method === 'optical'
      ? 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10'
      : breakdown.method === 'hybrid'
        ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
        : 'text-blue-300 border-blue-500/40 bg-blue-500/10';

  return (
    <div
      data-testid="zoom-engine-bar"
      className="w-full rounded-2xl border border-white/10 bg-[#0B0E14]/90 px-3 py-2.5 backdrop-blur-md"
    >
      {/* Top Zoom Telemetry Row */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            data-testid="zoom-readout"
            className="font-mono-num text-sm font-semibold text-white"
          >
            {zoom.toFixed(1)}X
          </span>
          <span
            data-testid="zoom-method-badge"
            className={`rounded-md border px-2 py-0.5 font-mono-num text-[10px] font-semibold tracking-wider whitespace-nowrap ${methodBadgeColor}`}
          >
            {breakdown.label}
          </span>
        </div>

        <span className="font-mono-num text-[11px] text-slate-400 whitespace-nowrap">
          {hardwareMaxZoom && hardwareMaxZoom > 1.05
            ? `OPT ${hardwareMaxZoom.toFixed(1)}X MAX · DIG ${(100 / hardwareMaxZoom).toFixed(1)}X`
            : 'SENSOR 1X · DIGITAL TO 100X'}
        </span>
      </div>

      {/* Preset Quick Steps: 1X 2X 5X 10X 20X 30X 50X 75X 100X */}
      <div className="mb-2.5 grid grid-cols-9 gap-1">
        {ZOOM_PRESETS.map((preset) => {
          const isActive = Math.abs(zoom - preset) < 0.35;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onZoomChange(preset)}
              aria-label={`Set zoom to ${preset}X`}
              aria-pressed={isActive}
              className={`min-h-[34px] min-w-0 rounded-lg px-0.5 py-1 font-mono-num text-[11px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                isActive
                  ? 'bg-cyan-500 text-[#07090D]'
                  : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              {preset}X
            </button>
          );
        })}
      </div>

      {/* Smooth Logarithmic Slider + Fine Step Buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => stepZoom(-1)}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Zoom out"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          <Minus className="h-4 w-4" />
        </button>

        <div className="flex-1 px-1">
          <input
            type="range"
            min={0}
            max={SLIDER_MAX}
            step={1}
            value={sliderVal}
            onChange={(e) => onZoomChange(sliderToZoom(Number(e.target.value)))}
            aria-label="Smooth zoom slider from 1X to 100X"
            className="pro-slider w-full"
          />
        </div>

        <button
          type="button"
          onClick={() => stepZoom(1)}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Zoom in"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
