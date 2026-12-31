import type { StoredPreferences, StoredSongRecord } from '../types/midnight';
import {
  detectLocalTimezone,
  formatDateTimeInputValue,
  isValidTimezone,
  parseLocalDateTimeInZone,
} from './time';

const PREFS_KEY = 'midnight-drop:prefs:v1';
const DB_NAME = 'midnight-drop-db';
const DB_VERSION = 1;
const STORE_NAME = 'songs';
const LAST_SONG_ID = 'last-song';
const MAX_STORED_AUDIO_BYTES = 60 * 1024 * 1024;
const MAX_DROP_MS = 24 * 60 * 60 * 1000;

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
    const safeTz =
      typeof parsed.timezone === 'string' && isValidTimezone(parsed.timezone)
        ? parsed.timezone
        : defaults.timezone;
    const safeDateTime =
      typeof parsed.customEventDateTimeLocal === 'string' &&
      parseLocalDateTimeInZone(parsed.customEventDateTimeLocal, safeTz) !== null
        ? parsed.customEventDateTimeLocal
        : defaults.customEventDateTimeLocal;
    return {
      latencyMode:
        parsed.latencyMode === 'manual-only' ? 'manual-only' : 'auto-plus-manual',
      manualLatencyMs:
        typeof parsed.manualLatencyMs === 'number' && Number.isFinite(parsed.manualLatencyMs)
          ? Math.max(0, Math.min(2000, parsed.manualLatencyMs))
          : defaults.manualLatencyMs,
      timezone: safeTz,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : defaults.volume,
      customEventTitle:
        typeof parsed.customEventTitle === 'string' && parsed.customEventTitle.trim()
          ? parsed.customEventTitle.slice(0, 60)
          : defaults.customEventTitle,
      customEventDateTimeLocal: safeDateTime,
      targetMode:
        parsed.targetMode === 'custom-event' || parsed.targetMode === 'test'
          ? parsed.targetMode
          : 'new-year',
      lastDropMs:
        typeof parsed.lastDropMs === 'number' && Number.isFinite(parsed.lastDropMs)
          ? Math.max(0, Math.min(MAX_DROP_MS, parsed.lastDropMs))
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
  if (record.blob.size > MAX_STORED_AUDIO_BYTES) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const full: StoredSongRecord = {
        ...record,
        id: LAST_SONG_ID,
        savedAtMs: Date.now(),
      };
      store.put(full);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // Non-fatal: app continues working in memory
  } finally {
    db?.close();
  }
}

export async function updateLastSongDropMs(dropMs: number): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(LAST_SONG_ID);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredSongRecord | undefined;
        if (existing) {
          existing.dropMs = Math.max(0, dropMs);
          existing.savedAtMs = Date.now();
          store.put(existing);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // Ignore
  } finally {
    db?.close();
  }
}

export async function loadLastSong(): Promise<StoredSongRecord | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    return await new Promise<StoredSongRecord | null>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(LAST_SONG_ID);
      req.onsuccess = () => resolve((req.result as StoredSongRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function clearLastSong(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(LAST_SONG_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // Ignore
  } finally {
    db?.close();
  }
}
