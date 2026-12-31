import { formatDurationMs, parseTimestampMs } from './time';

export interface LyricLine {
  id: string;
  timeMs: number | null;
  text: string;
}

export interface LrcLibResult {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const LYRICS_STORAGE_PREFIX = 'midnight-drop:lyrics:v1:';

let idCounter = 0;
export function createLyricLine(text = '', timeMs: number | null = null): LyricLine {
  idCounter += 1;
  return {
    id: `lyric-${Date.now()}-${idCounter}`,
    timeMs,
    text,
  };
}

/**
 * Parse LRC-formatted synced lyrics or plain pasted text into editable LyricLine entries.
 * Supports `[MM:SS.xx]`, `[MM:SS.xxx]`, `[MM:SS]`, and multiple timestamps per line.
 */
export function parseLyricsText(raw: string): LyricLine[] {
  const lines = raw.split(/\r?\n/);
  const parsed: LyricLine[] = [];
  const tagRegex = /\[(\d{1,3}:[0-5]?\d(?:\.\d{1,3})?)\]/g;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Skip LRC metadata tags like [ar:Artist], [ti:Title], [al:Album], [by:...], [offset:...]
    if (/^\[(ar|ti|al|by|offset|length|re|ve):/i.test(trimmed)) continue;

    const times: number[] = [];
    let match: RegExpExecArray | null;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(trimmed)) !== null) {
      const ms = parseTimestampMs(match[1]);
      if (ms !== null) times.push(ms);
    }

    const cleanText = trimmed.replace(tagRegex, '').trim();
    if (times.length > 0) {
      for (const ms of times) {
        parsed.push(createLyricLine(cleanText || '♪', ms));
      }
    } else if (cleanText) {
      parsed.push(createLyricLine(cleanText, null));
    }
  }

  // Sort timed lines first in chronological order; keep untimed lines in user order
  const hasAnyTimed = parsed.some((p) => p.timeMs !== null);
  if (hasAnyTimed) {
    return parsed.sort((a, b) => {
      if (a.timeMs === null && b.timeMs === null) return 0;
      if (a.timeMs === null) return 1;
      if (b.timeMs === null) return -1;
      return a.timeMs - b.timeMs;
    });
  }

  return parsed;
}

/** Export editable cues as a standard `.lrc` file string. */
export function serializeToLrc(lines: LyricLine[], title?: string, artist?: string): string {
  const header: string[] = [];
  if (title) header.push(`[ti:${title}]`);
  if (artist) header.push(`[ar:${artist}]`);

  const sorted = [...lines].sort((a, b) => {
    if (a.timeMs === null && b.timeMs === null) return 0;
    if (a.timeMs === null) return 1;
    if (b.timeMs === null) return -1;
    return a.timeMs - b.timeMs;
  });

  const body = sorted.map((line) => {
    if (line.timeMs === null) return line.text;
    const formatted = formatDurationMs(line.timeMs, false);
    return `[${formatted}] ${line.text}`;
  });

  return [...header, ...(header.length > 0 ? [''] : []), ...body].join('\n');
}

/** Original section cues for the built-in procedural "Midnight Pulse (Demo)" track. */
export function getDemoLyricCues(): LyricLine[] {
  return [
    createLyricLine('Ambient synth pad intro — settle in', 0),
    createLyricLine('Sub heartbeat enters — lights warm up', 8000),
    createLyricLine('Groove & sparkling arpeggio kick in', 16000),
    createLyricLine('Festival buildup starts — snare roll rising', 32000),
    createLyricLine('Snare roll doubles — riser sweeping higher', 40000),
    createLyricLine('Two seconds of silence — hold your breath…', 46000),
    createLyricLine('MAIN BEAT DROP — HAPPY NEW YEAR!', 48000),
    createLyricLine('Peak chorus lift — soaring octave lead', 64000),
    createLyricLine('Euphoric shimmering outro fade', 78000),
  ];
}

export function loadSavedLyrics(storageKey: string): LyricLine[] | null {
  try {
    const raw = localStorage.getItem(LYRICS_STORAGE_PREFIX + storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is { id?: unknown; timeMs?: unknown; text?: unknown } => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : createLyricLine().id,
        timeMs:
          typeof item.timeMs === 'number' && Number.isFinite(item.timeMs) && item.timeMs >= 0
            ? Math.round(item.timeMs)
            : null,
        text: typeof item.text === 'string' ? item.text : '',
      }));
  } catch {
    return null;
  }
}

export function saveLyrics(storageKey: string, lines: LyricLine[]): void {
  try {
    localStorage.setItem(LYRICS_STORAGE_PREFIX + storageKey, JSON.stringify(lines));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

/**
 * Opt-in lookup against the public, open-source LRCLIB API.
 * Strictly invoked only on explicit user button click (never on upload or mount).
 */
export async function searchSyncedLyrics(
  query: string,
  signal?: AbortSignal
): Promise<LrcLibResult[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error(`Lyrics lookup failed (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];

  return data
    .filter(
      (item): item is LrcLibResult =>
        Boolean(item && typeof item === 'object' && typeof (item as LrcLibResult).trackName === 'string')
    )
    .sort((a, b) => Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)))
    .slice(0, 6);
}
