import type {
  AspectRatio,
  CameraCapabilitiesInfo,
  NumericCapabilityRange,
  ResolutionPreset,
  ZoomMethod,
} from '../types/camera';

export const ZOOM_PRESETS = [1, 2, 5, 10, 20, 30, 50, 75, 100] as const;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 100;
export const SLIDER_MAX = 1000;

export interface ZoomBreakdown {
  totalZoom: number;
  hardwareZoom: number;
  digitalScale: number;
  method: ZoomMethod;
  isNativeBase: boolean;
  label: string;
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 10) / 10));
}

export function sliderToZoom(sliderValue: number): number {
  const clamped = Math.min(SLIDER_MAX, Math.max(0, sliderValue));
  const raw = Math.pow(MAX_ZOOM, clamped / SLIDER_MAX);
  return clampZoom(raw);
}

export function zoomToSlider(zoom: number): number {
  const clamped = clampZoom(zoom);
  return Math.round((Math.log(clamped) / Math.log(MAX_ZOOM)) * SLIDER_MAX);
}

export function computeZoomBreakdown(
  targetZoom: number,
  hardwareZoomCap: NumericCapabilityRange | null
): ZoomBreakdown {
  const totalZoom = clampZoom(targetZoom);
  const hasHardwareZoom = Boolean(hardwareZoomCap && hardwareZoomCap.max > 1.05);

  if (totalZoom <= 1.01) {
    return {
      totalZoom: 1,
      hardwareZoom: 1,
      digitalScale: 1,
      method: hasHardwareZoom ? 'optical' : 'digital',
      isNativeBase: true,
      label: '1X NATIVE',
    };
  }

  if (hasHardwareZoom && hardwareZoomCap) {
    const hwMin = Math.max(1, hardwareZoomCap.min);
    const clampedHw = Math.min(Math.max(totalZoom, hwMin), hardwareZoomCap.max);
    const digitalScale = Math.max(1, totalZoom / clampedHw);
    const isPureOptical = digitalScale <= 1.02;

    return {
      totalZoom,
      hardwareZoom: Math.round(clampedHw * 100) / 100,
      digitalScale: Math.round(digitalScale * 100) / 100,
      method: isPureOptical ? 'optical' : 'hybrid',
      isNativeBase: false,
      label: isPureOptical ? 'OPTICAL ZOOM' : 'HYBRID (OPT + DIG)',
    };
  }

  return {
    totalZoom,
    hardwareZoom: 1,
    digitalScale: totalZoom,
    method: 'digital',
    isNativeBase: false,
    label: 'DIGITAL ZOOM',
  };
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  outWidth: number;
  outHeight: number;
}

export function getAspectRatioNumeric(aspectRatio: AspectRatio): number | null {
  switch (aspectRatio) {
    case '4:3':
      return 4 / 3;
    case '16:9':
      return 16 / 9;
    case '1:1':
      return 1;
    case 'full':
    default:
      return null;
  }
}

export function computeAspectCropRect(
  sourceWidth: number,
  sourceHeight: number,
  aspectRatio: AspectRatio,
  digitalScale: number
): CropRect {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const scale = Math.max(1, digitalScale);

  const targetRatio = getAspectRatioNumeric(aspectRatio);
  let baseW = safeW;
  let baseH = safeH;

  if (targetRatio !== null) {
    const currentRatio = safeW / safeH;
    if (currentRatio > targetRatio) {
      baseH = safeH;
      baseW = safeH * targetRatio;
    } else {
      baseW = safeW;
      baseH = safeW / targetRatio;
    }
  }

  const sw = Math.max(1, Math.round(baseW / scale));
  const sh = Math.max(1, Math.round(baseH / scale));
  const sx = Math.max(0, Math.round((safeW - sw) / 2));
  const sy = Math.max(0, Math.round((safeH - sh) / 2));

  // Output preserves natural base resolution when digitally zoomed for full-frame output
  const outWidth = Math.max(1, Math.round(baseW));
  const outHeight = Math.max(1, Math.round(baseH));

  return { sx, sy, sw, sh, outWidth, outHeight };
}

function toNumericRange(raw: unknown): NumericCapabilityRange | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { min?: unknown; max?: unknown; step?: unknown };
  if (typeof candidate.min !== 'number' || typeof candidate.max !== 'number') {
    return null;
  }
  if (!Number.isFinite(candidate.min) || !Number.isFinite(candidate.max)) {
    return null;
  }
  if (candidate.max <= candidate.min) {
    return null;
  }
  return {
    min: candidate.min,
    max: candidate.max,
    step: typeof candidate.step === 'number' && candidate.step > 0 ? candidate.step : (candidate.max - candidate.min) / 40,
  };
}

export function parseCapabilities(rawCaps: Record<string, unknown> | null | undefined): CameraCapabilitiesInfo {
  const caps = rawCaps ?? {};
  const toStringList = (val: unknown): string[] =>
    Array.isArray(val) ? val.filter((item): item is string => typeof item === 'string') : [];

  return {
    zoom: toNumericRange(caps.zoom),
    torch: caps.torch === true,
    focusModes: toStringList(caps.focusMode),
    focusDistance: toNumericRange(caps.focusDistance),
    exposureModes: toStringList(caps.exposureMode),
    exposureCompensation: toNumericRange(caps.exposureCompensation),
    whiteBalanceModes: toStringList(caps.whiteBalanceMode),
    colorTemperature: toNumericRange(caps.colorTemperature),
    iso: toNumericRange(caps.iso),
    exposureTime: toNumericRange(caps.exposureTime),
    width: toNumericRange(caps.width),
    height: toNumericRange(caps.height),
    facingMode: toStringList(caps.facingMode),
  };
}

export const RESOLUTION_DIMENSIONS: Record<ResolutionPreset, { width: number; height: number; label: string; shortLabel: string }> = {
  uhd: { width: 3840, height: 2160, label: '4K UHD (3840 × 2160)', shortLabel: '4K UHD' },
  fhd: { width: 1920, height: 1080, label: 'Full HD (1920 × 1080)', shortLabel: '1080p' },
  hd: { width: 1280, height: 720, label: 'HD (1280 × 720)', shortLabel: '720p' },
  vga: { width: 640, height: 480, label: 'SD (640 × 480)', shortLabel: '480p' },
};

export function isResolutionSupported(
  preset: ResolutionPreset,
  caps: CameraCapabilitiesInfo
): boolean {
  if (!caps.width || !caps.height) return true;
  const dims = RESOLUTION_DIMENSIONS[preset];
  return dims.width <= caps.width.max && dims.height <= caps.height.max;
}

export const VIDEO_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
];

export function getSupportedVideoMimeType(
  checker?: (mime: string) => boolean
): string | null {
  const isSupported =
    checker ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);

  if (!isSupported) return null;
  for (const mime of VIDEO_MIME_CANDIDATES) {
    if (isSupported(mime)) return mime;
  }
  return null;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
