import type { EnhancementParams } from '../types/camera';
import { DEFAULT_ENHANCEMENT_PARAMS } from './imageProcessor';

export interface AiEnhanceApiResponse {
  params: EnhancementParams;
  summary: string;
}

export function clampEnhancementParams(
  raw: Partial<EnhancementParams> | null | undefined
): EnhancementParams {
  const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.min(max, Math.max(min, Math.round(val)));
  };

  return {
    sharpening: clamp(raw?.sharpening, 0, 100, DEFAULT_ENHANCEMENT_PARAMS.sharpening),
    noiseReduction: clamp(raw?.noiseReduction, 0, 100, DEFAULT_ENHANCEMENT_PARAMS.noiseReduction),
    brightness: clamp(raw?.brightness, -50, 50, DEFAULT_ENHANCEMENT_PARAMS.brightness),
    contrast: clamp(raw?.contrast, -50, 50, DEFAULT_ENHANCEMENT_PARAMS.contrast),
    colorEnhancement: clamp(
      raw?.colorEnhancement,
      -50,
      50,
      DEFAULT_ENHANCEMENT_PARAMS.colorEnhancement
    ),
  };
}

export function parseAiEnhanceResponse(payload: unknown): AiEnhanceApiResponse {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid AI enhancement payload.');
  }
  const obj = payload as {
    params?: Partial<EnhancementParams>;
    summary?: unknown;
    error?: unknown;
  };
  if (typeof obj.error === 'string' && obj.error.trim()) {
    throw new Error(obj.error);
  }
  if (!obj.params || typeof obj.params !== 'object') {
    throw new Error('Gemini AI response did not include enhancement parameters.');
  }

  return {
    params: clampEnhancementParams(obj.params),
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim()
        : 'AI calibrated sharpness, noise reduction, and tonal balance.',
  };
}
