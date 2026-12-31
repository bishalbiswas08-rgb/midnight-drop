import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Volume2,
  VolumeX,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Play,
  Square,
  Maximize2,
  Minimize2,
  Radio,
  SunMedium,
  Music2,
  RefreshCw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useClockTick } from '../hooks/useClockTick';
import type { WakeLockStatus } from '../hooks/useWakeLock';
import type {
  AppPhase,
  AudioLatencyInfo,
  ClockSyncState,
  SongMetadata,
} from '../types/midnight';
import {
  formatClockMs,
  formatDateTimeInZone,
  formatDurationMs,
  splitCountdownMs,
} from '../utils/time';

interface CountdownArmSectionProps {
  song: SongMetadata | null;
  dropMs: number;
  targetEpochMs: number;
  targetLabel: string;
  isTargetValid: boolean;
  playbackStartEpochMs: number;
  timezone: string;
  clockOffsetMs: number;
  isCelebrating: boolean;
  isArmed: boolean;
  audioState: AudioContextState | 'uninitialized';
  clockSync: ClockSyncState;
  latencyInfo: AudioLatencyInfo;
  driftMs: number | null;
  wakeLockStatus: WakeLockStatus;
  volume: number;
  muted: boolean;
  onChangeVolume: (v: number) => void;
  onToggleMute: () => void;
  onArm: () => void;
  onDisarm: () => void;
  onJumpInNow: () => void;
  onResumeAudio: () => void;
  onEnterFullscreen: () => void;
  isFullscreen: boolean;
}

function CountdownDisplay({
  label,
  remainingMs,
  tone,
  subtitle,
}: {
  label: string;
  remainingMs: number;
  tone: 'neutral' | 'drop';
  subtitle: string;
}) {
  const parts = splitCountdownMs(remainingMs);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const msColor = tone === 'drop' ? 'text-[var(--md-drop)]' : 'text-[var(--md-accent)]';

  return (
    <div
      className={`rounded-[8px] border p-5 text-center sm:p-6 ${
        tone === 'drop'
          ? 'border-[var(--md-drop-border)] bg-[var(--md-drop-soft)]'
          : 'border-[var(--md-border)] bg-[var(--md-surface-well)]'
      }`}
    >
      <p className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--md-text-muted)]">
        {label}
      </p>

      <div className="mt-3 flex flex-wrap items-baseline justify-center gap-0.5 font-mono-tabular font-semibold leading-none tracking-[-0.03em] text-[var(--md-text)] sm:gap-1">
        {parts.isNegative && <span className="text-xl text-[var(--md-warning)] sm:text-2xl">−</span>}
        {parts.days > 0 && (
          <>
            <span className="text-2xl sm:text-4xl">{pad(parts.days)}</span>
            <span className="text-xs text-[var(--md-text-muted)] sm:text-sm">d</span>
            <span className="mx-0.5 text-[var(--md-text-muted)] opacity-50">:</span>
          </>
        )}
        <span className="text-3xl sm:text-5xl">{pad(parts.hours)}</span>
        <span className="text-[var(--md-text-muted)] opacity-50">:</span>
        <span className="text-3xl sm:text-5xl">{pad(parts.minutes)}</span>
        <span className="text-[var(--md-text-muted)] opacity-50">:</span>
        <span className="text-3xl sm:text-5xl">{pad(parts.seconds)}</span>
        <span className={`text-lg sm:text-2xl ${msColor}`}>.</span>
        <span className={`text-xl sm:text-3xl ${msColor}`}>{pad(parts.milliseconds, 3)}</span>
      </div>

      <p className="mt-2.5 font-mono-tabular text-[11px] text-[var(--md-text-secondary)]">
        {subtitle}
      </p>
    </div>
  );
}

