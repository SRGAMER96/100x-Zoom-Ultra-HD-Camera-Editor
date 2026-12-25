export type AppTab = 'camera' | 'gallery' | 'editor' | 'settings';

export type CameraMode = 'photo' | 'video' | 'pro' | 'night' | 'portrait';

export type GridMode = 'off' | 'thirds' | 'golden' | 'crosshair';

export type AspectRatio = '4:3' | '16:9' | '1:1' | 'full';

export type TimerDelay = 0 | 3 | 5 | 10;

export type ZoomMethod = 'optical' | 'hybrid' | 'digital';

export type ResolutionPreset = 'uhd' | 'fhd' | 'hd' | 'vga';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'stopped'
  | 'permission-denied'
  | 'unavailable'
  | 'error';

export interface NumericCapabilityRange {
  min: number;
  max: number;
  step: number;
}

export interface CameraCapabilitiesInfo {
  zoom: NumericCapabilityRange | null;
  torch: boolean;
  focusModes: string[];
  focusDistance: NumericCapabilityRange | null;
  exposureModes: string[];
  exposureCompensation: NumericCapabilityRange | null;
  whiteBalanceModes: string[];
  colorTemperature: NumericCapabilityRange | null;
  iso: NumericCapabilityRange | null;
  exposureTime: NumericCapabilityRange | null;
  width: NumericCapabilityRange | null;
  height: NumericCapabilityRange | null;
  facingMode: string[];
}

export interface ManualCameraValues {
  focusMode: 'continuous' | 'manual';
  focusDistance: number | null;
  exposureCompensation: number | null;
  whiteBalanceMode: 'continuous' | 'manual';
  colorTemperature: number | null;
  iso: number | null;
  exposureTime: number | null;
  torch: boolean;
}

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
  facingHint: 'environment' | 'user' | 'unknown';
}

export interface GeoCoordinatesSnapshot {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface MediaItem {
  id: string;
  type: 'photo' | 'video';
  dataUrl: string;
  mimeType: string;
  createdAt: number;
  width: number;
  height: number;
  zoom: number;
  zoomMethod: ZoomMethod;
  mode: CameraMode;
  aspectRatio: AspectRatio;
  durationSec?: number;
  cameraLabel?: string;
  location?: GeoCoordinatesSnapshot | null;
  enhanced?: boolean;
  enhancementSummary?: string;
  enhancementParams?: EnhancementParams;
}

export interface EnhancementParams {
  sharpening: number; // 0 to 100
  noiseReduction: number; // 0 to 100
  brightness: number; // -50 to 50
  contrast: number; // -50 to 50
  colorEnhancement: number; // -50 to 50
}

export interface CameraSettings {
  selectedDeviceId: string;
  preferredFacing: 'environment' | 'user';
  resolution: ResolutionPreset;
  defaultTorch: boolean;
  shutterSound: boolean;
  gridMode: GridMode;
  aspectRatio: AspectRatio;
  timerDelay: TimerDelay;
  saveLocation: boolean;
  mirrorFrontCamera: boolean;
  autoEnhanceOnCapture: boolean;
}
