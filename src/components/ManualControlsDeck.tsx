import React from 'react';
import { Crosshair, Flame, Grid3X3, Info, Ratio, Timer } from 'lucide-react';
import type {
  AspectRatio,
  CameraCapabilitiesInfo,
  GridMode,
  ManualCameraValues,
  TimerDelay,
} from '../types/camera';

interface ManualControlsDeckProps {
  capabilities: CameraCapabilitiesInfo;
  manualValues: ManualCameraValues;
  gridMode: GridMode;
  aspectRatio: AspectRatio;
  timerDelay: TimerDelay;
  onUpdateManual: (patch: Partial<ManualCameraValues>) => void;
  onTriggerAutoFocus: () => void;
  onChangeGrid: (grid: GridMode) => void;
  onChangeAspect: (ratio: AspectRatio) => void;
  onChangeTimer: (delay: TimerDelay) => void;
}

const GRID_OPTIONS: { value: GridMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'thirds', label: '3×3' },
  { value: 'golden', label: 'Golden' },
  { value: 'crosshair', label: 'Cross' },
];

const ASPECT_OPTIONS: AspectRatio[] = ['4:3', '16:9', '1:1', 'full'];
const TIMER_OPTIONS: TimerDelay[] = [0, 3, 5, 10];

export const ManualControlsDeck: React.FC<ManualControlsDeckProps> = ({
  capabilities,
  manualValues,
  gridMode,
  aspectRatio,
  timerDelay,
  onUpdateManual,
  onTriggerAutoFocus,
  onChangeGrid,
  onChangeAspect,
  onChangeTimer,
}) => {
  const unsupportedHardware: string[] = [];
  if (!capabilities.focusDistance) unsupportedHardware.push('Manual Focus Distance');
  if (!capabilities.exposureCompensation) unsupportedHardware.push('EV Compensation');
  if (!capabilities.colorTemperature && capabilities.whiteBalanceModes.length === 0)
    unsupportedHardware.push('White Balance');
  if (!capabilities.iso) unsupportedHardware.push('Sensor ISO');
  if (!capabilities.exposureTime) unsupportedHardware.push('Shutter Speed');
  if (!capabilities.torch) unsupportedHardware.push('LED Torch');

  return (
    <div
      data-testid="manual-controls-deck"
      className="space-y-3 rounded-2xl border border-white/10 bg-[#0B0E14]/95 p-3.5 text-xs backdrop-blur-md"
    >
      {/* Always-Supported Optical & Framing Controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Grid3X3 className="h-3.5 w-3.5 text-cyan-400" />
            <span>Grid Lines</span>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1">
            {GRID_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeGrid(opt.value)}
                className={`min-h-[34px] rounded-lg px-1.5 font-medium transition-colors whitespace-nowrap ${
                  gridMode === opt.value
                    ? 'bg-cyan-500 text-[#07090D]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Ratio className="h-3.5 w-3.5 text-cyan-400" />
            <span>Aspect Ratio</span>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1">
            {ASPECT_OPTIONS.map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => onChangeAspect(ratio)}
                className={`min-h-[34px] rounded-lg px-1.5 font-mono-num font-medium uppercase transition-colors whitespace-nowrap ${
                  aspectRatio === ratio
                    ? 'bg-cyan-500 text-[#07090D]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Timer className="h-3.5 w-3.5 text-cyan-400" />
            <span>Shutter Timer</span>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1">
            {TIMER_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeTimer(sec)}
                className={`min-h-[34px] rounded-lg px-1.5 font-mono-num font-medium transition-colors whitespace-nowrap ${
                  timerDelay === sec
                    ? 'bg-cyan-500 text-[#07090D]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Hardware-Supported Manual Controls (Rendered ONLY when camera track exposes them) */}
      <div className="space-y-2.5 border-t border-white/[0.08] pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {capabilities.focusModes.length > 0 && (
            <button
              type="button"
              onClick={onTriggerAutoFocus}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 font-medium text-cyan-200 transition-colors hover:bg-cyan-500/20"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Autofocus ({manualValues.focusMode === 'manual' ? 'MF' : 'AF'})</span>
            </button>
          )}

          {capabilities.torch && (
            <button
              type="button"
              onClick={() => onUpdateManual({ torch: !manualValues.torch })}
              aria-pressed={manualValues.torch}
              className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 font-medium transition-colors ${
                manualValues.torch
                  ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Torch {manualValues.torch ? 'On' : 'Off'}</span>
            </button>
          )}
        </div>

        {capabilities.focusDistance && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Focus Distance</span>
              <span className="font-mono-num text-cyan-300">
                {(manualValues.focusDistance ?? capabilities.focusDistance.min).toFixed(2)} m
              </span>
            </div>
            <input
              type="range"
              min={capabilities.focusDistance.min}
              max={capabilities.focusDistance.max}
              step={capabilities.focusDistance.step}
              value={manualValues.focusDistance ?? capabilities.focusDistance.min}
              onChange={(e) =>
                onUpdateManual({
                  focusMode: 'manual',
                  focusDistance: Number(e.target.value),
                })
              }
              aria-label="Manual focus distance"
              className="pro-slider w-full"
            />
          </div>
        )}

        {capabilities.exposureCompensation && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Exposure Compensation (EV)</span>
              <span className="font-mono-num text-cyan-300">
                {(manualValues.exposureCompensation ?? 0) >= 0 ? '+' : ''}
                {(manualValues.exposureCompensation ?? 0).toFixed(1)} EV
              </span>
            </div>
            <input
              type="range"
              min={capabilities.exposureCompensation.min}
              max={capabilities.exposureCompensation.max}
              step={capabilities.exposureCompensation.step}
              value={manualValues.exposureCompensation ?? 0}
              onChange={(e) =>
                onUpdateManual({ exposureCompensation: Number(e.target.value) })
              }
              aria-label="Exposure compensation"
              className="pro-slider w-full"
            />
          </div>
        )}

        {(capabilities.whiteBalanceModes.length > 0 || capabilities.colorTemperature) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">White Balance</span>
              <div className="flex items-center gap-1.5">
                {capabilities.whiteBalanceModes.includes('continuous') && (
                  <button
                    type="button"
                    onClick={() => onUpdateManual({ whiteBalanceMode: 'continuous' })}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      manualValues.whiteBalanceMode === 'continuous'
                        ? 'bg-cyan-500 text-[#07090D]'
                        : 'bg-white/[0.06] text-slate-300'
                    }`}
                  >
                    AWB
                  </button>
                )}
                {capabilities.colorTemperature && (
                  <span className="font-mono-num text-amber-300">
                    {Math.round(
                      manualValues.colorTemperature ?? capabilities.colorTemperature.min
                    )}
                    K
                  </span>
                )}
              </div>
            </div>
            {capabilities.colorTemperature && (
              <input
                type="range"
                min={capabilities.colorTemperature.min}
                max={capabilities.colorTemperature.max}
                step={capabilities.colorTemperature.step}
                value={
                  manualValues.colorTemperature ?? capabilities.colorTemperature.min
                }
                onChange={(e) =>
                  onUpdateManual({
                    whiteBalanceMode: 'manual',
                    colorTemperature: Number(e.target.value),
                  })
                }
                aria-label="White balance color temperature"
                className="pro-slider w-full"
              />
            )}
          </div>
        )}

        {capabilities.iso && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Sensor ISO</span>
              <span className="font-mono-num text-amber-300">
                ISO {Math.round(manualValues.iso ?? capabilities.iso.min)}
              </span>
            </div>
            <input
              type="range"
              min={capabilities.iso.min}
              max={capabilities.iso.max}
              step={capabilities.iso.step}
              value={manualValues.iso ?? capabilities.iso.min}
              onChange={(e) => onUpdateManual({ iso: Number(e.target.value) })}
              aria-label="Sensor ISO sensitivity"
              className="pro-slider w-full"
            />
          </div>
        )}

        {capabilities.exposureTime && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Shutter Speed</span>
              <span className="font-mono-num text-amber-300">
                {Math.round(manualValues.exposureTime ?? capabilities.exposureTime.min)} ×100µs
              </span>
            </div>
            <input
              type="range"
              min={capabilities.exposureTime.min}
              max={capabilities.exposureTime.max}
              step={capabilities.exposureTime.step}
              value={manualValues.exposureTime ?? capabilities.exposureTime.min}
              onChange={(e) => onUpdateManual({ exposureTime: Number(e.target.value) })}
              aria-label="Manual shutter speed"
              className="pro-slider w-full"
            />
          </div>
        )}

        {/* Transparent Hardware Capability Disclosure */}
        {unsupportedHardware.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              Driver hardware readout: <span className="text-slate-300">{unsupportedHardware.join(', ')}</span> not exposed by the active camera sensor/browser.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
