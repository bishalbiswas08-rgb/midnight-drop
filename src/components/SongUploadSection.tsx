import { memo, useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Upload,
  Music2,
  ShieldCheck,
  Play,
  Trash2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { SongMetadata } from '../types/midnight';
import { formatDurationMs } from '../utils/time';

interface SongUploadSectionProps {
  song: SongMetadata | null;
  estimatedBpm: number | null;
  isDecoding: boolean;
  isDemoLoading: boolean;
  error: string | null;
  onFileSelected: (file: File) => void;
  onTryDemo: () => void;
  onClearSong: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const SUPPORTED_FORMATS = ['MP3', 'WAV', 'M4A', 'OGG', 'AAC', 'FLAC', 'WebM'];

export const SongUploadSection = memo(function SongUploadSection({
  song,
  estimatedBpm,
  isDecoding,
  isDemoLoading,
  error,
  onFileSelected,
  onTryDemo,
  onClearSong,
  fileInputRef,
}: SongUploadSectionProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      dragDepth.current = 0;
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) onFileSelected(file);
    },
    [onFileSelected]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  return (
    <section id="step-upload" className="scroll-mt-24 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker">01 — Audio Source</p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-[-0.025em] text-[var(--md-text)] sm:text-[1.75rem]">
              Load your track
            </h2>
          </div>

          <div className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--md-text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--md-success)]" />
            <span>Decoded locally in browser memory</span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm"
          onChange={handleInputChange}
          className="sr-only"
          aria-label="Upload audio file"
        />

        {!song ? (
          <div
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            aria-busy={isDecoding || isDemoLoading}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`group flex cursor-pointer flex-col items-center justify-center rounded-[10px] border border-dashed px-6 py-12 text-center transition-colors duration-150 sm:py-14 ${
              isDragging
                ? 'border-[var(--md-accent)] bg-[var(--md-accent-soft)]'
                : 'border-[var(--md-border-strong)] bg-[var(--md-surface)] hover:border-[var(--md-accent)] hover:bg-[var(--md-hover-surface)]'
            }`}
          >
            {isDecoding || isDemoLoading ? (
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-7 w-7 animate-spin text-[var(--md-accent)]" />
                <p className="font-display text-base font-semibold text-[var(--md-text)]">
                  {isDemoLoading ? 'Synthesizing built-in demo track…' : 'Decoding audio into memory…'}
                </p>
                <p className="font-mono-tabular text-xs text-[var(--md-text-muted)]">
                  Nothing is uploaded · preparing PCM buffer for FFT analysis
                </p>
              </div>
            ) : (
              <>
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--md-border-strong)] bg-[var(--md-surface-well)] text-[var(--md-text)] transition-colors group-hover:border-[var(--md-accent)] group-hover:text-[var(--md-accent)]">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="font-display text-lg font-semibold tracking-[-0.02em] text-[var(--md-text)]">
                  {isDragging ? 'Release to load audio file' : 'Drop an audio file here, or click to browse'}
                </p>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--md-text-secondary)]">
                  Processed 100% locally via Web Audio API. Your music never leaves this device.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <span className="md-btn md-btn-primary h-9 px-4 text-xs">
                    Select audio file
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTryDemo();
                    }}
                    className="md-btn md-btn-secondary h-9 px-4 text-xs"
                  >
                    <Play className="h-3 w-3" />
                    <span>Load demo track</span>
                  </button>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                  {SUPPORTED_FORMATS.map((fmt) => (
                    <span
                      key={fmt}
                      className="rounded-[4px] border border-[var(--md-border)] bg-[var(--md-surface-well)] px-1.5 py-0.5"
                    >
                      {fmt}
                    </span>
                  ))}
                  <span className="ml-1">· max 200 MB</span>
                </div>
              </>
            )}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`md-panel overflow-hidden transition-colors ${
              isDragging ? 'border-[var(--md-accent)]' : ''
            }`}
          >
            <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
              {/* Square album cover */}
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface-well)]">
                {song.artworkUrl ? (
                  <img
                    src={song.artworkUrl}
                    alt={`${song.title} artwork`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--md-text-muted)]">
                    <Music2 className="h-7 w-7" />
                  </div>
                )}
                {song.isDemo && (
                  <span className="absolute left-1 top-1 rounded-[4px] bg-black/75 px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-white">
                    Demo
                  </span>
                )}
              </div>

              {/* Title + Artist */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--md-success)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--md-success)]" aria-hidden="true" />
                    Ready — press Play in Step 02 to listen
                  </span>
                  <span className="text-[var(--md-border-strong)]">·</span>
                  <span className="truncate font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                    {song.fileName}
                  </span>
                </div>
                <h3 className="font-display mt-1 truncate text-lg font-bold tracking-[-0.02em] text-[var(--md-text)] sm:text-xl">
                  {song.title}
                </h3>
                <p className="truncate text-xs text-[var(--md-text-secondary)]">
                  {song.artist}
                  {song.album ? ` · ${song.album}` : ''}
                </p>
              </div>

              {/* Actions */}
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isDecoding || isDemoLoading}
                  className="md-btn md-btn-secondary h-9 flex-1 px-3.5 text-xs sm:flex-none"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  onClick={onClearSong}
                  className="md-btn h-9 border border-[var(--md-error-border)] bg-[var(--md-error-soft)] px-3 text-xs text-[var(--md-error)] hover:opacity-85"
                  aria-label="Remove song"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Remove</span>
                </button>
              </div>
            </div>

            {/* Technical spec bar */}
            <div className="grid grid-cols-2 divide-y divide-[var(--md-border)] border-t border-[var(--md-border)] bg-[var(--md-surface-well)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              {[
                { label: 'Duration', value: formatDurationMs(song.durationMs) },
                { label: 'Sample Rate', value: `${(song.sampleRate / 1000).toFixed(1)} kHz` },
                { label: 'Channels', value: song.channels === 1 ? 'Mono' : `${song.channels} ch Stereo` },
                { label: 'Est. Tempo', value: estimatedBpm ? `${estimatedBpm} BPM` : 'Analyzing…' },
                { label: 'File Size', value: formatBytes(song.fileSize) },
              ].map((spec) => (
                <div key={spec.label} className="px-4 py-2.5">
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[var(--md-text-muted)]">
                    {spec.label}
                  </p>
                  <p className="font-mono-tabular mt-0.5 text-xs font-semibold text-[var(--md-text)]">
                    {spec.value}
                  </p>
                </div>
              ))}
            </div>

            {isDragging && (
              <div className="border-t border-[var(--md-accent-border)] bg-[var(--md-accent-soft)] py-2 text-center text-xs font-semibold text-[var(--md-accent)]">
                Drop file to replace current track
              </div>
            )}
          </motion.div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2.5 rounded-[8px] border border-[var(--md-error-border)] bg-[var(--md-error-soft)] px-4 py-3 text-xs text-[var(--md-error)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Could not load audio file</p>
              <p className="mt-0.5 text-[var(--md-text-secondary)]">{error}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
});
