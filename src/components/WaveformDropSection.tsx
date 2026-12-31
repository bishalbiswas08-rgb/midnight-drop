import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/plugins/regions';
import {
  Play,
  Square,
  Sparkles,
  Flag,
  ZoomIn,
  ZoomOut,
  Maximize,
  Target,
  Check,
  Loader2,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { AudioAnalysisResult, BeatDropCandidate, SongMetadata } from '../types/midnight';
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
  onRequestSong: () => void;
  onTryDemo: () => void;
}

/** Downsample an AudioBuffer into compact peak arrays so WaveSurfer renders instantaneously. */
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

function makeMarkerLabel(text: string, color: string, primary = false): HTMLElement {
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = [
    `background:${primary ? 'rgba(255,45,149,0.92)' : 'rgba(5,5,12,0.88)'}`,
    `color:${primary ? '#ffffff' : color}`,
    `border:1px solid ${color}`,
    'font-family:"JetBrains Mono",monospace',
    'font-size:10px',
    'font-weight:700',
    'padding:2px 6px',
    'border-radius:999px',
    'white-space:nowrap',
    'transform:translateX(-50%)',
    'box-shadow:0 0 12px rgba(0,0,0,0.6)',
    'pointer-events:auto',
    'cursor:ew-resize',
    `margin-top:${primary ? '2px' : '24px'}`,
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
  onRequestSong,
  onTryDemo,
}: WaveformDropSectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<ReturnType<typeof RegionsPlugin.create> | null>(null);
  const primaryRegionRef = useRef<Region | null>(null);
  const isDraggingRef = useRef(false);
  const dropMsRef = useRef(dropMs);
  dropMsRef.current = dropMs;
  const isArmedRef = useRef(isArmed);
  isArmedRef.current = isArmed;
  const onChangeDropMsRef = useRef(onChangeDropMs);
  onChangeDropMsRef.current = onChangeDropMs;
  const prevZoomRef = useRef(0);
  const flashTimeoutRef = useRef<number | null>(null);

  const [zoomPxPerSec, setZoomPxPerSec] = useState(0); // 0 = fit full song
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewLabel, setPreviewLabel] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState(() => formatDurationMs(dropMs));
  const [inputError, setInputError] = useState<string | null>(null);
  const [dropFlash, setDropFlash] = useState(false);
  const lastFlashCheckRef = useRef(false);
  const previewEndSecRef = useRef<number | null>(null);
  const previewTargetDropMsRef = useRef<number | null>(null);

  const triggerDropFlash = useCallback((durationMs = 650) => {
    setDropFlash(true);
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    flashTimeoutRef.current = window.setTimeout(() => {
      flashTimeoutRef.current = null;
      setDropFlash(false);
    }, durationMs);
  }, []);

  const durationSec = song ? song.durationMs / 1000 : 0;
  const peaks = useMemo(
    () => (audioBuffer ? computePeaks(audioBuffer) : null),
    [audioBuffer]
  );

  // Sync manual input field whenever dropMs changes externally (unless user is typing error)
  useEffect(() => {
    setManualInput(formatDurationMs(dropMs));
    setInputError(null);
  }, [dropMs]);

  // Initialize / tear down WaveSurfer when audioBuffer changes
  useEffect(() => {
    if (!containerRef.current || !audioBuffer || !peaks) return;

    const regions = RegionsPlugin.create();
    const ws = WaveSurfer.create({
      container: containerRef.current,
      height: 156,
      waveColor: 'rgba(139, 92, 246, 0.55)',
      progressColor: '#00E5FF',
      cursorColor: '#FFFFFF',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 1.5,
      barRadius: 2,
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

    // Clicking anywhere on waveform places the midnight drop marker (unless armed)
    ws.on('interaction', (newTimeSec: number) => {
      if (isArmedRef.current) return;
      const ms = clamp(Math.round(newTimeSec * 1000), 0, Math.round(audioBuffer.duration * 1000));
      setPlayheadSec(newTimeSec);
      onChangeDropMsRef.current(ms);
    });

    // Live dragging of primary drop marker
    regions.on('region-update', (region) => {
      if (region.id === 'primary-drop' && !isArmedRef.current) {
        isDraggingRef.current = true;
        const ms = clamp(Math.round(region.start * 1000), 0, Math.round(audioBuffer.duration * 1000));
        setManualInput(formatDurationMs(ms));
      }
    });

    regions.on('region-updated', (region) => {
      if (region.id === 'primary-drop' && !isArmedRef.current) {
        isDraggingRef.current = false;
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

    return () => {
      primaryRegionRef.current = null;
      regionsRef.current = null;
      wsRef.current = null;
      ws.destroy();
    };
  }, [audioBuffer, peaks]);

  // Keep suggestion & primary drop markers synchronized on WaveSurfer
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !audioBuffer) return;

    regions.clearRegions();
    primaryRegionRef.current = null;

    // Add pre-drop 10s preview window shading
    const dropSec = clamp(dropMs / 1000, 0, audioBuffer.duration);
    const previewStart = Math.max(0, dropSec - 10);
    if (dropSec - previewStart > 0.25) {
      regions.addRegion({
        id: 'preview-window',
        start: previewStart,
        end: dropSec,
        drag: false,
        resize: false,
        color: 'rgba(0, 229, 255, 0.11)',
        avoidOverlapping: false,
      });
    }

    // Add auto-detected candidate markers (non-draggable chips)
    if (analysis?.candidates) {
      analysis.candidates.forEach((cand) => {
        const cSec = clamp(cand.timestampMs / 1000, 0, audioBuffer.duration);
        const nearPrimary = Math.abs(cand.timestampMs - dropMs) < 350;
        if (nearPrimary) return;
        const color = cand.rank === 1 ? '#00E5FF' : cand.rank === 2 ? '#8B5CF6' : '#c084fc';
        regions.addRegion({
          id: cand.id,
          start: cSec,
          drag: false,
          resize: false,
          color,
          content: makeMarkerLabel(`#${cand.rank} ${formatDurationMs(cand.timestampMs)}`, color, false),
          avoidOverlapping: true,
        });
      });
    }

    // Primary draggable midnight drop marker
    const primary = regions.addRegion({
      id: 'primary-drop',
      start: dropSec,
      drag: !isArmed,
      resize: false,
      color: '#FF2D95',
      content: makeMarkerLabel(`DROP ${formatDurationMs(dropMs)}`, '#FF2D95', true),
      avoidOverlapping: false,
    });
    primaryRegionRef.current = primary;
  }, [analysis, audioBuffer, dropMs, isArmed]);

  // Apply zoom updates without hijacking scroll position while nudging/editing dropMs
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

  // Track audioEngine preview playhead only while preview playback is active
  useEffect(() => {
    if (!isPlayingPreview) return;
    let rafId = 0;

    const tick = () => {
      const playing = audioEngine.isPreviewPlaying();
      if (!playing) {
        setIsPlayingPreview(false);
        setPreviewLabel(null);
        previewEndSecRef.current = null;
        previewTargetDropMsRef.current = null;
        lastFlashCheckRef.current = false;
        return;
      }

      const pos = audioEngine.getPreviewPositionSec();
      setPlayheadSec(pos);
      if (wsRef.current) {
        wsRef.current.setTime(clamp(pos, 0, durationSec));
      }

      // Flash right as preview crosses the target drop timestamp
      const targetMs = previewTargetDropMsRef.current ?? dropMsRef.current;
      const distMs = targetMs - pos * 1000;
      const crossingNow = distMs <= 120 && distMs >= -450;
      if (crossingNow && !lastFlashCheckRef.current) {
        triggerDropFlash(650);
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

  // Stop preview and clear flash timer on unmount
  useEffect(() => {
    return () => {
      audioEngine.stopPreview();
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current);
      }
    };
  }, []);

  // Stop preview automatically when armed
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

  // Space hotkey to toggle preview playback when focus is outside form/interactive elements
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
    const ms = clamp(Math.round(currentSec * 1000), 0, song.durationMs);
    onChangeDropMs(ms);
    triggerDropFlash(380);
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

  const handleSelectCandidate = (cand: BeatDropCandidate) => {
    if (isArmed) return;
    onChangeDropMs(cand.timestampMs);
  };

  const previewTimeRemainingToDrop =
    isPlayingPreview && previewTargetDropMsRef.current !== null
      ? previewTargetDropMsRef.current - playheadSec * 1000
      : null;

  return (
    <section id="step-drop" className="scroll-mt-32 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em] text-[#FF2D95]">
              Step 2 — Find Your Perfect Drop
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Auto-detect or dial in to the millisecond
            </h2>
          </div>

          {song && (
            <button
              type="button"
              onClick={onReanalyze}
              disabled={isAnalyzing || isArmed}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>Re-analyze Drops</span>
            </button>
          )}
        </div>

        {!song || !audioBuffer ? (
          <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
            <Sparkles className="mb-3 h-9 w-9 text-[#8B5CF6]/70" />
            <p className="font-display text-lg font-bold text-white">
              Waveform editor unlocks once a song is loaded
            </p>
            <p className="mt-1.5 max-w-md text-xs text-white/55">
              We&apos;ll automatically scan bass intensity, spectral flux, and musical buildups to
              suggest the top 3 beat drops on an interactive zoomable waveform.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={onRequestSong}
                className="rounded-xl bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9d74ff]"
              >
                Upload a Song
              </button>
              <button
                type="button"
                onClick={onTryDemo}
                className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#c5f8ff] hover:bg-[#00E5FF]/20"
              >
                Load Demo Track
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Automatic Beat Drop Suggestions */}
            <div className="glass-panel rounded-3xl p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4.5 w-4.5 text-[#00E5FF]" />
                  <h3 className="font-display text-base font-bold text-white">
                    Top 3 Suggested Beat Drops
                  </h3>
                </div>
                {analysis && !isAnalyzing && (
                  <span className="font-mono-tabular text-[11px] text-white/45">
                    Analyzed in {analysis.analysisDurationMs} ms ·{' '}
                    {analysis.estimatedBpm ? `~${analysis.estimatedBpm} BPM` : 'Free tempo'}
                  </span>
                )}
              </div>

              {isAnalyzing ? (
                <div className="rounded-2xl border border-[#8B5CF6]/25 bg-[#8B5CF6]/[0.06] p-6">
                  <div className="flex items-center gap-3">
                    <Loader2 className="h-5 w-5 animate-spin text-[#00E5FF]" />
                    <span className="text-sm font-medium text-white">{analysisStage}</span>
                    <span className="font-mono-tabular ml-auto text-xs font-bold text-[#00E5FF]">
                      {analysisProgress}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Beat drop analysis progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={analysisProgress}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] via-[#8B5CF6] to-[#FF2D95] transition-all duration-150"
                      style={{ width: `${analysisProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(analysis?.candidates ?? []).map((cand) => {
                    const isSelected = Math.abs(cand.timestampMs - dropMs) <= 150;
                    return (
                      <div
                        key={cand.id}
                        className={`relative flex flex-col rounded-2xl border p-4 transition-all ${
                          isSelected
                            ? 'border-[#FF2D95]/75 bg-[#FF2D95]/[0.1] shadow-[0_0_28px_rgba(255,45,149,0.2)]'
                            : 'border-white/[0.08] bg-white/[0.025] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-white/80">
                              #{cand.rank} · {cand.confidence}% match
                            </span>
                            <p className="font-display mt-1.5 text-sm font-bold text-white">
                              {cand.label}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-base font-bold text-[#00E5FF]">
                            {formatDurationMs(cand.timestampMs)}
                          </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {cand.reasons.map((r) => (
                            <span
                              key={r}
                              className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-white/65"
                            >
                              {r}
                            </span>
                          ))}
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/[0.07] pt-2.5 font-mono-tabular text-[10px] text-white/55">
                          <div>
                            Bass jump: <span className="text-white">+{cand.metrics.bassJumpPct}%</span>
                          </div>
                          <div>
                            Buildup: <span className="text-white">{cand.metrics.buildupStrength}/100</span>
                          </div>
                        </div>

                        <div className="mt-3.5 flex gap-2">
                          <button
                            type="button"
                            disabled={isArmed}
                            onClick={() => handlePreviewDrop(cand.timestampMs, `Drop #${cand.rank}`, 6, 5)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 py-2 text-[11px] font-semibold text-[#c5f8ff] transition-colors hover:bg-[#00E5FF]/20 disabled:opacity-40"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            Preview
                          </button>
                          <button
                            type="button"
                            disabled={isArmed}
                            aria-pressed={isSelected}
                            onClick={() => handleSelectCandidate(cand)}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold transition-colors disabled:opacity-40 ${
                              isSelected
                                ? 'bg-[#FF2D95] text-white'
                                : 'bg-white/10 text-white hover:bg-[#8B5CF6]/60'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {isSelected ? 'Selected' : 'Use Drop'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Interactive Zoomable Waveform & Fine-Tuning */}
            <div
              className={`glass-panel overflow-hidden rounded-3xl p-5 transition-all sm:p-6 ${
                dropFlash
                  ? 'border-[#FF2D95]/85 shadow-[0_0_50px_rgba(255,45,149,0.45)]'
                  : ''
              }`}
            >
              {/* Waveform toolbar */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isArmed}
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#050508] transition-transform hover:scale-[1.02] disabled:opacity-40"
                  >
                    {isPlayingPreview ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isArmed}
                    onClick={() => handlePreviewDrop(dropMs, 'Drop Preview (-10s)', 10, 7)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF2D95]/45 bg-[#FF2D95]/15 px-3.5 py-2 text-xs font-semibold text-[#ffd1e8] transition-colors hover:bg-[#FF2D95]/28 disabled:opacity-40"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Preview (-10s)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isArmed}
                    onClick={handleMarkMoment}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3.5 py-2 text-xs font-semibold text-[#c5f8ff] transition-colors hover:bg-[#00E5FF]/24 disabled:opacity-40"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Mark This Moment</span>
                  </button>
                </div>

                {/* Zoom controls */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoomPxPerSec((z) => (z <= 25 ? 0 : Math.max(0, z - 40)))}
                    className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/70 hover:text-white"
                    aria-label="Zoom out waveform"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={260}
                    step={10}
                    value={zoomPxPerSec}
                    onChange={(e) => setZoomPxPerSec(Number(e.target.value))}
                    className="neon-range w-24 sm:w-28"
                    aria-label="Waveform zoom level"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomPxPerSec((z) => Math.min(260, z + 40))}
                    className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/70 hover:text-white"
                    aria-label="Zoom in waveform"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPxPerSec(0)}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[10px] font-semibold text-white/70 hover:text-white"
                    title="Fit whole song"
                    aria-label="Fit entire waveform"
                  >
                    <Maximize className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Live preview countdown badge */}
              {isPlayingPreview && previewTimeRemainingToDrop !== null && (
                <div className="mb-3 flex items-center justify-between rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/[0.08] px-3.5 py-2 text-xs">
                  <span className="font-medium text-[#c5f8ff]">
                    {previewLabel ?? 'Preview'} · Playhead{' '}
                    <span className="font-mono-tabular font-bold text-white">
                      {formatDurationMs(playheadSec * 1000)}
                    </span>
                  </span>
                  <span
                    className={`font-mono-tabular font-bold ${
                      previewTimeRemainingToDrop <= 0 ? 'text-[#FF2D95]' : 'text-[#00E5FF]'
                    }`}
                  >
                    {previewTimeRemainingToDrop > 0
                      ? `Drop in ${(previewTimeRemainingToDrop / 1000).toFixed(2)}s`
                      : '🔥 DROP HIT!'}
                  </span>
                </div>
              )}

              {/* WaveSurfer canvas host */}
              <div className="wavesurfer-host relative rounded-2xl border border-white/[0.08] bg-black/45 px-3 py-4">
                <div ref={containerRef} className="w-full" />
                {isArmed && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45 backdrop-blur-[2px]">
                    <span className="rounded-full border border-[#FF2D95]/50 bg-[#050508]/90 px-4 py-1.5 text-xs font-semibold text-[#ffd1e8]">
                      Locked while armed — disarm to edit drop
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[11px] text-white/45">
                <span>Click waveform, drag DROP marker, or press Space to preview</span>
                <span>
                  Zoom: {zoomPxPerSec === 0 ? 'Fit' : `${zoomPxPerSec} px/s`} · Duration:{' '}
                  {formatDurationMs(song.durationMs)}
                </span>
              </div>

              {/* Manual timestamp input + fine tuning controls */}
              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-5 md:grid-cols-[1fr_auto]">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white/75">
                    <Target className="h-4 w-4 text-[#FF2D95]" />
                    <label htmlFor="manual-drop-input">Exact Drop (MM:SS.mmm)</label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="manual-drop-input"
                      type="text"
                      disabled={isArmed}
                      value={manualInput}
                      aria-invalid={Boolean(inputError)}
                      aria-describedby={inputError ? 'manual-drop-error' : undefined}
                      onChange={(e) => {
                        setManualInput(e.target.value);
                        setInputError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleManualSubmit();
                      }}
                      onBlur={handleManualSubmit}
                      placeholder="01:23.500"
                      className="font-mono-tabular w-32 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-sm font-bold text-[#00E5FF] outline-none focus:border-[#00E5FF] disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={isArmed}
                      onClick={handleManualSubmit}
                      className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.14] disabled:opacity-40"
                    >
                      Set
                    </button>
                  </div>
                  {inputError && (
                    <span id="manual-drop-error" role="alert" className="text-[11px] text-red-300">
                      {inputError}
                    </span>
                  )}
                </div>

                {/* Fine-tune buttons: ±1s, ±100ms, ±10ms */}
                <div className="flex flex-wrap items-center gap-1.5">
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
                        className="font-mono-tabular rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-2 text-[11px] font-semibold text-white/80 transition-colors hover:border-[#00E5FF]/50 hover:bg-[#00E5FF]/15 hover:text-white disabled:opacity-40"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
});
