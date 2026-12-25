import type { CameraSettings, MediaItem } from '../types/camera';

const SETTINGS_KEY = 'zoom_pro_camera_settings_v1';
const DB_NAME = 'zoom_pro_camera_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_items';

export const DEFAULT_SETTINGS: CameraSettings = {
  selectedDeviceId: '',
  preferredFacing: 'environment',
  resolution: 'fhd',
  defaultTorch: false,
  shutterSound: true,
  gridMode: 'thirds',
  aspectRatio: '4:3',
  timerDelay: 0,
  saveLocation: false,
  mirrorFrontCamera: true,
  autoEnhanceOnCapture: true,
};

export function loadSettings(): CameraSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<CameraSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: CameraSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetSettingsStorage(): CameraSettings {
  const fresh = { ...DEFAULT_SETTINGS };
  saveSettings(fresh);
  return fresh;
}

interface StoredMediaRecord {
  id: string;
  type: 'photo' | 'video';
  blob: Blob;
  mimeType: string;
  createdAt: number;
  width: number;
  height: number;
  zoom: number;
  zoomMethod: MediaItem['zoomMethod'];
  mode: MediaItem['mode'];
  aspectRatio: MediaItem['aspectRatio'];
  durationSec?: number;
  cameraLabel?: string;
  location?: MediaItem['location'];
  enhanced?: boolean;
  enhancementSummary?: string;
  enhancementParams?: MediaItem['enhancementParams'];
}

// Fallback in-memory store if IndexedDB is unavailable
const memoryFallback = new Map<string, StoredMediaRecord>();

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function recordToMediaItem(rec: StoredMediaRecord): MediaItem {
  const dataUrl = URL.createObjectURL(rec.blob);
  return {
    id: rec.id,
    type: rec.type,
    dataUrl,
    mimeType: rec.mimeType,
    createdAt: rec.createdAt,
    width: rec.width,
    height: rec.height,
    zoom: rec.zoom,
    zoomMethod: rec.zoomMethod,
    mode: rec.mode,
    aspectRatio: rec.aspectRatio,
    durationSec: rec.durationSec,
    cameraLabel: rec.cameraLabel,
    location: rec.location,
    enhanced: rec.enhanced,
    enhancementSummary: rec.enhancementSummary,
    enhancementParams: rec.enhancementParams,
  };
}

export async function loadAllMedia(): Promise<MediaItem[]> {
  const db = await openMediaDb();
  if (!db) {
    return Array.from(memoryFallback.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(recordToMediaItem);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredMediaRecord[]) ?? [];
        records.sort((a, b) => b.createdAt - a.createdAt);
        resolve(records.map(recordToMediaItem));
        db.close();
      };
      req.onerror = () => {
        resolve([]);
        db.close();
      };
    } catch {
      resolve([]);
      db.close();
    }
  });
}

export async function saveMediaBlob(
  meta: Omit<MediaItem, 'dataUrl'>,
  blob: Blob
): Promise<MediaItem> {
  const record: StoredMediaRecord = { ...meta, blob };
  const db = await openMediaDb();

  if (!db) {
    memoryFallback.set(record.id, record);
    return recordToMediaItem(record);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(recordToMediaItem(record));
      };
      tx.onerror = () => {
        db.close();
        memoryFallback.set(record.id, record);
        resolve(recordToMediaItem(record));
      };
    } catch {
      db.close();
      memoryFallback.set(record.id, record);
      resolve(recordToMediaItem(record));
    }
  });
}

export async function deleteMediaById(id: string): Promise<void> {
  memoryFallback.delete(id);
  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function getMediaBlobById(id: string): Promise<Blob | null> {
  const mem = memoryFallback.get(id);
  if (mem) return mem.blob;

  const db = await openMediaDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredMediaRecord | undefined;
        db.close();
        resolve(rec?.blob ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}
