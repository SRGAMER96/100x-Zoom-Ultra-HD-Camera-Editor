import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppTab,
  AspectRatio,
  CameraMode,
  CameraSettings,
  MediaItem,
} from './types/camera';
import {
  deleteMediaById,
  loadAllMedia,
  loadSettings,
  resetSettingsStorage,
  saveMediaBlob,
  saveSettings,
} from './utils/mediaStorage';
import { BottomNav } from './components/BottomNav';
import { CameraView } from './components/CameraView';
import { EditorView } from './components/EditorView';
import { GalleryView } from './components/GalleryView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('camera');
  const [settings, setSettings] = useState<CameraSettings>(() => loadSettings());
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [editorPhotoId, setEditorPhotoId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void loadAllMedia().then((loaded) => {
      if (mounted) {
        setMediaItems(loaded);
      } else {
        loaded.forEach((item) => URL.revokeObjectURL(item.dataUrl));
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Clean up ObjectURLs when App unmounts
  useEffect(() => {
    return () => {
      mediaItems.forEach((item) => URL.revokeObjectURL(item.dataUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = useCallback((patch: Partial<CameraSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleResetSettings = useCallback(() => {
    const fresh = resetSettingsStorage();
    setSettings(fresh);
  }, []);

  const handleSavePhoto = useCallback(
    async (
      blob: Blob,
      meta: {
        width: number;
        height: number;
        zoom: number;
        zoomMethod: MediaItem['zoomMethod'];
        mode: CameraMode;
        aspectRatio: AspectRatio;
        cameraLabel: string;
        location: MediaItem['location'];
        enhanced?: boolean;
        enhancementSummary?: string;
        enhancementParams?: MediaItem['enhancementParams'];
      }
    ) => {
      const id = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const saved = await saveMediaBlob(
        {
          id,
          type: 'photo',
          mimeType: blob.type || 'image/jpeg',
          createdAt: Date.now(),
          width: meta.width,
          height: meta.height,
          zoom: meta.zoom,
          zoomMethod: meta.zoomMethod,
          mode: meta.mode,
          aspectRatio: meta.aspectRatio,
          cameraLabel: meta.cameraLabel,
          location: meta.location,
          enhanced: meta.enhanced,
          enhancementSummary: meta.enhancementSummary,
          enhancementParams: meta.enhancementParams,
        },
        blob
      );
      setMediaItems((prev) => [saved, ...prev]);
    },
    []
  );

  const handleSaveVideo = useCallback(
    async (
      blob: Blob,
      meta: {
        mimeType: string;
        durationSec: number;
        width: number;
        height: number;
        zoom: number;
        zoomMethod: MediaItem['zoomMethod'];
        aspectRatio: AspectRatio;
        cameraLabel: string;
      }
    ) => {
      const id = `video_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const saved = await saveMediaBlob(
        {
          id,
          type: 'video',
          mimeType: meta.mimeType,
          createdAt: Date.now(),
          width: meta.width,
          height: meta.height,
          zoom: meta.zoom,
          zoomMethod: meta.zoomMethod,
          mode: 'video',
          aspectRatio: meta.aspectRatio,
          durationSec: meta.durationSec,
          cameraLabel: meta.cameraLabel,
        },
        blob
      );
      setMediaItems((prev) => [saved, ...prev]);
    },
    []
  );

  const handleImportImage = useCallback(async (file: File): Promise<MediaItem | null> => {
    const objectUrl = URL.createObjectURL(file);
    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({ width: 0, height: 0 });
      img.src = objectUrl;
    });
    URL.revokeObjectURL(objectUrl);

    if (dims.width === 0) return null;

    const id = `import_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const saved = await saveMediaBlob(
      {
        id,
        type: 'photo',
        mimeType: file.type || 'image/jpeg',
        createdAt: Date.now(),
        width: dims.width,
        height: dims.height,
        zoom: 1,
        zoomMethod: 'optical',
        mode: 'photo',
        aspectRatio: 'full',
        cameraLabel: file.name,
      },
      file
    );
    setMediaItems((prev) => [saved, ...prev]);
    return saved;
  }, []);

  const handleSaveEnhancedCopy = useCallback(
    async (
      blob: Blob,
      meta: { width: number; height: number; source: MediaItem; summary: string }
    ) => {
      const id = `enhanced_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const saved = await saveMediaBlob(
        {
          id,
          type: 'photo',
          mimeType: 'image/jpeg',
          createdAt: Date.now(),
          width: meta.width,
          height: meta.height,
          zoom: meta.source.zoom,
          zoomMethod: meta.source.zoomMethod,
          mode: meta.source.mode,
          aspectRatio: meta.source.aspectRatio,
          cameraLabel: meta.source.cameraLabel,
          location: meta.source.location,
          enhanced: true,
          enhancementSummary: meta.summary,
        },
        blob
      );
      setMediaItems((prev) => [saved, ...prev]);
    },
    []
  );

  const handleDeleteMedia = useCallback(async (id: string) => {
    await deleteMediaById(id);
    setMediaItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.dataUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
    setEditorPhotoId((curr) => (curr === id ? null : curr));
  }, []);

  const photosOnly = useMemo(
    () => mediaItems.filter((item) => item.type === 'photo'),
    [mediaItems]
  );

  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-[#07090D] text-[#F4F6FA] lg:flex-row">
      {/* Desktop Left Navigation Rail (renders fixed bottom bar on mobile) */}
      <BottomNav
        activeTab={activeTab}
        mediaCount={mediaItems.length}
        onSelectTab={setActiveTab}
      />

      <main className="relative flex-1 overflow-hidden">
        {activeTab === 'camera' && (
          <CameraView
            isActive={activeTab === 'camera'}
            settings={settings}
            latestMedia={mediaItems[0] ?? null}
            onUpdateSettings={updateSettings}
            onSavePhoto={handleSavePhoto}
            onSaveVideo={handleSaveVideo}
            onOpenGallery={() => setActiveTab('gallery')}
          />
        )}

        {activeTab === 'gallery' && (
          <GalleryView
            items={mediaItems}
            onDeleteItem={handleDeleteMedia}
            onEditItem={(item) => {
              setEditorPhotoId(item.id);
              setActiveTab('editor');
            }}
            onImportImage={async (file) => {
              await handleImportImage(file);
            }}
            onGoToCamera={() => setActiveTab('camera')}
          />
        )}

        {activeTab === 'editor' && (
          <EditorView
            photos={photosOnly}
            selectedPhotoId={editorPhotoId}
            onSelectPhotoId={setEditorPhotoId}
            onImportImage={handleImportImage}
            onSaveEnhancedCopy={handleSaveEnhancedCopy}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={updateSettings}
            onResetSettings={handleResetSettings}
          />
        )}
      </main>
    </div>
  );
}
