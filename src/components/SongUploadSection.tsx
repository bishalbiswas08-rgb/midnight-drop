import { memo, useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Upload,
  Music2,
  ShieldCheck,
  Sparkles,
  Trash2,
  AlertCircle,
  Loader2,
  Disc3,
  Clock,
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
    <section id="step-upload" className="scroll-mt-32 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              Step 1 — Upload Your Song
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Load your midnight anthem
            </h2>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Processed 100% locally in your browser</span>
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
            className={`glass-panel group relative flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-14 text-center transition-all duration-200 sm:py-16 ${
              isDragging
                ? 'scale-[1.01] border-[#00E5FF] bg-[#00E5FF]/[0.08] shadow-[0_0_50px_rgba(0,229,255,0.22)]'
                : 'border-white/18 hover:border-[#8B5CF6]/65 hover:bg-white/[0.04]'
            }`}
          >
            {isDecoding || isDemoLoading ? (
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-11 w-11 animate-spin text-[#00E5FF]" />
                <p className="font-display text-lg font-semibold text-white">
                  {isDemoLoading ? 'Synthesizing original festival demo...' : 'Decoding full audio buffer...'}
                </p>
                <p className="text-sm text-white/55">
                  Preparing sample-accurate playback in memory
                </p>
              </div>
            ) : (
              <>
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#8B5CF6]/25 to-[#00E5FF]/20 shadow-[0_0_30px_rgba(139,92,246,0.3)] transition-transform duration-200 group-hover:scale-105">
                  <Upload className="h-7 w-7 text-white" />
                </div>
                <p className="font-display text-xl font-bold text-white sm:text-2xl">
                  {isDragging ? 'Release to load your song' : 'Drag & drop your song here'}
                </p>
                <p className="mt-2 max-w-md text-sm text-white/60">
                  Or click to browse MP3, WAV, M4A, OGG, AAC, FLAC, or WebM audio (up to 200 MB).
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <span className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors group-hover:bg-[#8B5CF6]/40">
                    Choose Audio File
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTryDemo();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#c9f9ff] transition-colors hover:border-[#00E5FF]/70 hover:bg-[#00E5FF]/20"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>No file handy? Try Demo Track</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`glass-panel rounded-3xl p-5 transition-all sm:p-6 ${
              isDragging ? 'ring-2 ring-[#00E5FF]' : ''
            }`}
          >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              {/* Album artwork */}
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-[#8B5CF6]/35 via-[#0f1022] to-[#FF2D95]/30 shadow-lg sm:h-28 sm:w-28">
                {song.artworkUrl ? (
                  <img
                    src={song.artworkUrl}
                    alt={`${song.title} artwork`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Music2 className="h-10 w-10 text-white/75" />
                  </div>
                )}
                {song.isDemo && (
                  <span className="absolute left-1.5 top-1.5 rounded-md bg-[#050508]/85 px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold uppercase tracking-wider text-[#00E5FF]">
                    DEMO
                  </span>
                )}
              </div>

              {/* Metadata */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#dfd2ff]">
                    <Disc3 className="h-3 w-3" />
                    Decoded &amp; Ready
                  </span>
                  {estimatedBpm && (
                    <span className="rounded-full bg-[#00E5FF]/15 px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#7ff2ff]">
                      ~{estimatedBpm} BPM
                    </span>
                  )}
                </div>

                <h3 className="font-display mt-2 truncate text-xl font-bold text-white sm:text-2xl">
                  {song.title}
                </h3>
                <p className="truncate text-sm text-white/70">
                  {song.artist}
                  {song.album ? <span className="text-white/40"> · {song.album}</span> : null}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-tabular text-xs text-white/55">
                  <span className="inline-flex items-center gap-1 text-white/80">
                    <Clock className="h-3.5 w-3.5 text-[#00E5FF]" />
                    {formatDurationMs(song.durationMs)}
                  </span>
                  <span>{(song.sampleRate / 1000).toFixed(1)} kHz</span>
                  <span>{song.channels === 1 ? 'Mono' : `${song.channels} ch Stereo`}</span>
                  <span>{formatBytes(song.fileSize)}</span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isDecoding || isDemoLoading}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] disabled:opacity-50 sm:flex-none"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Replace Song</span>
                </button>
                <button
                  type="button"
                  onClick={onClearSong}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-400/20 bg-red-500/[0.08] px-4 py-2.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/[0.18]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
            {isDragging && (
              <div className="mt-4 rounded-xl border border-dashed border-[#00E5FF] bg-[#00E5FF]/10 py-2 text-center text-xs font-semibold text-[#b8f7ff]">
                Drop file to replace current track
              </div>
            )}
          </motion.div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-2xl border border-red-400/35 bg-red-500/[0.1] px-4 py-3.5 text-sm text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-red-400" />
            <div>
              <p className="font-semibold text-red-100">Could not load audio file</p>
              <p className="mt-0.5 text-xs text-red-200/80">{error}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
});
