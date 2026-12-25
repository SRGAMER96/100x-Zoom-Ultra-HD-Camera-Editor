import type { EnhancementParams } from '../types/camera';

export const DEFAULT_ENHANCEMENT_PARAMS: EnhancementParams = {
  sharpening: 0,
  noiseReduction: 0,
  brightness: 0,
  contrast: 0,
  colorEnhancement: 0,
};

export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export function clampByte(val: number): number {
  if (val <= 0) return 0;
  if (val >= 255) return 255;
  return Math.round(val);
}

export function hasEnhancementChanges(params: EnhancementParams): boolean {
  return (
    params.sharpening !== 0 ||
    params.noiseReduction !== 0 ||
    params.brightness !== 0 ||
    params.contrast !== 0 ||
    params.colorEnhancement !== 0
  );
}

/**
 * Real pixel-level DSP enhancement pipeline:
 * 1. Edge-preserving 3x3 bilateral-style noise reduction
 * 2. 3x3 Unsharp-mask sharpening kernel
 * 3. Brightness, contrast, and luminance-preserving color saturation boost
 */
export function applyImageEnhancements(
  source: PixelBuffer,
  params: EnhancementParams
): Uint8ClampedArray {
  const { width, height, data } = source;
  const totalPixels = width * height;
  const out = new Uint8ClampedArray(data);

  if (totalPixels === 0 || !hasEnhancementChanges(params)) {
    return out;
  }

  // Working float buffer for multi-stage spatial filtering
  let buf = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    buf[i] = data[i];
  }

  // Stage 1: Edge-preserving noise reduction (bilateral-weighted 3x3 spatial smoothing)
  if (params.noiseReduction > 0) {
    const strength = Math.min(1, Math.max(0, params.noiseReduction / 100));
    const sigmaColor = 18 + strength * 48;
    const invTwoSigmaSq = 1 / (2 * sigmaColor * sigmaColor);
    const nextBuf = new Float32Array(buf);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const cR = buf[idx];
        const cG = buf[idx + 1];
        const cB = buf[idx + 2];
        const cLum = 0.299 * cR + 0.587 * cG + 0.114 * cB;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumW = 0;

        for (let ky = -1; ky <= 1; ky++) {
          const rowOffset = (y + ky) * width;
          for (let kx = -1; kx <= 1; kx++) {
            const nIdx = (rowOffset + (x + kx)) * 4;
            const nR = buf[nIdx];
            const nG = buf[nIdx + 1];
            const nB = buf[nIdx + 2];
            const nLum = 0.299 * nR + 0.587 * nG + 0.114 * nB;
            const lumDiff = nLum - cLum;
            const spatialW = kx === 0 && ky === 0 ? 1.5 : kx === 0 || ky === 0 ? 1.0 : 0.7;
            const rangeW = Math.exp(-(lumDiff * lumDiff) * invTwoSigmaSq);
            const w = spatialW * rangeW;

            sumR += nR * w;
            sumG += nG * w;
            sumB += nB * w;
            sumW += w;
          }
        }

        const denoisedR = sumR / sumW;
        const denoisedG = sumG / sumW;
        const denoisedB = sumB / sumW;

        nextBuf[idx] = cR + (denoisedR - cR) * strength;
        nextBuf[idx + 1] = cG + (denoisedG - cG) * strength;
        nextBuf[idx + 2] = cB + (denoisedB - cB) * strength;
      }
    }
    buf = nextBuf;
  }

  // Stage 2: Unsharp mask / Laplacian edge sharpening
  if (params.sharpening > 0) {
    const amount = (params.sharpening / 100) * 1.4;
    const nextBuf = new Float32Array(buf);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const top = ((y - 1) * width + x) * 4;
        const bottom = ((y + 1) * width + x) * 4;
        const left = (y * width + (x - 1)) * 4;
        const right = (y * width + (x + 1)) * 4;

        for (let c = 0; c < 3; c++) {
          const center = buf[idx + c];
          const blur =
            (buf[top + c] + buf[bottom + c] + buf[left + c] + buf[right + c]) * 0.25;
          const detail = center - blur;
          nextBuf[idx + c] = center + detail * amount;
        }
      }
    }
    buf = nextBuf;
  }

  // Stage 3: Brightness, Contrast, and Color Enhancement
  const brightOffset = (params.brightness / 50) * 65; // +/- 65 levels
  const contrastScaled = (params.contrast / 50) * 128;
  const contrastFactor =
    (259 * (contrastScaled + 255)) / (255 * (259 - contrastScaled));
  const satBoost = 1 + (params.colorEnhancement / 50) * 0.85;

  for (let i = 0; i < data.length; i += 4) {
    let r = buf[i] + brightOffset;
    let g = buf[i + 1] + brightOffset;
    let b = buf[i + 2] + brightOffset;

    if (params.contrast !== 0) {
      r = contrastFactor * (r - 128) + 128;
      g = contrastFactor * (g - 128) + 128;
      b = contrastFactor * (b - 128) + 128;
    }

    if (params.colorEnhancement !== 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum + (r - lum) * satBoost;
      g = lum + (g - lum) * satBoost;
      b = lum + (b - lum) * satBoost;
    }

    out[i] = clampByte(r);
    out[i + 1] = clampByte(g);
    out[i + 2] = clampByte(b);
    out[i + 3] = data[i + 3];
  }

  return out;
}