export function CountdownArmSection({
  song,
  dropMs,
  targetEpochMs,
  targetLabel,
  isTargetValid,
  playbackStartEpochMs,
  timezone,
  clockOffsetMs,
  isCelebrating,
  isArmed,
  audioState,
  clockSync,
  latencyInfo,
  driftMs,
  wakeLockStatus,
  volume,
  muted,
  onChangeVolume,
  onToggleMute,
  onArm,
  onDisarm,
  onJumpInNow,
  onResumeAudio,
  onEnterFullscreen,
  isFullscreen,
}: CountdownArmSectionProps) {
  const nowMs = useClockTick(33, clockOffsetMs, !isCelebrating);
  const [focusView, setFocusView] = useState(false);

  // Exit focus countdown view automatically once celebration begins or disarmed
  useEffect(() => {
    if (isCelebrating || !isArmed) {
      setFocusView(false);
    }
  }, [isCelebrating, isArmed]);

  // Allow Escape to exit focus countdown overlay without disarming
  useEffect(() => {
    if (!focusView) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusView(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [focusView]);

  const msUntilStart = playbackStartEpochMs - nowMs;
  const msUntilTarget = targetEpochMs - nowMs;
  const phase: AppPhase = isCelebrating
    ? 'celebrating'
    : isArmed
      ? msUntilStart <= 0
        ? 'armed-playing'
        : 'armed-waiting'
      : !isTargetValid || msUntilTarget <= 0
        ? 'target-passed'
        : msUntilStart <= 0
          ? 'late-missed-start'
          : 'idle';

  const hasStartPassed = isTargetValid && msUntilStart <= 0 && msUntilTarget > 0;
  const hasTargetPassed = !isTargetValid || msUntilTarget <= 0;
  const isFinalTenSeconds = isArmed && !isCelebrating && msUntilTarget > 0 && msUntilTarget <= 10000;
  const finalTenValue = Math.max(1, Math.min(10, Math.ceil(msUntilTarget / 1000)));
  const currentMissedOffsetMs = Math.max(0, nowMs - playbackStartEpochMs);
  const canJumpIn = Boolean(song && hasStartPassed && currentMissedOffsetMs < song.durationMs - 500);
  const canArm = Boolean(song && isTargetValid && !hasTargetPassed);

  const playProgressPct =
    phase === 'armed-playing' && dropMs > 0
      ? Math.max(0, Math.min(100, ((nowMs - playbackStartEpochMs) / dropMs) * 100))
      : 0;

  const targetParts = splitCountdownMs(Math.max(0, msUntilTarget));
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');

  const checklist = [
    {
      label: 'Audio loaded & decoded',
      status: song ? 'Ready' : 'Pending',
      ok: Boolean(song),
      note: song ? `${formatDurationMs(song.durationMs)} in memory` : 'Load a track in Step 01',
    },
    {
      label: 'Cue point selected',
      status: song ? 'Set' : 'Pending',
      ok: Boolean(song && dropMs >= 0),
      note: song ? formatDurationMs(dropMs) : 'Waiting for track',
    },
    {
      label: 'Web Audio engine',
      status: audioState === 'running' ? 'Running' : 'Standby',
      ok: audioState === 'running',
      note: audioState === 'running' ? 'Unlocked & ready' : 'Unlocks when you click Arm',
    },
    {
      label: 'Output volume',
      status: muted || volume < 0.05 ? 'Muted' : 'Audible',
      ok: !muted && volume >= 0.1,
      note: muted ? 'Unmute to hear playback' : `${Math.round(volume * 100)}% gain`,
    },
    {
      label: 'Clock reference',
      status: clockSync.status === 'synced' ? 'Synced' : 'Local',
      ok: true,
      note:
        clockSync.status === 'synced'
          ? `Server offset ±${clockSync.uncertaintyMs?.toFixed(1)} ms`
          : 'Device clock active',
    },
    {
      label: 'Screen Wake Lock',
      status:
        wakeLockStatus === 'active'
          ? 'Active'
          : wakeLockStatus === 'unsupported'
            ? 'Unsupported'
            : 'Standby',
      ok: wakeLockStatus === 'active',
      note:
        wakeLockStatus === 'active'
          ? 'Display kept awake'
          : wakeLockStatus === 'unsupported'
            ? 'Disable auto-lock manually'
            : 'Engages automatically on Arm',
    },
  ];

  return (
    <section id="step-arm" className="scroll-mt-24 px-4 pb-20 pt-8 sm:px-6 sm:pb-24 sm:pt-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker">04 — Prepare &amp; Arm</p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-[-0.025em] text-[var(--md-text)] sm:text-[1.75rem]">
              Countdown &amp; launch stage
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isArmed && (
              <button
                type="button"
                onClick={() => setFocusView(true)}
                className="md-btn md-btn-secondary h-8 px-3 text-xs"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[var(--md-gold)]" />
                <span>Focus view</span>
              </button>
            )}
            <button
              type="button"
              onClick={onEnterFullscreen}
              className="md-btn md-btn-secondary h-8 px-3 text-xs"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-[var(--md-accent)]" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        </div>

        {/* Suspended AudioContext recovery banner */}
        <AnimatePresence>
          {(audioState === 'suspended' || (audioState as string) === 'interrupted') && isArmed && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="mb-4 flex flex-col gap-3 rounded-[8px] border border-[var(--md-error-border)] bg-[var(--md-error-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-error)]" />
                <div className="text-xs">
                  <p className="font-semibold text-[var(--md-text)]">
                    Audio engine was suspended by your browser
                  </p>
                  <p className="mt-0.5 text-[var(--md-text-secondary)]">
                    Backgrounding or locking can pause Web Audio. Resume immediately to keep scheduling active.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onResumeAudio}
                className="md-btn md-btn-drop h-9 shrink-0 px-4 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Resume Audio
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Missed start jump-in recovery */}
        {canJumpIn && !isArmed && (
          <div className="mb-4 flex flex-col gap-3 rounded-[8px] border border-[var(--md-warning-border)] bg-[var(--md-warning-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-warning)]" />
              <div>
                <p className="font-semibold text-[var(--md-text)]">
                  Calculated start time has passed
                </p>
                <p className="mt-0.5 text-[var(--md-text-secondary)]">
                  Jump straight in at{' '}
                  <strong className="font-mono-tabular text-[var(--md-text)]">
                    {formatDurationMs(currentMissedOffsetMs)}
                  </strong>{' '}
                  so your cue still meets {targetLabel}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onJumpInNow}
              className="md-btn md-btn-primary h-9 shrink-0 px-4 text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Jump in &amp; sync
            </button>
          </div>
        )}

        <div
          className={`md-panel overflow-hidden transition-colors ${
            isFinalTenSeconds
              ? 'border-[var(--md-drop)]'
              : isArmed
                ? 'border-[var(--md-accent-border)]'
                : ''
          }`}
        >
          {/* Live status strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--md-border)] bg-[var(--md-surface-well)] px-5 py-3 text-xs">
            <div className="flex items-center gap-2">
              <Radio
                className={`h-3.5 w-3.5 ${
                  isArmed ? 'text-[var(--md-drop)]' : 'text-[var(--md-text-muted)]'
                }`}
              />
              <span className="font-semibold text-[var(--md-text)]">
                {phase === 'armed-playing'
                  ? 'LIVE — Track Playing in Sync'
                  : phase === 'armed-waiting'
                    ? 'ARMED — Standing By for Start'
                    : !isTargetValid
                      ? 'Invalid Target Date & Time'
                      : hasTargetPassed
                        ? 'Target Time Passed'
                        : 'Standby — Ready to Arm'}
              </span>
              {driftMs !== null && isArmed && (
                <span className="rounded-[4px] border border-[var(--md-border)] bg-[var(--md-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--md-text-secondary)]">
                  Drift {driftMs >= 0 ? '+' : ''}
                  {driftMs.toFixed(1)} ms
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-[var(--md-text-secondary)]">
              <span className="uppercase tracking-[0.1em] text-[var(--md-text-muted)]">Clock</span>
              <span className="font-semibold text-[var(--md-text)]">{formatClockMs(nowMs, timezone)}</span>
            </div>
          </div>

          <div className="p-5 sm:p-7">
            {/* Final 10 seconds anticipation block */}
            <AnimatePresence>
              {isFinalTenSeconds && (
                <motion.div
                  key="final-ten"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mb-5 flex flex-col items-center justify-center rounded-[8px] border border-[var(--md-drop-border)] bg-[var(--md-drop-soft)] py-6 text-center"
                >
                  <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--md-drop)]">
                    Approaching midnight drop
                  </span>
                  <motion.span
                    key={finalTenValue}
                    initial={{ scale: 1.25, opacity: 0.45 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.2 }}
                    className="font-display mt-1 text-7xl font-bold leading-none text-[var(--md-text)] sm:text-8xl"
                  >
                    {finalTenValue}
                  </motion.span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Dual synchronized readouts */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <CountdownDisplay
                label={
                  phase === 'armed-playing'
                    ? 'Live Song Position'
                    : hasStartPassed
                      ? 'Song Start Passed By'
                      : 'Time Until Song Starts'
                }
                remainingMs={
                  !isTargetValid
                    ? 0
                    : phase === 'armed-playing'
                      ? Math.max(0, Math.min(song?.durationMs ?? Infinity, nowMs - playbackStartEpochMs))
                      : msUntilStart
                }
                tone="neutral"
                subtitle={
                  !isTargetValid
                    ? 'Fix target date/time in Step 03'
                    : phase === 'armed-playing'
                      ? `Cue arrives at ${formatDurationMs(dropMs)}`
                      : `Starts ${formatDateTimeInZone(playbackStartEpochMs, timezone, { includeMs: true })}`
                }
              />
              <CountdownDisplay
                label={`Time Until ${targetLabel}`}
                remainingMs={isTargetValid ? msUntilTarget : 0}
                tone="drop"
                subtitle={
                  isTargetValid
                    ? `Target ${formatDateTimeInZone(targetEpochMs, timezone, { includeMs: false })}`
                    : 'Waiting for valid target'
                }
              />
            </div>

            {/* Subtle lead-in progress track when song is playing toward target */}
            {phase === 'armed-playing' && (
              <div className="mt-4">
                <div className="mb-1 flex justify-between font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                  <span>Lead-in progress toward cue point</span>
                  <span>{Math.round(playProgressPct)}%</span>
                </div>
                <div className="h-1 overflow-hidden rounded-[2px] bg-[var(--md-border)]">
                  <div
                    className="h-full bg-[var(--md-drop)] transition-[width] duration-75"
                    style={{ width: `${playProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Track summary & volume */}
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-[1.25fr_1fr]">
              <div className="md-well flex items-center gap-3.5 p-3.5">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[6px] border border-[var(--md-border)] bg-[var(--md-surface)]">
                  {song?.artworkUrl ? (
                    <img
                      src={song.artworkUrl}
                      alt={song.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--md-text-muted)]">
                      <Music2 className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  <p className="truncate font-semibold text-[var(--md-text)]">
                    {song ? song.title : 'No track loaded yet'}
                  </p>
                  <p className="truncate text-[var(--md-text-secondary)]">
                    {song ? song.artist : 'Upload a song or load the demo in Step 01'}
                  </p>
                  {song && (
                    <div className="mt-1 flex flex-wrap gap-x-3 font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                      <span className="text-[var(--md-drop)]">Cue {formatDurationMs(dropMs)}</span>
                      <span className="text-[var(--md-accent)]">
                        Latency −{latencyInfo.effectiveTotalMs.toFixed(1)} ms
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="md-well flex flex-col justify-center p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--md-text-secondary)]">Master Volume</span>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[var(--md-text)]">
                    {muted ? 'MUTED' : `${Math.round(volume * 100)}%`}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="md-btn md-btn-secondary h-8 w-8 shrink-0 px-0"
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-4 w-4 text-[var(--md-error)]" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[var(--md-text)]" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={muted ? 0 : volume}
                    onChange={(e) => onChangeVolume(Number(e.target.value))}
                    className="studio-range flex-1"
                    aria-label="Master volume"
                  />
                </div>
              </div>
            </div>

            {/* Authoritative Arm / Disarm Action */}
            <div className="mt-7 flex flex-col items-center">
              <div className="relative">
                {isArmed && (
                  <span
                    className="animate-live-ring pointer-events-none absolute -inset-1.5 rounded-[10px] border border-[var(--md-drop)]"
                    aria-hidden="true"
                  />
                )}
                {isArmed ? (
                  <button
                    type="button"
                    onClick={onDisarm}
                    className="md-btn md-btn-secondary relative h-12 min-w-[240px] border-[var(--md-drop-border)] bg-[var(--md-drop-soft)] px-7 text-sm font-bold text-[var(--md-drop)]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>DISARM &amp; STOP</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canArm}
                    onClick={onArm}
                    className="md-btn md-btn-drop relative h-12 min-w-[260px] px-8 text-sm font-bold tracking-[0.01em]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>ARM MIDNIGHT DROP</span>
                  </button>
                )}
              </div>

              <p className="mt-3.5 inline-flex items-center gap-1.5 text-center text-[11px] text-[var(--md-text-muted)]">
                <SunMedium className="h-3.5 w-3.5 shrink-0 text-[var(--md-warning)]" />
                <span>Keep this tab open and awake while armed — lock screens suspend Web Audio.</span>
              </p>
            </div>
          </div>

          {/* Pre-flight readiness ledger */}
          <div className="border-t border-[var(--md-border)] bg-[var(--md-surface-well)] px-5 py-5 sm:px-7">
            <p className="section-kicker mb-3">Pre-flight Readiness</p>
            <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {checklist.map((item) => (
                <div
                  key={item.label}
                  className="flex items-start justify-between gap-3 border-b border-[var(--md-border-subtle)] pb-2 text-xs last:border-b-0 sm:border-b-0 sm:pb-0"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {item.ok ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--md-success)]" />
                    ) : (
                      <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--md-text-muted)]" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--md-text)]">{item.label}</p>
                      <p className="truncate text-[11px] text-[var(--md-text-muted)]">{item.note}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono-tabular text-[10px] font-semibold uppercase ${
                      item.ok ? 'text-[var(--md-success)]' : 'text-[var(--md-text-muted)]'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Fullscreen Focus Countdown Mode */}
      <AnimatePresence>
        {focusView && isArmed && !isCelebrating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            role="dialog"
            aria-modal="true"
            aria-label="Focused countdown display"
            className="fixed inset-0 z-[65] flex flex-col items-center justify-center bg-[#060709] px-6 text-[#F3F4F6]"
          >
            {/* Ambient warm radial backdrop escalating inside final 10 seconds */}
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-500"
              style={{
                background: isFinalTenSeconds
                  ? 'radial-gradient(circle at 50% 50%, rgba(52,229,122,0.22) 0%, rgba(245,158,11,0.12) 38%, transparent 72%)'
                  : 'radial-gradient(circle at 50% 50%, rgba(52,229,122,0.10) 0%, transparent 62%)',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 text-center">
              <p className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.26em] text-[#34E57A]">
                {phase === 'armed-playing' ? 'Playing in sync' : 'Armed'} · {targetLabel}
              </p>

              {isFinalTenSeconds ? (
                <motion.div
                  key={finalTenValue}
                  initial={{ scale: 1.25, opacity: 0.45 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.2 }}
                  className="font-display mt-4 font-bold leading-none text-white"
                  style={{ fontSize: 'clamp(7rem, 26vw, 18rem)' }}
                >
                  {finalTenValue}
                </motion.div>
              ) : (
                <div
                  className="font-mono-tabular mt-6 flex flex-wrap items-baseline justify-center gap-1 font-semibold leading-none tracking-[-0.03em] text-white"
                  style={{ fontSize: 'clamp(2.4rem, 10vw, 7rem)' }}
                >
                  {targetParts.days > 0 && (
                    <>
                      <span>{pad(targetParts.days)}</span>
                      <span className="text-[0.35em] text-white/40">d</span>
                      <span className="text-white/30">:</span>
                    </>
                  )}
                  <span>{pad(targetParts.hours)}</span>
                  <span className="text-white/30">:</span>
                  <span>{pad(targetParts.minutes)}</span>
                  <span className="text-white/30">:</span>
                  <span>{pad(targetParts.seconds)}</span>
                  <span className="text-[0.55em] text-[#F59E0B]">.</span>
                  <span className="text-[0.55em] text-[#F59E0B]">{pad(targetParts.milliseconds, 3)}</span>
                </div>
              )}

              {song && (
                <p className="mt-6 text-sm text-white/55">
                  {song.title} <span className="mx-2 text-white/25">·</span>
                  <span className="font-mono-tabular">Cue {formatDurationMs(dropMs)}</span>
                </p>
              )}
            </div>

            <div className="fixed bottom-6 flex items-center gap-2 rounded-[8px] border border-white/12 bg-[#0F130F]/88 p-2 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setFocusView(false)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Exit Focus
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-white/80 hover:bg-white/10"
              >
                {muted ? <VolumeX className="h-4 w-4 text-[#FF6B5E]" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onDisarm}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[#34E57A] px-3 text-xs font-semibold text-[#0B0D0B] hover:bg-[#52EE90]"
              >
                <Square className="h-3 w-3 fill-current" />
                Disarm
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
