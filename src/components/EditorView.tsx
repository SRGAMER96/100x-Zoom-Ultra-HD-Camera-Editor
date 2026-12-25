import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { EnhancementParams, MediaItem } from '../types/camera';
import {
  DEFAULT_ENHANCEMENT_PARAMS,
  applyImageEnhancements,
  hasEnhancementChanges,
} from '../utils/imageProcessor';

interface EditorViewProps {
  photos: MediaItem[];
  selectedPhotoId: string | null;
  onSelectPhotoId: (id: string) => void;
  onImportImage: (file: File) => Promise<MediaItem | null>;
  onSaveEnhancedCopy: (
    blob: Blob,
    meta: { width: number; height: number; source: MediaItem; summary: string }
  ) => Promise<void>;
}

const MAX_PREVIEW_DIM = 1100;

export const EditorView: React.FC<EditorViewProps> = ({
  photos,
  selectedPhotoId,
  onSelectPhotoId,
  onImportImage,
  onSaveEnhancedCopy,
}) => {
  const [params, setParams] = useState<EnhancementParams>({ ...DEFAULT_ENHANCEMENT_PARAMS });
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiStatus, setAiStatus] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [imageReady, setImageReady] = useState<boolean>(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);

  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const sourcePixelsRef = useRef<{ data: Uint8ClampedArray; width: number; height: number } | null>(
    null
  );
  const compareContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === selectedPhotoId) ?? photos[0] ?? null,
    [photos, selectedPhotoId]
  );

  // Load selected photo into source pixel buffer and Before canvas
  useEffect(() => {
    if (!activePhoto) {
      setImageReady(false);
      sourceImageRef.current = null;
      sourcePixelsRef.current = null;
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      sourceImageRef.current = img;

      const scale = Math.min(
        1,
        MAX_PREVIEW_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
      );
      const pw = Math.max(1, Math.round(img.naturalWidth * scale));
      const ph = Math.max(1, Math.round(img.naturalHeight * scale));

      const beforeCanvas = beforeCanvasRef.current;
      const afterCanvas = afterCanvasRef.current;
      if (!beforeCanvas || !afterCanvas) return;

      beforeCanvas.width = pw;
      beforeCanvas.height = ph;
      afterCanvas.width = pw;
      afterCanvas.height = ph;

      const bCtx = beforeCanvas.getContext('2d');
      if (!bCtx) return;
      bCtx.drawImage(img, 0, 0, pw, ph);
      const imgData = bCtx.getImageData(0, 0, pw, ph);
      sourcePixelsRef.current = {
        data: new Uint8ClampedArray(imgData.data),
        width: pw,
        height: ph,
      };
      setImageReady(true);
    };
    img.src = activePhoto.dataUrl;

    return () => {
      cancelled = true;
    };
  }, [activePhoto]);

  // Apply real pixel-level DSP enhancement whenever sliders change
  useEffect(() => {
    if (!imageReady || !sourcePixelsRef.current) return;
    const raf = requestAnimationFrame(() => {
      const afterCanvas = afterCanvasRef.current;
      const src = sourcePixelsRef.current;
      if (!afterCanvas || !src) return;
      const aCtx = afterCanvas.getContext('2d');
      if (!aCtx) return;

      const processed = applyImageEnhancements(src, params);
      const outData = new ImageData(new Uint8ClampedArray(processed), src.width, src.height);
      aCtx.putImageData(outData, 0, 0);
    });
    return () => cancelAnimationFrame(raf);
  }, [imageReady, params]);

  const updateSlider = (key: keyof EnhancementParams, value: number) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handleAiAutoTune = async () => {
    const beforeCanvas = beforeCanvasRef.current;
    if (!beforeCanvas || !activePhoto || aiLoading) return;

    setAiLoading(true);
    setAiStatus(null);

    try {
      // Send downscaled JPEG to backend Gemini Vision analysis route
      const tempCanvas = document.createElement('canvas');
      const maxAiDim = 640;
      const ratio = Math.min(1, maxAiDim / Math.max(beforeCanvas.width, beforeCanvas.height));
      tempCanvas.width = Math.max(1, Math.round(beforeCanvas.width * ratio));
      tempCanvas.height = Math.max(1, Math.round(beforeCanvas.height * ratio));
      const tCtx = tempCanvas.getContext('2d');
      if (!tCtx) throw new Error('Unable to prepare image frame.');
      tCtx.drawImage(beforeCanvas, 0, 0, tempCanvas.width, tempCanvas.height);

      const imageBase64 = tempCanvas.toDataURL('image/jpeg', 0.85);
      const res = await fetch('/api/ai-enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg' }),
      });

      const payload = (await res.json()) as {
        params?: EnhancementParams;
        summary?: string;
        error?: string;
      };

      if (!res.ok || !payload.params) {
        throw new Error(payload.error || 'AI enhancement request failed.');
      }

      setParams(payload.params);
      setAiStatus({
        type: 'info',
        text: payload.summary || 'AI auto-tune applied to DSP pipeline.',
      });
    } catch (err) {
      setAiStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'AI engine unavailable. Use manual DSP sliders below.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const renderFullResolutionBlob = useCallback(async (): Promise<{
    blob: Blob;
    width: number;
    height: number;
  } | null> => {
    const img = sourceImageRef.current;
    if (!img) return null;

    const fullW = img.naturalWidth;
    const fullH = img.naturalHeight;
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = fullW;
    fullCanvas.height = fullH;
    const ctx = fullCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, fullW, fullH);
    if (hasEnhancementChanges(params)) {
      const imgData = ctx.getImageData(0, 0, fullW, fullH);
      const processed = applyImageEnhancements(
        { data: imgData.data, width: fullW, height: fullH },
        params
      );
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(processed), fullW, fullH),
        0,
        0
      );
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      fullCanvas.toBlob(resolve, 'image/jpeg', 0.95)
    );
    if (!blob) return null;
    return { blob, width: fullW, height: fullH };
  }, [params]);

  const handleSaveCopy = async () => {
    if (!activePhoto || saving) return;
    setSaving(true);
    try {
      const rendered = await renderFullResolutionBlob();
      if (rendered) {
        const summary =
          aiStatus?.type === 'info'
            ? aiStatus.text
            : `DSP Enhanced (Sharp ${params.sharpening} · NR ${params.noiseReduction} · Bright ${params.brightness} · Contrast ${params.contrast} · Color ${params.colorEnhancement})`;
        await onSaveEnhancedCopy(rendered.blob, {
          width: rendered.width,
          height: rendered.height,
          source: activePhoto,
          summary,
        });
        setAiStatus({ type: 'info', text: 'Enhanced copy saved to Gallery.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    const rendered = await renderFullResolutionBlob();
    if (!rendered) return;
    const url = URL.createObjectURL(rendered.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `100x_pro_enhanced_${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const updateSplitFromPointer = (clientX: number) => {
    const el = compareContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    setSplitPercent(Math.round(pct));
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const created = await onImportImage(file);
      if (created) {
        onSelectPhotoId(created.id);
        setParams({ ...DEFAULT_ENHANCEMENT_PARAMS });
        setAiStatus(null);
      }
    }
    e.target.value = '';
  };

  const sliders: {
    key: keyof EnhancementParams;
    label: string;
    min: number;
    max: number;
  }[] = [
    { key: 'sharpening', label: 'Image Sharpening', min: 0, max: 100 },
    { key: 'noiseReduction', label: 'Noise Reduction', min: 0, max: 100 },
    { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
    { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
    { key: 'colorEnhancement', label: 'Color Enhancement', min: -50, max: 50 },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#07090D] pb-20 lg:overflow-hidden lg:pb-0">
      {/* Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#07090D]/90 px-4 py-3 backdrop-blur-md lg:px-6">
        <div>
          <h1 className="font-display text-lg font-semibold text-white">
            Photo Enhancement Studio
          </h1>
          <p className="text-xs text-slate-400">
            Real-time pixel DSP convolution & optional Gemini Vision auto-tuning
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileImport(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#10141C] px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            <span>Load Photo</span>
          </button>

          {activePhoto && (
            <>
              <button
                type="button"
                onClick={() => void handleSaveCopy()}
                disabled={saving || !imageReady}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={!imageReady}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-[#07090D] hover:bg-cyan-400 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export</span>
              </button>
            </>
          )}
        </div>
      </header>

      {!activePhoto ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-sm rounded-2xl border border-white/10 bg-[#0B0E14] p-7 text-center">
            <Sparkles className="mx-auto mb-3 h-9 w-9 text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              Select or Load a Photo
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Capture a photo with the camera or import an image from your device to apply real-time sharpening, denoising, and color grading.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-5 min-h-[44px] rounded-xl bg-cyan-500 px-5 text-sm font-semibold text-[#07090D] hover:bg-cyan-400"
            >
              Choose Image File
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col lg:flex-row lg:overflow-hidden">
          {/* Before / After Split Comparison Canvas Stage */}
          <div className="flex flex-1 flex-col items-center justify-center bg-[#05070A] p-4 lg:overflow-hidden">
            <div
              ref={compareContainerRef}
              data-testid="before-after-stage"
              onPointerDown={(e) => {
                setIsDraggingSplit(true);
                updateSplitFromPointer(e.clientX);
              }}
              onPointerMove={(e) => {
                if (isDraggingSplit) updateSplitFromPointer(e.clientX);
              }}
              onPointerUp={() => setIsDraggingSplit(false)}
              onPointerCancel={() => setIsDraggingSplit(false)}
              className="relative max-h-[52vh] max-w-full cursor-ew-resize overflow-hidden rounded-xl border border-white/15 bg-black select-none touch-none lg:max-h-[75vh]"
            >
              {/* After (Enhanced) Layer */}
              <canvas
                ref={afterCanvasRef}
                className="block max-h-[52vh] max-w-full object-contain lg:max-h-[75vh]"
              />

              {/* Before (Original) Clipped Layer */}
              <div
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                className="pointer-events-none absolute inset-0"
              >
                <canvas
                  ref={beforeCanvasRef}
                  className="block h-full w-full object-contain"
                />
              </div>

              {/* Split Handle */}
              <div
                style={{ left: `${splitPercent}%` }}
                className="pointer-events-none absolute bottom-0 top-0 w-0.5 -translate-x-1/2 bg-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.8)]"
              >
                <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-cyan-300 bg-[#07090D] font-mono-num text-[10px] font-bold text-cyan-300">
                  ⇄
                </div>
              </div>

              <span className="pointer-events-none absolute left-3 top-3 rounded-md bg-black/75 px-2 py-0.5 font-mono-num text-[10px] font-semibold tracking-wider text-slate-300">
                BEFORE
              </span>
              <span className="pointer-events-none absolute right-3 top-3 rounded-md bg-black/75 px-2 py-0.5 font-mono-num text-[10px] font-semibold tracking-wider text-cyan-300">
                AFTER
              </span>
            </div>

            {/* Split Comparison Slider for keyboard & accessibility */}
            <div className="mt-3 flex w-full max-w-md items-center gap-3 text-xs text-slate-400">
              <span className="whitespace-nowrap">Before / After</span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                aria-label="Before and after comparison split position"
                className="pro-slider flex-1"
              />
              <span className="font-mono-num w-10 text-right text-slate-300">
                {splitPercent}%
              </span>
            </div>
          </div>

          {/* Right DSP & AI Controls Sidebar */}
          <aside className="w-full shrink-0 space-y-4 border-t border-white/10 bg-[#0B0E14] p-4 lg:w-96 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:p-5">
            {/* Gallery Photo Picker Strip */}
            {photos.length > 1 && (
              <div>
                <div className="mb-2 text-xs font-medium text-slate-400">Source Photos</div>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {photos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectPhotoId(p.id);
                        setParams({ ...DEFAULT_ENHANCEMENT_PARAMS });
                        setAiStatus(null);
                      }}
                      className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                        p.id === activePhoto.id ? 'border-cyan-400' : 'border-white/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={p.dataUrl} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Real Gemini AI Auto-Tune */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    AI Scene Auto-Tune
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Analyzes lighting & detail via Gemini Vision to calibrate DSP sliders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleAiAutoTune()}
                  disabled={aiLoading || !imageReady}
                  className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/25 disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{aiLoading ? 'Analyzing...' : 'Auto-Tune'}</span>
                </button>
              </div>

              {aiStatus && (
                <div
                  className={`mt-2.5 flex items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] ${
                    aiStatus.type === 'error'
                      ? 'border-red-500/30 bg-red-500/10 text-red-200'
                      : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-100'
                  }`}
                >
                  {aiStatus.type === 'info' && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  <span>{aiStatus.text}</span>
                </div>
              )}
            </div>

            {/* Real Pixel DSP Sliders */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-white">
                  Pixel DSP Adjustments
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setParams({ ...DEFAULT_ENHANCEMENT_PARAMS });
                    setAiStatus(null);
                  }}
                  className="flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {sliders.map((s) => (
                <div key={s.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`dsp-${s.key}`} className="text-slate-300">
                      {s.label}
                    </label>
                    <span className="font-mono-num text-cyan-300">
                      {params[s.key] > 0 && s.min < 0 ? `+${params[s.key]}` : params[s.key]}
                    </span>
                  </div>
                  <input
                    id={`dsp-${s.key}`}
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={1}
                    value={params[s.key]}
                    onChange={(e) => updateSlider(s.key, Number(e.target.value))}
                    className="pro-slider w-full"
                  />
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
