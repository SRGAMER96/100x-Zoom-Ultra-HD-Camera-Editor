import React, { useEffect, useState } from 'react';
import {
  Camera,
  Flame,
  Grid3X3,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type {
  CameraDeviceOption,
  CameraSettings,
  GridMode,
  ResolutionPreset,
} from '../types/camera';
import { RESOLUTION_DIMENSIONS } from '../utils/zoomEngine';

interface SettingsViewProps {
  settings: CameraSettings;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onResetSettings: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onResetSettings,
}) => {
  const [devices, setDevices] = useState<CameraDeviceOption[]>([]);
  const [resetDone, setResetDone] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    async function loadCams() {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
        return;
      }
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        if (!active) return;
        setDevices(
          list
            .filter((d) => d.kind === 'videoinput')
            .map((d, idx) => ({
              deviceId: d.deviceId,
              label: d.label || `Camera ${idx + 1}`,
              facingHint: 'unknown',
            }))
        );
      } catch {
        // Enumeration blocked before permission
      }
    }
    void loadCams();
    return () => {
      active = false;
    };
  }, []);

  const handleReset = () => {
    onResetSettings();
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2400);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#07090D] pb-20 lg:pb-10">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07090D]/90 px-4 py-3.5 backdrop-blur-md lg:px-8">
        <h1 className="font-display text-xl font-semibold text-white">Camera Settings</h1>
        <p className="text-xs text-slate-400">
          Hardware sensor selection, capture resolution, viewfinder tools, and privacy controls
        </p>
      </header>

      <main className="mx-auto w-full max-w-3xl space-y-6 p-4 lg:p-8">
        {/* Hardware & Optics */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0E14] p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
            <Camera className="h-4 w-4 text-cyan-400" />
            <span>Sensor & Resolution</span>
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="setting-camera-device" className="block text-xs font-medium text-slate-300">
              Camera Selection
            </label>
            <select
              id="setting-camera-device"
              value={settings.selectedDeviceId}
              onChange={(e) => onUpdateSettings({ selectedDeviceId: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#10141C] px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="">Automatic (Facing Mode Priority)</option>
              {devices.map((cam) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {cam.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="setting-resolution" className="block text-xs font-medium text-slate-300">
              Target Capture Resolution
            </label>
            <select
              id="setting-resolution"
              value={settings.resolution}
              onChange={(e) =>
                onUpdateSettings({ resolution: e.target.value as ResolutionPreset })
              }
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#10141C] px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              {(Object.keys(RESOLUTION_DIMENSIONS) as ResolutionPreset[]).map((key) => (
                <option key={key} value={key}>
                  {RESOLUTION_DIMENSIONS[key].label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              Browsers negotiate the highest sensor stream matching your selected target; unsupported dimensions fall back automatically.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <Flame className="h-4 w-4 text-amber-400" />
                <span>Default LED Torch</span>
              </div>
              <p className="text-xs text-slate-400">
                Enable rear LED torch automatically when supported by hardware
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.defaultTorch}
              onChange={(e) => onUpdateSettings({ defaultTorch: e.target.checked })}
              aria-label="Enable default LED torch"
              className="h-5 w-5 accent-cyan-500"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3">
            <div>
              <div className="text-sm font-medium text-white">Mirror Front Selfie Camera</div>
              <p className="text-xs text-slate-400">
                Horizontally flip front-facing camera preview and captured photos
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.mirrorFrontCamera}
              onChange={(e) => onUpdateSettings({ mirrorFrontCamera: e.target.checked })}
              aria-label="Mirror front selfie camera"
              className="h-5 w-5 accent-cyan-500"
            />
          </div>
        </section>

        {/* Viewfinder & Audio */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0E14] p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
            <Grid3X3 className="h-4 w-4 text-cyan-400" />
            <span>Viewfinder & Feedback</span>
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="setting-grid" className="block text-xs font-medium text-slate-300">
              Composition Grid Overlay
            </label>
            <select
              id="setting-grid"
              value={settings.gridMode}
              onChange={(e) => onUpdateSettings({ gridMode: e.target.value as GridMode })}
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#10141C] px-3 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="off">Off</option>
              <option value="thirds">Rule of Thirds (3×3)</option>
              <option value="golden">Golden Ratio</option>
              <option value="crosshair">Center Optical Crosshair</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <Volume2 className="h-4 w-4 text-cyan-400" />
                <span>Shutter & Timer Sound</span>
              </div>
              <p className="text-xs text-slate-400">
                Synthesized mechanical shutter click and timer countdown tones
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.shutterSound}
              onChange={(e) => onUpdateSettings({ shutterSound: e.target.checked })}
              aria-label="Toggle shutter sound"
              className="h-5 w-5 accent-cyan-500"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <MapPin className="h-4 w-4 text-cyan-400" />
                <span>Save Location Metadata</span>
              </div>
              <p className="text-xs text-slate-400">
                Attach GPS coordinates to captured photo metadata when browser location is permitted
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.saveLocation}
              onChange={(e) => onUpdateSettings({ saveLocation: e.target.checked })}
              aria-label="Save location information in metadata"
              className="h-5 w-5 accent-cyan-500"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <span>Auto Gemini AI Photo Enhance</span>
              </div>
              <p className="text-xs text-slate-400">
                Automatically analyze and enhance each captured photo via Gemini API before saving to Gallery
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoEnhanceOnCapture}
              onChange={(e) => onUpdateSettings({ autoEnhanceOnCapture: e.target.checked })}
              aria-label="Automatically enhance captured photos with Gemini AI"
              className="h-5 w-5 accent-cyan-500"
            />
          </div>
        </section>

        {/* Privacy & Reset */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B0E14] p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span>Privacy & Storage</span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-400">
            All camera streams, captured photos, and recorded videos stay locally inside your browser storage (IndexedDB). Camera tracks stop immediately whenever you switch away from the Camera tab or tap Stop. When Auto Gemini AI Photo Enhance is enabled or when you tap Auto-Tune in the Editor, a downscaled frame is sent to the server Gemini endpoint to calibrate enhancement parameters.
          </p>

          <div className="flex items-center justify-between border-t border-white/[0.06] pt-4">
            <button
              type="button"
              onClick={handleReset}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-4 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset All Settings</span>
            </button>
            {resetDone && (
              <span className="text-xs font-medium text-cyan-300">
                Settings restored to defaults
              </span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
