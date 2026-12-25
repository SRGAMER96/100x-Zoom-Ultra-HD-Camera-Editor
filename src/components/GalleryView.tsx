import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  MapPin,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { MediaItem } from '../types/camera';
import { formatDuration } from '../utils/zoomEngine';

interface GalleryViewProps {
  items: MediaItem[];
  onDeleteItem: (id: string) => Promise<void>;
  onEditItem: (item: MediaItem) => void;
  onImportImage: (file: File) => Promise<void>;
  onGoToCamera: () => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  items,
  onDeleteItem,
  onEditItem,
  onImportImage,
  onGoToCamera,
}) => {
  const [filter, setFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.type === filter);
  }, [filter, items]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId]
  );

  const handleDownload = (item: MediaItem) => {
    const ext = item.type === 'video' ? (item.mimeType.includes('mp4') ? 'mp4' : 'webm') : 'jpg';
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = `100x_pro_${new Date(item.createdAt).toISOString().replace(/[:.]/g, '-')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onImportImage(file);
    }
    e.target.value = '';
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#07090D] pb-20 lg:pb-8">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#07090D]/90 px-4 py-3.5 backdrop-blur-md lg:px-8">
        <div>
          <h1 className="font-display text-xl font-semibold text-white">Media Gallery</h1>
          <p className="text-xs text-slate-400">
            {items.length} {items.length === 1 ? 'capture' : 'captures'} stored locally on device
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#10141C] p-1">
            {(['all', 'photo', 'video'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium capitalize transition-colors ${
                  filter === tab
                    ? 'bg-cyan-500 text-[#07090D]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'photo' ? 'Photos' : 'Videos'}
              </button>
            ))}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#10141C] px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            <Upload className="h-4 w-4 text-cyan-400" />
            <span>Import Photo</span>
          </button>
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 p-4 lg:p-8">
        {filtered.length === 0 ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0B0E14] p-8 text-center">
            <Camera className="mb-3 h-10 w-10 text-slate-500" />
            <h2 className="font-display text-lg font-semibold text-white">
              No {filter === 'all' ? 'captures' : `${filter}s`} yet
            </h2>
            <p className="mt-1.5 max-w-sm text-sm text-slate-400">
              Capture photos or record videos using the live camera, or import an existing photo for enhancement.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onGoToCamera}
                className="min-h-[44px] rounded-xl bg-cyan-500 px-5 text-sm font-semibold text-[#07090D] transition-colors hover:bg-cyan-400"
              >
                Open Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] rounded-xl border border-white/15 bg-white/[0.04] px-5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10"
              >
                Import Image
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0E1219] transition-colors hover:border-cyan-500/40"
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  aria-label={`Inspect ${item.type} captured at ${new Date(item.createdAt).toLocaleTimeString()}`}
                  className="relative block aspect-[4/3] w-full overflow-hidden bg-black text-left"
                >
                  {item.type === 'video' ? (
                    <>
                      <video
                        src={item.dataUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                        <Film className="h-7 w-7 text-white drop-shadow" />
                      </div>
                      {item.durationSec !== undefined && (
                        <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-white">
                          {formatDuration(item.durationSec)}
                        </span>
                      )}
                    </>
                  ) : (
                    <img
                      src={item.dataUrl}
                      alt={`Captured ${item.mode} photo`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                </button>

                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono-num text-[11px] text-slate-300 truncate">
                      <span>{item.zoom.toFixed(1)}X</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{item.mode}</span>
                      {item.enhanced && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">AI</span>
                        </>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {item.width}×{item.height}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.type === 'photo' && (
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        aria-label={`Enhance photo ${item.id}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-cyan-300"
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownload(item)}
                      aria-label={`Download ${item.type} ${item.id}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Full-Screen Inspection Modal */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Media preview and metadata"
          className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-md"
        >
          <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold text-white truncate">
                {selectedItem.type === 'video' ? 'Recorded Video' : 'Captured Photo'}
              </div>
              <div className="font-mono-num text-[11px] text-slate-400">
                {new Date(selectedItem.createdAt).toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setConfirmDeleteId(null);
              }}
              aria-label="Close preview"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row">
            <div className="flex flex-1 items-center justify-center p-4">
              {selectedItem.type === 'video' ? (
                <video
                  src={selectedItem.dataUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[70vh] max-w-full rounded-xl border border-white/10"
                />
              ) : (
                <img
                  src={selectedItem.dataUrl}
                  alt="Full preview"
                  className="max-h-[70vh] max-w-full rounded-xl border border-white/10 object-contain"
                />
              )}
            </div>

            {/* Metadata & Actions Panel */}
            <aside className="w-full shrink-0 border-t border-white/10 bg-[#0B0E14] p-5 lg:w-80 lg:border-l lg:border-t-0">
              <h2 className="font-display text-sm font-semibold text-white">Capture Metadata</h2>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Resolution</dt>
                  <dd className="font-mono-num text-slate-200">
                    {selectedItem.width} × {selectedItem.height}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Zoom Level</dt>
                  <dd className="font-mono-num text-cyan-300">
                    {selectedItem.zoom.toFixed(1)}X ({selectedItem.zoomMethod.toUpperCase()})
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Mode / Aspect</dt>
                  <dd className="font-mono-num uppercase text-slate-200">
                    {selectedItem.mode} · {selectedItem.aspectRatio}
                  </dd>
                </div>
                {selectedItem.durationSec !== undefined && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Duration</dt>
                    <dd className="font-mono-num text-slate-200">
                      {formatDuration(selectedItem.durationSec)}
                    </dd>
                  </div>
                )}
                {selectedItem.cameraLabel && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Sensor</dt>
                    <dd className="text-right text-slate-200 truncate max-w-[170px]">
                      {selectedItem.cameraLabel}
                    </dd>
                  </div>
                )}
                {selectedItem.location && (
                  <div className="flex justify-between gap-2">
                    <dt className="flex items-center gap-1 text-slate-400">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Location</span>
                    </dt>
                    <dd className="font-mono-num text-slate-200">
                      {selectedItem.location.latitude}, {selectedItem.location.longitude}
                    </dd>
                  </div>
                )}
                {selectedItem.enhancementSummary && (
                  <div className="space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-2.5 text-[11px] text-amber-100">
                    <div className="font-semibold text-amber-300">Gemini AI Enhancement</div>
                    <p>{selectedItem.enhancementSummary}</p>
                    {selectedItem.enhancementParams && (
                      <div className="font-mono-num text-[10px] text-amber-200/80">
                        Sharp {selectedItem.enhancementParams.sharpening} · NR{' '}
                        {selectedItem.enhancementParams.noiseReduction} · Bright{' '}
                        {selectedItem.enhancementParams.brightness} · Contrast{' '}
                        {selectedItem.enhancementParams.contrast} · Color{' '}
                        {selectedItem.enhancementParams.colorEnhancement}
                      </div>
                    )}
                  </div>
                )}
              </dl>

              <div className="mt-6 space-y-2.5">
                {selectedItem.type === 'photo' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedItem;
                      setSelectedId(null);
                      onEditItem(target);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-sm font-semibold text-[#07090D] transition-colors hover:bg-cyan-400"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    <span>Enhance in Editor</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDownload(selectedItem)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  <Download className="h-4 w-4" />
                  <span>Save to Device</span>
                </button>

                {confirmDeleteId === selectedItem.id ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const id = selectedItem.id;
                        setSelectedId(null);
                        setConfirmDeleteId(null);
                        await onDeleteItem(id);
                      }}
                      className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[44px] rounded-xl border border-white/15 px-3 text-xs font-medium text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedItem.id)}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-sm font-medium text-red-300 transition-colors hover:bg-red-500/20"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
};
