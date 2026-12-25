import type { CameraMode, EnhancementParams } from '../types/camera';
import { parseAiEnhanceResponse } from './capturePipeline';
import { applyImageEnhancements, hasEnhancementChanges } from './imageProcessor';

export interface AutoEnhanceBlobResult {
  blob: Blob;
  params: EnhancementParams;
  summary: string;
}

async function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode captured image frame.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function enhancePhotoWithGemini(
  sourceBlob: Blob,
  context: { zoom: number; mode: CameraMode }
): Promise<AutoEnhanceBlobResult> {
  const img = await loadImageFromBlob(sourceBlob);
  const fullW = img.naturalWidth;
  const fullH = img.naturalHeight;

  // Prepare compact JPEG frame for fast Gemini Vision analysis
  const maxDim = 384;
  const scale = Math.min(1, maxDim / Math.max(fullW || 1, fullH || 1));
  const previewW = Math.max(1, Math.round(fullW * scale));
  const previewH = Math.max(1, Math.round(fullH * scale));

  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = previewW;
  previewCanvas.height = previewH;
  const pCtx = previewCanvas.getContext('2d');
  if (!pCtx) {
    throw new Error('Unable to initialize canvas context for AI preview.');
  }
  pCtx.drawImage(img, 0, 0, previewW, previewH);
  const imageBase64 = previewCanvas.toDataURL('image/jpeg', 0.84);

  const response = await fetch('/api/ai-enhance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64,
      mimeType: 'image/jpeg',
      zoom: context.zoom,
      mode: context.mode,
    }),
  });

  const payload = (await response.json()) as unknown;
  if (!response.ok) {
    const errMsg =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `Gemini AI enhancement failed (${response.status}).`;
    throw new Error(errMsg);
  }

  const { params, summary } = parseAiEnhanceResponse(payload);

  if (!hasEnhancementChanges(params)) {
    return { blob: sourceBlob, params, summary };
  }

  // Apply Gemini-calibrated DSP pipeline to the full-resolution captured image
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = fullW;
  fullCanvas.height = fullH;
  const fCtx = fullCanvas.getContext('2d');
  if (!fCtx) {
    throw new Error('Unable to allocate full-resolution enhancement canvas.');
  }
  fCtx.drawImage(img, 0, 0, fullW, fullH);
  const rawPixels = fCtx.getImageData(0, 0, fullW, fullH);
  const enhancedPixels = applyImageEnhancements(
    { data: rawPixels.data, width: fullW, height: fullH },
    params
  );
  fCtx.putImageData(
    new ImageData(new Uint8ClampedArray(enhancedPixels), fullW, fullH),
    0,
    0
  );

  const enhancedBlob = await new Promise<Blob | null>((resolve) =>
    fullCanvas.toBlob(resolve, 'image/jpeg', 0.94)
  );
  if (!enhancedBlob) {
    throw new Error('Failed to encode enhanced JPEG.');
  }

  return { blob: enhancedBlob, params, summary };
}
