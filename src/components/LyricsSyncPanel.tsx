import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileUp,
  Flag,
  Loader2,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SongMetadata } from '../types/midnight';
import { audioEngine } from '../services/audioEngine';
import {
  createLyricLine,
  getDemoLyricCues,
  loadSavedLyrics,
  parseLyricsText,
  saveLyrics,
  searchSyncedLyrics,
  serializeToLrc,
  type LrcLibResult,
  type LyricLine,
} from '../utils/lyrics';
import { clamp, formatDurationMs, parseTimestampMs } from '../utils/time';

interface LyricsSyncPanelProps {
  song: SongMetadata | null;
  dropMs: number;
  onChangeDropMs: (ms: number) => void;
  isArmed: boolean;
  externalQuery?: { id: number; query: string } | null;
}

function LyricRow({
  line,
  isSelectedDrop,
  isActivePlayhead,
  isArmed,
  hasAudio,
  maxDurationMs,
  onUpdateText,
  onUpdateTime,
  onStampPlayhead,
  onPreviewLine,
  onUseAsDrop,
  onDelete,
}: {
  line: LyricLine;
  isSelectedDrop: boolean;
  isActivePlayhead: boolean;
  isArmed: boolean;
  hasAudio: boolean;
  maxDurationMs: number;
  onUpdateText: (text: string) => void;
  onUpdateTime: (timeMs: number | null) => void;
  onStampPlayhead: () => void;
  onPreviewLine: () => void;
  onUseAsDrop: () => void;
  onDelete: () => void;
}) {
  const [timeDraft, setTimeDraft] = useState(
    line.timeMs !== null ? formatDurationMs(line.timeMs, false) : ''
  );
  const [timeInvalid, setTimeInvalid] = useState(false);

  useEffect(() => {
    setTimeDraft(line.timeMs !== null ? formatDurationMs(line.timeMs, false) : '');
    setTimeInvalid(false);
  }, [line.timeMs]);

  const commitTime = () => {
    const trimmed = timeDraft.trim();
    if (!trimmed) {
      setTimeInvalid(false);
      onUpdateTime(null);
      return;
    }
    const parsed = parseTimestampMs(trimmed);
    if (parsed === null) {
      setTimeInvalid(true);
      return;
    }
    setTimeInvalid(false);
    const clamped = hasAudio ? clamp(parsed, 0, maxDurationMs) : Math.max(0, parsed);
    onUpdateTime(clamped);
    setTimeDraft(formatDurationMs(clamped, false));
  };

  return (
    <div
      className={`group flex flex-col gap-2 rounded-[8px] border p-2.5 transition-colors sm:flex-row sm:items-center ${
        isSelectedDrop
          ? 'border-[var(--md-drop-border)] bg-[var(--md-drop-soft)]'
          : isActivePlayhead
            ? 'border-[var(--md-accent-border)] bg-[var(--md-accent-soft)]'
            : 'border-[var(--md-border-subtle)] bg-[var(--md-surface-well)] hover:border-[var(--md-border-strong)]'
      }`}
    >
      {/* Direct timing input (user types MM:SS.mmm themselves) */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="relative">
          <input
            type="text"
            disabled={isArmed}
            value={timeDraft}
            onChange={(e) => {
              setTimeDraft(e.target.value);
              if (timeInvalid) setTimeInvalid(false);
            }}
            onBlur={commitTime}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            placeholder="01:23.500"
            aria-label={`Timing for lyric: ${line.text || 'blank line'}`}
            title="Type timing like 1:23, 01:23.500, or 83.5"
            className={`font-mono-tabular h-8 w-[100px] rounded-[6px] border px-2 text-xs font-semibold outline-none transition-colors disabled:opacity-50 ${
              timeInvalid
                ? 'border-[var(--md-error)] bg-[var(--md-error-soft)] text-[var(--md-error)]'
                : isSelectedDrop
                  ? 'border-[var(--md-drop-border)] bg-[var(--md-surface)] text-[var(--md-drop)]'
                  : 'border-[var(--md-border)] bg-[var(--md-surface)] text-[var(--md-accent)] focus:border-[var(--md-accent)]'
            }`}
          />
          {timeInvalid && (
            <span className="mt-0.5 block text-[10px] text-[var(--md-error)]">
              Use MM:SS.mmm
            </span>
          )}
        </div>

        {hasAudio && (
          <button
            type="button"
            disabled={isArmed}
            onClick={onStampPlayhead}
            title="Stamp current playback time onto this line"
            aria-label="Stamp current playback time"
            className="md-btn md-btn-ghost h-8 w-8 px-0 text-[var(--md-text-muted)] hover:text-[var(--md-accent)]"
          >
            <Clock className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Editable lyric line */}
      <input
        type="text"
        disabled={isArmed}
        value={line.text}
        onChange={(e) => onUpdateText(e.target.value)}
        placeholder="Type or edit lyric line..."
        aria-label="Lyric line text"
        className="h-8 min-w-0 flex-1 rounded-[6px] border border-transparent bg-transparent px-2 text-sm text-[var(--md-text)] placeholder-[var(--md-text-muted)] outline-none transition-colors focus:border-[var(--md-border-strong)] focus:bg-[var(--md-surface)]"
      />

      {/* Quick actions */}
      <div className="flex shrink-0 items-center justify-end gap-1">
        {hasAudio && line.timeMs !== null && (
          <button
            type="button"
            disabled={isArmed}
            onClick={onPreviewLine}
            title="Preview 3s before this lyric"
            aria-label="Preview from this lyric"
            className="md-btn md-btn-ghost h-8 w-8 px-0 text-[var(--md-text-muted)] hover:text-[var(--md-text)]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
          </button>
        )}

        <button
          type="button"
          disabled={isArmed || line.timeMs === null}
          onClick={onUseAsDrop}
          title={
            line.timeMs === null
              ? 'Type a timing first to use this line as your Midnight Drop'
              : 'Set this lyric line as your Midnight Drop'
          }
          className={`inline-flex h-8 items-center gap-1 rounded-[6px] px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-35 ${
            isSelectedDrop
              ? 'bg-[var(--md-drop)] text-white dark:text-[#050806]'
              : 'border border-[var(--md-border)] bg-[var(--md-surface)] text-[var(--md-text)] hover:border-[var(--md-drop-border)] hover:bg-[var(--md-drop-soft)] hover:text-[var(--md-drop)]'
          }`}
        >
          {isSelectedDrop ? (
            <>
              <Check className="h-3 w-3" />
              <span>Drop Cue</span>
            </>
          ) : (
            <>
              <Flag className="h-3 w-3" />
              <span>Drop Here</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isArmed}
          onClick={onDelete}
          aria-label="Remove lyric line"
          title="Remove line"
          className="md-btn md-btn-ghost h-8 w-8 px-0 text-[var(--md-text-muted)] hover:text-[var(--md-error)]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function LyricsSyncPanel({
  song,
  dropMs,
  onChangeDropMs,
  isArmed,
  externalQuery,
}: LyricsSyncPanelProps) {
  const storageKey = song
    ? `${song.title.toLowerCase().trim()}_${song.durationMs}`
    : '__no_song__';
  const maxDurationMs = song ? song.durationMs : 60 * 60 * 1000;

  const [lines, setLines] = useState<LyricLine[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<LrcLibResult[]>([]);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [newText, setNewText] = useState('');
  const [newTime, setNewTime] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  // Load saved cues (or original demo cues) when the song changes
  useEffect(() => {
    const saved = loadSavedLyrics(storageKey);
    if (saved && saved.length > 0) {
      setLines(saved);
    } else if (song?.isDemo) {
      setLines(getDemoLyricCues());
    } else {
      setLines([]);
    }

    if (song && !song.isDemo) {
      const cleanedArtist = song.artist === 'Unknown Artist' ? '' : song.artist;
      setSearchQuery([cleanedArtist, song.title].filter(Boolean).join(' '));
    } else if (!song) {
      setSearchQuery('');
    }
    setSearchResults([]);
    setSearchError(null);
    setStatusNote(null);
  }, [storageKey, song]);

  // Persist user's typed lyrics & timings locally
  useEffect(() => {
    if (lines.length > 0) {
      saveLyrics(storageKey, lines);
    }
  }, [storageKey, lines]);

  // Handle "Find Lyrics" click sent from the Spotify New Year's Picks player
  useEffect(() => {
    if (!externalQuery?.query) return;
    setSearchQuery(externalQuery.query);
    void runSearch(externalQuery.query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQuery?.id]);

  // Highlight active lyric line during audio preview playback
  useEffect(() => {
    if (!song || lines.length === 0) {
      setActiveLineId(null);
      return;
    }
    const id = window.setInterval(() => {
      if (!audioEngine.isPreviewPlaying()) {
        setActiveLineId(null);
        return;
      }
      const posMs = audioEngine.getPreviewPositionSec() * 1000;
      let match: LyricLine | null = null;
      for (const l of lines) {
        if (l.timeMs !== null && l.timeMs <= posMs + 120) {
          if (!match || (match.timeMs ?? 0) <= l.timeMs) match = l;
        }
      }
      setActiveLineId(match?.id ?? null);
    }, 150);
    return () => window.clearInterval(id);
  }, [song, lines]);

  const runSearch = async (queryText: string) => {
    const q = queryText.trim();
    if (!q) return;
    searchAbortRef.current?.abort();
    const ctrl = new AbortController();
    searchAbortRef.current = ctrl;

    setIsSearching(true);
    setSearchError(null);
    setStatusNote(null);
    try {
      const results = await searchSyncedLyrics(q, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError('No matching lyrics found — you can paste lyrics or import an .lrc file below.');
      }
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setSearchError(
        err instanceof Error
          ? `${err.message} You can still paste lyrics or type lines manually.`
          : 'Lyrics lookup unavailable right now.'
      );
    } finally {
      if (!ctrl.signal.aborted) setIsSearching(false);
    }
  };

  const handleLoadResult = (result: LrcLibResult) => {
    const source = result.syncedLyrics || result.plainLyrics || '';
    const parsed = parseLyricsText(source);
    if (parsed.length === 0) {
      setSearchError('Selected result had no usable lyric text.');
      return;
    }
    setLines(parsed);
    setSearchResults([]);
    setSearchError(null);
    setStatusNote(
      result.syncedLyrics
        ? `Loaded synced lyrics for "${result.trackName}" — edit any timing or click "Drop Here".`
        : `Loaded lyrics for "${result.trackName}" (no preset timings — type your own MM:SS.mmm).`
    );
  };

  const handleApplyPaste = () => {
    const parsed = parseLyricsText(pasteDraft);
    if (parsed.length === 0) {
      setStatusNote('Paste at least one lyric line (plain text or [MM:SS.xx] LRC format).');
      return;
    }
    setLines(parsed);
    setPasteDraft('');
    setShowPasteBox(false);
    setStatusNote(`Added ${parsed.length} lyric lines. Type or adjust any timestamp below.`);
  };

  const handleImportLrc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseLyricsText(text);
      if (parsed.length === 0) {
        setStatusNote('Could not find any lyric lines in that file.');
      } else {
        setLines(parsed);
        setStatusNote(`Imported ${parsed.length} lines from ${file.name}.`);
      }
    } catch {
      setStatusNote('Failed to read the selected lyrics file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportLrc = () => {
    const content = serializeToLrc(lines, song?.title, song?.artist);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(song?.title || 'midnight-drop').replace(/[^a-z0-9-_]+/gi, '-')}.lrc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddSingleLine = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    const parsedTime = newTime.trim() ? parseTimestampMs(newTime) : null;
    if (!text && parsedTime === null) return;
    if (newTime.trim() && parsedTime === null) {
      setStatusNote('Enter a valid timing like 01:23.500, 1:23, or 83.5.');
      return;
    }
    const clamped =
      parsedTime !== null
        ? song
          ? clamp(parsedTime, 0, maxDurationMs)
          : Math.max(0, parsedTime)
        : null;
    const entry = createLyricLine(text || 'My Drop Moment', clamped);
    setLines((prev) => {
      const next = [...prev, entry];
      return next.sort((a, b) => {
        if (a.timeMs === null && b.timeMs === null) return 0;
        if (a.timeMs === null) return 1;
        if (b.timeMs === null) return -1;
        return a.timeMs - b.timeMs;
      });
    });
    setNewText('');
    setNewTime('');
    if (clamped !== null && !song) {
      onChangeDropMs(clamped);
    }
  };

  const handleStampLine = (lineId: string) => {
    if (!song || isArmed) return;
    const posMs = audioEngine.isPreviewPlaying()
      ? clamp(Math.round(audioEngine.getPreviewPositionSec() * 1000), 0, song.durationMs)
      : dropMs;
    setLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, timeMs: posMs } : l)));
  };

  const timedCount = useMemo(() => lines.filter((l) => l.timeMs !== null).length, [lines]);
  const externalSearchHref = `https://www.google.com/search?q=${encodeURIComponent(
    `${searchQuery || song?.title || 'song'} lyrics`
  )}`;

  return (
    <section id="lyrics-timing" className="scroll-mt-24 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker inline-flex items-center gap-1.5">
              <AlignLeft className="h-3.5 w-3.5 text-[var(--md-drop)]" />
              Lyrics &amp; Manual Cue Timing
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-[var(--md-text)] sm:text-3xl">
              Pick the exact lyric &amp; type your own timing
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".lrc,.txt,text/plain"
              onChange={handleImportLrc}
              className="sr-only"
              aria-label="Import LRC lyrics file"
            />
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="md-btn md-btn-secondary h-8 px-3 text-xs"
            >
              <AlignLeft className="h-3.5 w-3.5 text-[var(--md-accent)]" />
              Paste Lyrics
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="md-btn md-btn-secondary h-8 px-3 text-xs"
            >
              <FileUp className="h-3.5 w-3.5 text-[var(--md-drop)]" />
              Import .LRC
            </button>
            {lines.length > 0 && (
              <button
                type="button"
                onClick={handleExportLrc}
                className="md-btn md-btn-ghost h-8 px-2.5 text-xs"
                title="Download your edited lyrics and timings as an .lrc file"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
            )}
          </div>
        </div>

        <div className="md-panel space-y-5 p-5 sm:p-6">
          {/* Opt-in Lyrics Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(searchQuery);
            }}
            className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--md-text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search song lyrics (e.g. Blinding Lights The Weeknd)..."
                aria-label="Search synced lyrics"
                className="w-full rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface-well)] py-2.5 pl-9 pr-3 text-sm text-[var(--md-text)] placeholder-[var(--md-text-muted)] outline-none transition-colors focus:border-[var(--md-accent)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSearching || !searchQuery.trim()}
                className="md-btn md-btn-primary h-10 shrink-0 px-4 text-xs"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Searching…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Find Synced Lyrics
                  </>
                )}
              </button>

              <a
                href={externalSearchHref}
                target="_blank"
                rel="noopener noreferrer"
                className="md-btn md-btn-secondary h-10 shrink-0 px-3 text-xs"
                title="Look up lyrics on the web"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Web</span>
              </a>
            </div>
          </form>

          <p className="text-[11px] leading-relaxed text-[var(--md-text-muted)]">
            Audio always stays local. <strong className="font-semibold text-[var(--md-text-secondary)]">Find Synced Lyrics</strong> only queries open-source{' '}
            <span className="font-mono-tabular">lrclib.net</span> when you click it. You can type or edit any timing right in the boxes (<span className="font-mono-tabular">01:23.500</span>, <span className="font-mono-tabular">1:23</span>, or <span className="font-mono-tabular">83.5</span>).
          </p>

          {/* Search error or status */}
          {searchError && (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--md-warning-border)] bg-[var(--md-warning-soft)] px-3.5 py-2.5 text-xs text-[var(--md-warning)]"
            >
              {searchError}
            </div>
          )}

          {statusNote && (
            <div className="rounded-[8px] border border-[var(--md-drop-border)] bg-[var(--md-drop-soft)] px-3.5 py-2 text-xs text-[var(--md-text)]">
              {statusNote}
            </div>
          )}

          {/* LRCLIB search results picker */}
          {searchResults.length > 0 && (
            <div className="space-y-2 rounded-[10px] border border-[var(--md-border-strong)] bg-[var(--md-surface-well)] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-text)]">
                  Select a match to load lyrics
                </span>
                <button
                  type="button"
                  onClick={() => setSearchResults([])}
                  className="text-[var(--md-text-muted)] hover:text-[var(--md-text)]"
                >
                  Dismiss
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => handleLoadResult(res)}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface)] px-3 py-2.5 text-left transition-colors hover:border-[var(--md-drop-border)] hover:bg-[var(--md-drop-soft)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--md-text)]">
                        {res.trackName}
                      </p>
                      <p className="truncate text-[11px] text-[var(--md-text-muted)]">
                        {res.artistName}
                        {res.duration ? ` · ${formatDurationMs(res.duration * 1000, false).slice(0, 5)}` : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-[5px] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                        res.syncedLyrics
                          ? 'bg-[var(--md-drop-soft)] text-[var(--md-drop)]'
                          : 'bg-[var(--md-hover-surface)] text-[var(--md-text-muted)]'
                      }`}
                    >
                      {res.syncedLyrics ? 'SYNCED' : 'TEXT'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Paste lyrics drawer */}
          {showPasteBox && (
            <div className="md-well space-y-2.5 p-4">
              <label htmlFor="paste-lyrics-area" className="block text-xs font-semibold text-[var(--md-text)]">
                Paste plain lyrics or LRC lines (<span className="font-mono-tabular">[01:23.50] chorus line</span>)
              </label>
              <textarea
                id="paste-lyrics-area"
                rows={5}
                value={pasteDraft}
                onChange={(e) => setPasteDraft(e.target.value)}
                placeholder={'[00:48.00] First line of the drop\n[00:52.50] Second line\nOr paste plain lyrics without timestamps and type them below!'}
                className="font-mono-tabular w-full rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface)] p-3 text-xs text-[var(--md-text)] placeholder-[var(--md-text-muted)] outline-none focus:border-[var(--md-accent)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(false)}
                  className="md-btn md-btn-ghost h-8 px-3 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyPaste}
                  className="md-btn md-btn-drop h-8 px-3.5 text-xs"
                >
                  Add Lyrics
                </button>
              </div>
            </div>
          )}

          {/* Quick Add Single Lyric / Moment row */}
          <form
            onSubmit={handleAddSingleLine}
            className="flex flex-col gap-2 rounded-[8px] border border-dashed border-[var(--md-border-strong)] bg-[var(--md-surface-well)] p-3 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              disabled={isArmed}
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              placeholder="MM:SS.mmm"
              aria-label="New cue timestamp"
              className="font-mono-tabular h-9 w-full shrink-0 rounded-[6px] border border-[var(--md-border)] bg-[var(--md-surface)] px-2.5 text-xs font-semibold text-[var(--md-accent)] placeholder-[var(--md-text-muted)] outline-none focus:border-[var(--md-accent)] sm:w-[116px]"
            />
            <input
              type="text"
              disabled={isArmed}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder='Add a lyric or moment (e.g. "Chorus hits here!")'
              aria-label="New lyric or cue description"
              className="h-9 min-w-0 flex-1 rounded-[6px] border border-[var(--md-border)] bg-[var(--md-surface)] px-3 text-xs text-[var(--md-text)] placeholder-[var(--md-text-muted)] outline-none focus:border-[var(--md-accent)]"
            />
            <button
              type="submit"
              disabled={isArmed}
              className="md-btn md-btn-secondary h-9 shrink-0 px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--md-drop)]" />
              Add Cue
            </button>
          </form>

          {/* Editable Lyrics List */}
          {lines.length === 0 ? (
            <div className="rounded-[10px] border border-[var(--md-border-subtle)] bg-[var(--md-surface-well)] px-5 py-10 text-center">
              <AlignLeft className="mx-auto mb-2.5 h-7 w-7 text-[var(--md-text-muted)]" />
              <p className="text-sm font-semibold text-[var(--md-text)]">
                No lyrics loaded yet
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--md-text-muted)]">
                Search for your song above, click <strong className="text-[var(--md-text-secondary)]">Paste Lyrics</strong>, import an <span className="font-mono-tabular">.lrc</span> file, or add your favorite lyric and type its exact timing directly.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--md-text-muted)]">
                <span className="font-mono-tabular">
                  {lines.length} lines · {timedCount} timed · Current drop:{' '}
                  <strong className="text-[var(--md-drop)]">{formatDurationMs(dropMs)}</strong>
                </span>
                <button
                  type="button"
                  disabled={isArmed}
                  onClick={() => {
                    setLines([]);
                    saveLyrics(storageKey, []);
                    setStatusNote('Cleared lyric cues.');
                  }}
                  className="text-[11px] hover:text-[var(--md-error)] disabled:opacity-40"
                >
                  Clear all
                </button>
              </div>

              <div className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
                {lines.map((line) => {
                  const isSelectedDrop =
                    line.timeMs !== null && Math.abs(line.timeMs - dropMs) <= 80;
                  return (
                    <LyricRow
                      key={line.id}
                      line={line}
                      isSelectedDrop={isSelectedDrop}
                      isActivePlayhead={line.id === activeLineId}
                      isArmed={isArmed}
                      hasAudio={Boolean(song)}
                      maxDurationMs={maxDurationMs}
                      onUpdateText={(text) =>
                        setLines((prev) =>
                          prev.map((l) => (l.id === line.id ? { ...l, text } : l))
                        )
                      }
                      onUpdateTime={(timeMs) =>
                        setLines((prev) =>
                          prev.map((l) => (l.id === line.id ? { ...l, timeMs } : l))
                        )
                      }
                      onStampPlayhead={() => handleStampLine(line.id)}
                      onPreviewLine={() => {
                        if (line.timeMs === null || !song) return;
                        const startSec = Math.max(0, line.timeMs / 1000 - 3);
                        audioEngine.playPreview(startSec, 7);
                      }}
                      onUseAsDrop={() => {
                        if (line.timeMs === null) return;
                        onChangeDropMs(line.timeMs);
                        setStatusNote(
                          `Drop set to ${formatDurationMs(line.timeMs)} — "${line.text || 'Cue'}"`
                        );
                      }}
                      onDelete={() =>
                        setLines((prev) => prev.filter((l) => l.id !== line.id))
                      }
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
