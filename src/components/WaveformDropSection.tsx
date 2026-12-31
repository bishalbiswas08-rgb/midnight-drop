import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/plugins/regions';
import {
  Play,
  Square,
  Flag,
  ZoomIn,
  ZoomOut,
  Maximize,
  Check,
  Loader2,
  RotateCcw,
  Volume2,
  VolumeX,
  Undo2,
  AudioWaveform,
} from 'lucide-react';
import type { AudioAnalysisResult, BeatDropCandidate, SongMetadata } from '../types/midnight';
import type { ResolvedTheme } from '../hooks/useTheme';
import { audioEngine } from '../services/audioEngine';
import { clamp, formatDurationMs, parseTimestampMs } from '../utils/time';

interface WaveformDropSectionProps {
  song: SongMetadata | null;
  audioBuffer: AudioBuffer | null;
  analysis: AudioAnalysisResult | null;
  isAnalyzing: boolean;
  analysisProgress: number;
  analysisStage: string;
  dropMs: number;
  onChangeDropMs: (ms: number) => void;
  onReanalyze: () => void;
  isArmed: boolean;
  resolvedTheme: ResolvedTheme;
  volume: number;
  muted: boolean;
  onChangeVolume: (v: number) => void;
  onToggleMute: () => void;
  onRequestSong: () => void;
  onTryDemo: () => void;
}

/** Downsample an AudioBuffer into compact peak arrays for instant WaveSurfer rendering. */
function computePeaks(buffer: AudioBuffer, maxSamples = 6000): Float32Array[] {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const len = ch0.length;
  const outLen = Math.min(maxSamples, Math.max(400, Math.floor(buffer.duration * 60)));
  const blockSize = Math.max(1, Math.floor(len / outLen));
  const peaks = new Float32Array(outLen);

  for (let i = 0; i < outLen; i++) {
    const start = i * blockSize;
    const end = Math.min(len, start + blockSize);
    let maxAbs = 0;
    const step = Math.max(1, Math.floor((end - start) / 48));
    for (let j = start; j < end; j += step) {
      const val = Math.max(Math.abs(ch0[j]), Math.abs(ch1[j]));
      if (val > maxAbs) maxAbs = val;
    }
    peaks[i] = maxAbs;
  }
  return [peaks];
}

interface WavePalette {
  base: string;
  progress: string;
  cursor: string;
  windowBg: string;
  drop: string;
  accent: string;
  surface: string;
  text: string;
  border: string;
}

// Deterministic theme palettes avoid child-before-parent useEffect race when toggling themes.
const WAVE_PALETTES: Record<ResolvedTheme, WavePalette> = {
  dark: {
    base: 'rgba(181, 192, 176, 0.38)',
    progress: '#F59E0B',
    cursor: '#F4F5EE',
    windowBg: 'rgba(52, 229, 122, 0.14)',
    drop: '#34E57A',
    accent: '#F59E0B',
    surface: '#1B221B',
    text: '#F4F5EE',
    border: 'rgba(212, 230, 204, 0.24)',
  },
  light: {
    base: 'rgba(139, 117, 96, 0.30)',
    progress: '#4A7447',
    cursor: '#2E241C',
    windowBg: 'rgba(147, 194, 134, 0.28)',
    drop: '#4A7447',
    accent: '#8E603B',
    surface: '#FBF8F1',
    text: '#2E241C',
    border: 'rgba(94, 72, 50, 0.24)',
  },
};

function makeMarkerLabel(
  text: string,
  palette: WavePalette,
  primary = false,
  rowIndex = 0
): HTMLElement {
  const el = document.createElement('div');
  el.textContent = text;
  // Translate vertically (instead of margin-top) so WaveSurfer's region wrapper never collapses stagger offsets.
  const topOffset = primary ? 2 : 26 + rowIndex * 24;
  el.style.cssText = [
    'display:inline-block',
    'width:max-content',
    'max-width:none',
    'line-height:1.2',
    'position:relative',
    `background:${primary ? palette.drop : palette.surface}`,
    `color:${primary ? '#ffffff' : palette.text}`,
    `border:1px solid ${primary ? palette.drop : palette.border}`,
    'font-family:"JetBrains Mono",monospace',
    'font-size:10px',
    'font-weight:600',
    'padding:2px 6px',
    'border-radius:4px',
    'white-space:nowrap',
    `transform:translate(-50%, ${topOffset}px)`,
    'box-shadow:0 2px 8px rgba(0,0,0,0.28)',
    'pointer-events:auto',
    `cursor:${primary ? 'ew-resize' : 'pointer'}`,
    'user-select:none',
  ].join(';');
  return el;
}

