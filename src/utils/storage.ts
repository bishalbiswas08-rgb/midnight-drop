import type { StoredPreferences, StoredSongRecord } from '../types/midnight';
import { detectLocalTimezone, formatDateTimeInputValue } from './time';

const PREFS_KEY = 'midnight-drop:prefs:v1';
const DB_NAME = 'midnight-drop-db';
const DB_VERSION = 1;
const STORE_NAME = 'songs';
const LAST_SONG_ID = 'last-song';

export function getDefaultPreferences(): StoredPreferences {
  const tz = detectLocalTimezone();
  return {
    latencyMode: 'auto-plus-manual',
    manualLatencyMs: 0,
    timezone: tz,
    volume: 0.9,
    customEventTitle: 'CELEBRATION TIME',
    customEventDateTimeLocal: formatDateTimeInputValue(Date.now() + 15 * 60 * 1000, tz),
    targetMode: 'new-year',
  };
}

export function loadPreferences(): StoredPreferences {
  const defaults = getDefaultPreferences();
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    return {
      latencyMode:
        parsed.latencyMode === 'manual-only' ? 'manual-only' : 'auto-plus-manual',
      manualLatencyMs:
        typeof parsed.manualLatencyMs === 'number' && Number.isFinite(parsed.manualLatencyMs)
          ? Math.max(0, Math.min(2000, parsed.manualLatencyMs))
          : defaults.manualLatencyMs,
      timezone: typeof parsed.timezone === 'string' && parsed.timezone ? parsed.timezone : defaults.timezone,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : defaults.volume,
      customEventTitle:
        typeof parsed.customEventTitle === 'string' && parsed.customEventTitle.trim()
          ? parsed.customEventTitle.slice(0, 60)
          : defaults.customEventTitle,
      customEventDateTimeLocal:
        typeof parsed.customEventDateTimeLocal === 'string' && parsed.customEventDateTimeLocal
          ? parsed.customEventDateTimeLocal
          : defaults.customEventDateTimeLocal,
      targetMode:
        parsed.targetMode === 'custom-event' || parsed.targetMode === 'test'
          ? parsed.targetMode
          : 'new-year',
      lastDropMs:
        typeof parsed.lastDropMs === 'number' && Number.isFinite(parsed.lastDropMs)
          ? parsed.lastDropMs
          : undefined,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs: StoredPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveLastSong(record: Omit<StoredSongRecord, 'id' | 'savedAtMs'>): Promise<void> {
  // Skip storing overly huge blobs (> 60 MB) so browser storage stays healthy
  if (record.blob.size > 60 * 1024 * 1024) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const full: StoredSongRecord = {
        ...record,
        id: LAST_SONG_ID,
        savedAtMs: Date.now(),
      };
      store.put(full);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal: app continues working in memory
  }
}

export async function updateLastSongDropMs(dropMs: number): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(LAST_SONG_ID);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredSongRecord | undefined;
        if (existing) {
          existing.dropMs = dropMs;
          existing.savedAtMs = Date.now();
          store.put(existing);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function loadLastSong(): Promise<StoredSongRecord | null> {
  try {
    const db = await openDb();
    const result = await new Promise<StoredSongRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(LAST_SONG_ID);
      req.onsuccess = () => resolve((req.result as StoredSongRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearLastSong(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(LAST_SONG_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