export const WaveformDropSection = memo(function WaveformDropSection({
  song,
  audioBuffer,
  analysis,
  isAnalyzing,
  analysisProgress,
  analysisStage,
  dropMs,
  onChangeDropMs,
  onReanalyze,
  isArmed,
  resolvedTheme,
  volume,
  muted,
  onChangeVolume,
  onToggleMute,
  onRequestSong,
  onTryDemo,
}: WaveformDropSectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<ReturnType<typeof RegionsPlugin.create> | null>(null);
  const primaryRegionRef = useRef<Region | null>(null);
  const dropMsRef = useRef(dropMs);
  dropMsRef.current = dropMs;
  const isArmedRef = useRef(isArmed);
  isArmedRef.current = isArmed;
  const onChangeDropMsRef = useRef(onChangeDropMs);
  onChangeDropMsRef.current = onChangeDropMs;
  const prevZoomRef = useRef(0);
  const flashTimeoutRef = useRef<number | null>(null);

  const [zoomPxPerSec, setZoomPxPerSec] = useState(0);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewLabel, setPreviewLabel] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState(() => formatDurationMs(dropMs));
  const [inputError, setInputError] = useState<string | null>(null);
  const [dropFlash, setDropFlash] = useState(false);
  const lastFlashCheckRef = useRef(false);
  const previewEndSecRef = useRef<number | null>(null);
  const previewTargetDropMsRef = useRef<number | null>(null);
  const isScrubbingRef = useRef(false);

  // Gentle quadratic zoom mapping so low values give fine, predictable control
  const MAX_ZOOM_PX = 180;
  const sliderToZoom = (val: number) =>
    val <= 0 ? 0 : Math.max(4, Math.round(Math.pow(val / 100, 1.85) * MAX_ZOOM_PX));
  const zoomToSlider = (px: number) =>
    px <= 0 ? 0 : clamp(Math.round(Math.pow(px / MAX_ZOOM_PX, 1 / 1.85) * 100), 1, 100);
  const zoomSliderValue = zoomToSlider(zoomPxPerSec);

  const handleScrubPreview = (newSec: number, commitAudio: boolean) => {
    const clampedSec = clamp(newSec, 0, durationSec);
    setPlayheadSec(clampedSec);
    if (wsRef.current) {
      wsRef.current.setTime(clampedSec);
    }
    if (zoomPxPerSec > 0 && wsRef.current) {
      wsRef.current.setScrollTime(Math.max(0, clampedSec - 2));
    }
    if (commitAudio && isPlayingPreview && !isArmed) {
      previewEndSecRef.current = null;
      previewTargetDropMsRef.current = dropMs;
      lastFlashCheckRef.current = false;
      setPreviewLabel('Playing');
      audioEngine.playPreview(clampedSec);
    }
  };

  const triggerDropFlash = useCallback((durationMs = 520) => {
    setDropFlash(true);
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    flashTimeoutRef.current = window.setTimeout(() => {
      flashTimeoutRef.current = null;
      setDropFlash(false);
    }, durationMs);
  }, []);

  const resolvedThemeRef = useRef(resolvedTheme);
  resolvedThemeRef.current = resolvedTheme;
  const durationSec = song ? song.durationMs / 1000 : 0;
  const peaks = useMemo(
    () => (audioBuffer ? computePeaks(audioBuffer) : null),
    [audioBuffer]
  );

  useEffect(() => {
    setManualInput(formatDurationMs(dropMs));
    setInputError(null);
  }, [dropMs]);

  // Create / destroy WaveSurfer instance only when audioBuffer changes
  useEffect(() => {
    if (!containerRef.current || !audioBuffer || !peaks) return;

    const palette = WAVE_PALETTES[resolvedThemeRef.current];
    const regions = RegionsPlugin.create();
    const ws = WaveSurfer.create({
      container: containerRef.current,
      height: 152,
      waveColor: palette.base,
      progressColor: palette.progress,
      cursorColor: palette.cursor,
      cursorWidth: 1.5,
      barWidth: 2,
      barGap: 1.5,
      barRadius: 1,
      normalize: true,
      interact: true,
      dragToSeek: false,
      autoScroll: true,
      autoCenter: true,
      minPxPerSec: 0,
      peaks,
      duration: audioBuffer.duration,
      plugins: [regions],
    });

    wsRef.current = ws;
    regionsRef.current = regions;

    ws.on('interaction', (newTimeSec: number) => {
      if (isArmedRef.current) return;
      const ms = clamp(Math.round(newTimeSec * 1000), 0, Math.round(audioBuffer.duration * 1000));
      setPlayheadSec(newTimeSec);
      onChangeDropMsRef.current(ms);
    });

    regions.on('region-update', (region) => {
      if (region.id === 'primary-drop' && !isArmedRef.current) {
        const ms = clamp(Math.round(region.start * 1000), 0, Math.round(audioBuffer.duration * 1000));
        setManualInput(formatDurationMs(ms));
      }
    });

    regions.on('region-updated', (region) => {
      if (region.id === 'primary-drop' && !isArmedRef.current) {
        const ms = clamp(Math.round(region.start * 1000), 0, Math.round(audioBuffer.duration * 1000));
        onChangeDropMsRef.current(ms);
      }
    });

    regions.on('region-clicked', (region, e) => {
      e.stopPropagation();
      if (isArmedRef.current) return;
      if (region.id.startsWith('drop-candidate-')) {
        const ms = clamp(Math.round(region.start * 1000), 0, Math.round(audioBuffer.duration * 1000));
        onChangeDropMsRef.current(ms);
      }
    });

    prevZoomRef.current = 0;
    previewEndSecRef.current = null;
    previewTargetDropMsRef.current = null;
    lastFlashCheckRef.current = false;
    setPreviewLabel(null);
    setIsPlayingPreview(false);
    setZoomPxPerSec(0);
    setPlayheadSec(0);

    // Force WaveSurfer to redraw at the new width when viewport resizes live (e.g. mobile <-> desktop).
    let resizeRaf = 0;
    let lastWidth = containerRef.current.clientWidth;
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const nextWidth = Math.round(entries[0]?.contentRect.width ?? 0);
            if (!nextWidth || nextWidth === lastWidth) return;
            lastWidth = nextWidth;
            cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => {
              try {
                ws.setOptions({ width: nextWidth });
                if (prevZoomRef.current === 0) {
                  ws.zoom(0);
                }
              } catch {
                // Safe ignore during teardown
              }
            });
          })
        : null;
    ro?.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(resizeRaf);
      ro?.disconnect();
      primaryRegionRef.current = null;
      regionsRef.current = null;
      wsRef.current = null;
      ws.destroy();
    };
  }, [audioBuffer, peaks]);

  // Re-color WaveSurfer live when theme changes (no destroy / no scroll reset)
  useEffect(() => {
    if (!wsRef.current) return;
    const palette = WAVE_PALETTES[resolvedTheme];
    wsRef.current.setOptions({
      waveColor: palette.base,
      progressColor: palette.progress,
      cursorColor: palette.cursor,
    });
  }, [resolvedTheme]);

  // Keep candidate & primary drop markers synchronized
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !audioBuffer) return;

    const palette = WAVE_PALETTES[resolvedTheme];
    regions.clearRegions();
    primaryRegionRef.current = null;

    const dropSec = clamp(dropMs / 1000, 0, audioBuffer.duration);
    const previewStart = Math.max(0, dropSec - 10);
    if (dropSec - previewStart > 0.25) {
      regions.addRegion({
        id: 'preview-window',
        start: previewStart,
        end: dropSec,
        drag: false,
        resize: false,
        color: palette.windowBg,
        avoidOverlapping: false,
      });
    }

    if (analysis?.candidates) {
      let rowIndex = 0;
      analysis.candidates.forEach((cand) => {
        const cSec = clamp(cand.timestampMs / 1000, 0, audioBuffer.duration);
        if (Math.abs(cand.timestampMs - dropMs) < 350) return;
        regions.addRegion({
          id: cand.id,
          start: cSec,
          drag: false,
          resize: false,
          color: palette.accent,
          content: makeMarkerLabel(
            `#${cand.rank} ${formatDurationMs(cand.timestampMs)}`,
            palette,
            false,
            rowIndex
          ),
          avoidOverlapping: true,
        });
        rowIndex += 1;
      });
    }

    const primary = regions.addRegion({
      id: 'primary-drop',
      start: dropSec,
      drag: !isArmed,
      resize: false,
      color: palette.drop,
      content: makeMarkerLabel(`DROP ${formatDurationMs(dropMs)}`, palette, true),
      avoidOverlapping: false,
    });
    primaryRegionRef.current = primary;
  }, [analysis, audioBuffer, dropMs, isArmed, resolvedTheme]);

  // Apply zoom without snapping scroll position while editing dropMs
  useEffect(() => {
    if (!wsRef.current || !audioBuffer) return;
    try {
      wsRef.current.zoom(zoomPxPerSec);
      if (prevZoomRef.current === 0 && zoomPxPerSec > 0) {
        wsRef.current.setScrollTime(Math.max(0, dropMsRef.current / 1000 - 4));
      }
      prevZoomRef.current = zoomPxPerSec;
    } catch {
      // Safe fallback
    }
  }, [zoomPxPerSec, audioBuffer]);

  // Track playhead only while preview is actively playing
  useEffect(() => {
    if (!isPlayingPreview) return;
    let rafId = 0;

    const tick = () => {
      if (!audioEngine.isPreviewPlaying()) {
        setIsPlayingPreview(false);
        setPreviewLabel(null);
        previewEndSecRef.current = null;
        previewTargetDropMsRef.current = null;
        lastFlashCheckRef.current = false;
        return;
      }

      const pos = audioEngine.getPreviewPositionSec();
      if (!isScrubbingRef.current) {
        setPlayheadSec(pos);
        if (wsRef.current) {
          wsRef.current.setTime(clamp(pos, 0, durationSec));
        }
      }

      const targetMs = previewTargetDropMsRef.current ?? dropMsRef.current;
      const distMs = targetMs - pos * 1000;
      const crossingNow = distMs <= 120 && distMs >= -450;
      if (crossingNow && !lastFlashCheckRef.current) {
        triggerDropFlash(520);
      }
      lastFlashCheckRef.current = crossingNow;

      if (previewEndSecRef.current !== null && pos >= previewEndSecRef.current) {
        audioEngine.stopPreview();
        previewEndSecRef.current = null;
        previewTargetDropMsRef.current = null;
        lastFlashCheckRef.current = false;
        setPreviewLabel(null);
        setIsPlayingPreview(false);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingPreview, durationSec, triggerDropFlash]);

  useEffect(() => {
    return () => {
      audioEngine.stopPreview();
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isArmed && isPlayingPreview) {
      audioEngine.stopPreview();
      previewEndSecRef.current = null;
      previewTargetDropMsRef.current = null;
      setPreviewLabel(null);
      setIsPlayingPreview(false);
    }
  }, [isArmed, isPlayingPreview]);

  const handleStop = useCallback(() => {
    audioEngine.stopPreview();
    previewEndSecRef.current = null;
    previewTargetDropMsRef.current = null;
    lastFlashCheckRef.current = false;
    setPreviewLabel(null);
    setIsPlayingPreview(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!song || isArmed) return;
    if (isPlayingPreview) {
      handleStop();
      return;
    }
    const startSec = playheadSec >= durationSec - 0.2 ? 0 : playheadSec;
    previewEndSecRef.current = null;
    previewTargetDropMsRef.current = dropMs;
    lastFlashCheckRef.current = false;
    setPreviewLabel('Playing');
    audioEngine.playPreview(startSec);
    setIsPlayingPreview(true);
  }, [song, isArmed, isPlayingPreview, handleStop, playheadSec, durationSec, dropMs]);

  useEffect(() => {
    if (!song || isArmed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [song, isArmed, handleTogglePlay]);

  const handlePreviewDrop = (targetMs: number, label: string, leadSec = 10, tailSec = 7) => {
    if (!song || isArmed) return;
    const startSec = Math.max(0, targetMs / 1000 - leadSec);
    const totalDur = Math.min(durationSec - startSec, targetMs / 1000 - startSec + tailSec);
    previewTargetDropMsRef.current = targetMs;
    previewEndSecRef.current = startSec + totalDur;
    lastFlashCheckRef.current = false;
    setPreviewLabel(label);
    setPlayheadSec(startSec);
    audioEngine.playPreview(startSec, totalDur);
    setIsPlayingPreview(true);
    if (wsRef.current && zoomPxPerSec > 0) {
      wsRef.current.setScrollTime(Math.max(0, startSec - 1));
    }
  };

  const handleMarkMoment = () => {
    if (!song || isArmed) return;
    const currentSec = audioEngine.isPreviewPlaying()
      ? audioEngine.getPreviewPositionSec()
      : playheadSec;
    onChangeDropMs(clamp(Math.round(currentSec * 1000), 0, song.durationMs));
    triggerDropFlash(360);
  };

  const handleNudge = (deltaMs: number) => {
    if (!song || isArmed) return;
    onChangeDropMs(clamp(dropMs + deltaMs, 0, song.durationMs));
  };

  const handleManualSubmit = () => {
    if (!song) return;
    const parsed = parseTimestampMs(manualInput);
    if (parsed === null) {
      setInputError('Use MM:SS.mmm (e.g. 01:23.500)');
      return;
    }
    setInputError(null);
    onChangeDropMs(clamp(parsed, 0, song.durationMs));
  };

  const handleResetToPrimary = () => {
    if (!analysis?.candidates.length || isArmed) return;
    onChangeDropMs(analysis.candidates[0].timestampMs);
  };

  const previewTimeRemainingToDrop =
    isPlayingPreview && previewTargetDropMsRef.current !== null
      ? previewTargetDropMsRef.current - playheadSec * 1000
      : null;

  const topCandidate = analysis?.candidates[0] ?? null;
  const canResetToPrimary = Boolean(
    topCandidate && Math.abs(topCandidate.timestampMs - dropMs) > 5 && !isArmed
  );

  return (
    <section id="step-drop" className="scroll-mt-24 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker">02 — Analysis &amp; Cue Point</p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-[-0.025em] text-[var(--md-text)] sm:text-[1.75rem]">
              Pinpoint the musical moment
            </h2>
          </div>

          {song && (
            <div className="flex items-center gap-2">
              {canResetToPrimary && (
                <button
                  type="button"
                  onClick={handleResetToPrimary}
                  className="md-btn md-btn-ghost h-8 px-3 text-xs"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Reset to #1</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReanalyze}
                disabled={isAnalyzing || isArmed}
                className="md-btn md-btn-secondary h-8 px-3 text-xs"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                <span>Re-analyze</span>
              </button>
            </div>
          )}
        </div>

        {!song || !audioBuffer ? (
          <div className="md-panel flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface-well)] text-[var(--md-text-muted)]">
              <AudioWaveform className="h-5 w-5" />
            </div>
            <p className="font-display text-base font-semibold text-[var(--md-text)]">
              Mastering timeline unlocks once a track is loaded
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--md-text-secondary)]">
              A 1024-point Hann-windowed FFT scans bass surges, buildup tension, pre-drop breaks,
              and onset transients to surface the top three moments directly on the waveform.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={onRequestSong} className="md-btn md-btn-primary h-9 px-4 text-xs">
                Choose a song
              </button>
              <button type="button" onClick={onTryDemo} className="md-btn md-btn-secondary h-9 px-4 text-xs">
                Load demo track
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Master Waveform Console */}
            <div
              className={`md-panel overflow-hidden transition-colors ${
                dropFlash ? 'border-[var(--md-drop)]' : ''
              }`}
            >
              {/* Transport toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-border)] bg-[var(--md-surface-well)] px-4 py-2.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isArmed}
                    onClick={handleTogglePlay}
                    className="md-btn md-btn-primary h-8 px-3.5 text-xs"
                  >
                    {isPlayingPreview ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isArmed}
                    onClick={() => handlePreviewDrop(dropMs, 'Drop Preview (−10s)', 10, 7)}
                    className="md-btn h-8 border border-[var(--md-drop-border)] bg-[var(--md-drop-soft)] px-3 text-xs text-[var(--md-drop)] hover:opacity-90"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Preview −10s</span>
                  </button>

                  <button
                    type="button"
                    disabled={isArmed}
                    onClick={handleMarkMoment}
                    className="md-btn md-btn-secondary h-8 px-3 text-xs"
                  >
                    <Flag className="h-3.5 w-3.5 text-[var(--md-accent)]" />
                    <span>Mark here</span>
                  </button>

                  <span className="ml-1 hidden font-mono-tabular text-[11px] text-[var(--md-text-muted)] sm:inline">
                    Playhead{' '}
                    <strong className="text-[var(--md-text)]">
                      {formatDurationMs(playheadSec * 1000)}
                    </strong>
                  </span>
                </div>

                {/* Compact output volume + zoom controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 border-r border-[var(--md-border)] pr-2">
                    <button
                      type="button"
                      onClick={onToggleMute}
                      className="md-btn md-btn-ghost h-8 w-8 px-0"
                      aria-label={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                      title={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="h-3.5 w-3.5 text-[var(--md-error)]" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[var(--md-drop)]" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={muted ? 0 : volume}
                      onChange={(e) => onChangeVolume(Number(e.target.value))}
                      className="studio-range w-16 sm:w-20"
                      aria-label="Preview volume"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomPxPerSec((z) =>
                        z <= 8 ? 0 : z <= 40 ? Math.max(0, z - 8) : Math.max(0, z - 15)
                      )
                    }
                    className="md-btn md-btn-ghost h-8 w-8 px-0"
                    aria-label="Zoom out waveform"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={zoomSliderValue}
                    onChange={(e) => setZoomPxPerSec(sliderToZoom(Number(e.target.value)))}
                    className="studio-range w-20 sm:w-28"
                    aria-label="Waveform zoom level"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setZoomPxPerSec((z) =>
                        z < 40
                          ? Math.min(MAX_ZOOM_PX, z + 8)
                          : Math.min(MAX_ZOOM_PX, z + 15)
                      )
                    }
                    className="md-btn md-btn-ghost h-8 w-8 px-0"
                    aria-label="Zoom in waveform"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPxPerSec(0)}
                    className="md-btn md-btn-secondary h-8 px-2 text-[10px] font-mono-tabular uppercase"
                    title="Fit full track"
                    aria-label="Fit entire waveform"
                  >
                    <Maximize className="h-3 w-3" />
                    <span className="hidden sm:inline">Fit</span>
                  </button>
                  </div>
                </div>
              </div>

              {(muted || volume === 0) && (
                <div className="flex items-center justify-between gap-2 border-b border-[var(--md-warning-border)] bg-[var(--md-warning-soft)] px-4 py-2 text-xs text-[var(--md-warning)] sm:px-5">
                  <span>Audio output is muted (0%). Unmute to hear playback.</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (muted) onToggleMute();
                      if (volume === 0) onChangeVolume(0.85);
                    }}
                    className="md-btn md-btn-secondary h-7 px-2.5 text-[11px]"
                  >
                    Unmute
                  </button>
                </div>
              )}

              {/* Active preview status strip */}
              {isPlayingPreview && previewTimeRemainingToDrop !== null && (
                <div className="flex items-center justify-between border-b border-[var(--md-border)] bg-[var(--md-accent-soft)] px-4 py-2 font-mono-tabular text-[11px] sm:px-5">
                  <span className="text-[var(--md-text)]">
                    {previewLabel ?? 'Preview'} · {formatDurationMs(playheadSec * 1000)}
                  </span>
                  <span
                    className={`font-semibold ${
                      previewTimeRemainingToDrop <= 0
                        ? 'text-[var(--md-drop)]'
                        : 'text-[var(--md-accent)]'
                    }`}
                  >
                    {previewTimeRemainingToDrop > 0
                      ? `Drop in ${(previewTimeRemainingToDrop / 1000).toFixed(2)}s`
                      : 'CUE POINT HIT'}
                  </span>
                </div>
              )}

              {/* WaveSurfer canvas */}
              <div className="wavesurfer-host bg-[var(--md-surface-well)] px-3 py-5 sm:px-5">
                <div ref={containerRef} className="w-full" />
                {isArmed && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[var(--md-backdrop)] backdrop-blur-[2px]">
                    <span className="rounded-[6px] border border-[var(--md-drop-border)] bg-[var(--md-surface)] px-4 py-2 text-xs font-semibold text-[var(--md-text)]">
                      Cue point locked while armed — disarm to edit
                    </span>
                  </div>
                )}
              </div>

              {/* Playback Scrubber / Seek Slider */}
              <div className="flex items-center gap-3 border-t border-[var(--md-border)] bg-[var(--md-surface)] px-4 py-3 sm:px-5">
                <span className="font-mono-tabular w-[68px] shrink-0 text-[11px] font-semibold text-[var(--md-text)]">
                  {formatDurationMs(playheadSec * 1000, false)}
                </span>
                <div className="relative flex flex-1 items-center">
                  {/* Drop cue position notch on scrubber track */}
                  {durationSec > 0 && (
                    <span
                      className="pointer-events-none absolute top-1/2 z-20 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--md-drop)]"
                      style={{
                        left: `${clamp((dropMs / 1000 / durationSec) * 100, 0, 100)}%`,
                      }}
                      title={`Midnight Drop cue at ${formatDurationMs(dropMs)}`}
                      aria-hidden="true"
                    />
                  )}
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.1, durationSec)}
                    step={0.05}
                    disabled={isArmed}
                    value={clamp(playheadSec, 0, Math.max(0.1, durationSec))}
                    onPointerDown={() => {
                      isScrubbingRef.current = true;
                    }}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      handleScrubPreview(val, !isScrubbingRef.current);
                    }}
                    onPointerUp={(e) => {
                      isScrubbingRef.current = false;
                      handleScrubPreview(Number(e.currentTarget.value), true);
                    }}
                    onPointerCancel={() => {
                      isScrubbingRef.current = false;
                    }}
                    aria-label="Playback position scrubber"
                    className="studio-range relative z-10 w-full"
                    style={{
                      background:
                        durationSec > 0
                          ? `linear-gradient(to right, var(--md-accent) ${clamp(
                              (playheadSec / durationSec) * 100,
                              0,
                              100
                            )}%, var(--md-border-strong) ${clamp(
                              (playheadSec / durationSec) * 100,
                              0,
                              100
                            )}%)`
                          : undefined,
                    }}
                  />
                </div>
                <span className="font-mono-tabular w-[68px] shrink-0 text-right text-[11px] text-[var(--md-text-muted)]">
                  {formatDurationMs(song.durationMs, false)}
                </span>
              </div>

              {/* Waveform footer legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--md-border)] px-4 py-2 font-mono-tabular text-[10px] text-[var(--md-text-muted)] sm:px-5">
                <span>Scrub slider to seek · Click waveform or drag DROP marker to set cue · Space plays/stops</span>
                <span>
                  Zoom: {zoomPxPerSec === 0 ? 'Fit' : `${zoomPxPerSec} px/s`} · Track:{' '}
                  {formatDurationMs(song.durationMs)}
                </span>
              </div>

              {/* Precision Adjustment Deck */}
              <div className="grid grid-cols-1 gap-4 border-t border-[var(--md-border)] p-4 sm:p-5 lg:grid-cols-[1fr_auto] lg:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label
                      htmlFor="manual-drop-input"
                      className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--md-text-secondary)]"
                    >
                      Cue Timestamp
                    </label>
                    <input
                      id="manual-drop-input"
                      type="text"
                      disabled={isArmed}
                      value={manualInput}
                      aria-invalid={Boolean(inputError)}
                      aria-describedby={inputError ? 'manual-drop-error' : 'precision-note'}
                      onChange={(e) => {
                        setManualInput(e.target.value);
                        setInputError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleManualSubmit();
                      }}
                      onBlur={handleManualSubmit}
                      placeholder="00:48.000"
                      className="md-input font-mono-tabular h-9 w-32 px-3 text-sm font-semibold text-[var(--md-drop)]"
                    />
                    <button
                      type="button"
                      disabled={isArmed}
                      onClick={handleManualSubmit}
                      className="md-btn md-btn-secondary h-9 px-3 text-xs"
                    >
                      Apply
                    </button>
                    {inputError && (
                      <span
                        id="manual-drop-error"
                        role="alert"
                        className="text-xs font-medium text-[var(--md-error)]"
                      >
                        {inputError}
                      </span>
                    )}
                  </div>
                  <p id="precision-note" className="text-[11px] text-[var(--md-text-muted)]">
                    Editor adjustment resolution is ±10 ms; actual acoustic output timing depends on speaker &amp; Bluetooth latency.
                  </p>
                </div>

                {/* Tactile nudge matrix */}
                <div
                  className="grid grid-cols-6 gap-1 sm:flex sm:flex-wrap"
                  role="group"
                  aria-label="Fine-tune drop timestamp"
                >
                  {[-1000, -100, -10, 10, 100, 1000].map((delta) => {
                    const label =
                      Math.abs(delta) >= 1000
                        ? `${delta > 0 ? '+' : '−'}1s`
                        : `${delta > 0 ? '+' : '−'}${Math.abs(delta)}ms`;
                    return (
                      <button
                        key={delta}
                        type="button"
                        disabled={isArmed}
                        onClick={() => handleNudge(delta)}
                        className="md-btn md-btn-secondary font-mono-tabular h-9 px-2 text-[11px] font-medium sm:px-3"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Candidate Selector Strip */}
            <div className="md-panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--md-border)] px-4 py-3 sm:px-5">
                <h3 className="font-display text-sm font-bold text-[var(--md-text)]">
                  Detected Beat-Drop Candidates
                </h3>
                {analysis && !isAnalyzing && (
                  <span className="font-mono-tabular text-[11px] text-[var(--md-text-muted)]">
                    FFT analyzed in {analysis.analysisDurationMs} ms ·{' '}
                    {analysis.estimatedBpm ? `~${analysis.estimatedBpm} BPM` : 'Free tempo'}
                  </span>
                )}
              </div>

              {isAnalyzing ? (
                <div className="p-5">
                  <div className="flex items-center gap-2.5 text-xs">
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--md-accent)]" />
                    <span className="font-medium text-[var(--md-text)]">{analysisStage}</span>
                    <span className="font-mono-tabular ml-auto font-semibold text-[var(--md-accent)]">
                      {analysisProgress}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Beat drop analysis progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={analysisProgress}
                    className="mt-3 h-1.5 overflow-hidden rounded-[2px] bg-[var(--md-border)]"
                  >
                    <div
                      className="h-full bg-[var(--md-accent)] transition-all duration-150"
                      style={{ width: `${analysisProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 divide-y divide-[var(--md-border)] md:divide-x md:divide-y-0 ${
                    (analysis?.candidates?.length ?? 0) === 1
                      ? 'md:grid-cols-1'
                      : (analysis?.candidates?.length ?? 0) === 2
                        ? 'md:grid-cols-2'
                        : 'md:grid-cols-3'
                  }`}
                >
                  {(analysis?.candidates ?? []).map((cand: BeatDropCandidate) => {
                    const isSelected = Math.abs(cand.timestampMs - dropMs) <= 150;
                    return (
                      <div
                        key={cand.id}
                        className={`relative flex flex-col justify-between p-4 transition-colors sm:p-5 ${
                          isSelected ? 'bg-[var(--md-drop-soft)]' : 'bg-transparent'
                        }`}
                      >
                        {isSelected && (
                          <span
                            className="absolute inset-x-0 top-0 h-0.5 bg-[var(--md-drop)]"
                            aria-hidden="true"
                          />
                        )}
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--md-text-muted)]">
                                #{cand.rank} · {cand.confidence}% match
                              </span>
                              <p className="font-display mt-0.5 text-sm font-bold text-[var(--md-text)]">
                                {cand.label}
                              </p>
                            </div>
                            <span
                              className={`font-mono-tabular text-sm font-bold ${
                                isSelected ? 'text-[var(--md-drop)]' : 'text-[var(--md-text)]'
                              }`}
                            >
                              {formatDurationMs(cand.timestampMs)}
                            </span>
                          </div>

                          {/* Honest confidence bar */}
                          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-[1px] bg-[var(--md-border)]">
                            <div
                              className={`h-full ${
                                isSelected ? 'bg-[var(--md-drop)]' : 'bg-[var(--md-accent)]'
                              }`}
                              style={{ width: `${cand.confidence}%` }}
                            />
                          </div>

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {cand.reasons.map((r) => (
                              <span
                                key={r}
                                className="rounded-[4px] border border-[var(--md-border)] bg-[var(--md-surface-well)] px-1.5 py-0.5 text-[10px] text-[var(--md-text-secondary)]"
                              >
                                {r}
                              </span>
                            ))}
                          </div>

                          <div className="mt-3 flex gap-4 font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                            <span>
                              Bass <strong className="text-[var(--md-text)]">+{cand.metrics.bassJumpPct}%</strong>
                            </span>
                            <span>
                              Buildup <strong className="text-[var(--md-text)]">{cand.metrics.buildupStrength}/100</strong>
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            disabled={isArmed}
                            onClick={() => handlePreviewDrop(cand.timestampMs, `Candidate #${cand.rank}`, 6, 5)}
                            className="md-btn md-btn-secondary h-8 flex-1 text-xs"
                          >
                            <Play className="h-3 w-3" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            disabled={isArmed}
                            aria-pressed={isSelected}
                            onClick={() => onChangeDropMs(cand.timestampMs)}
                            className={`md-btn h-8 flex-1 text-xs ${
                              isSelected ? 'md-btn-drop' : 'md-btn-primary'
                            }`}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                            <span>{isSelected ? 'Selected' : 'Select'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
});
