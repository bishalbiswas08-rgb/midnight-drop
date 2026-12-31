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
  Radio,
  SunMedium,
  Music2,
  RefreshCw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useClockTick } from '../hooks/useClockTick';
import type {
  AppPhase,
  AudioLatencyInfo,
  ClockSyncState,
  SongMetadata,
} from '../types/midnight';
import type { WakeLockStatus } from '../hooks/useWakeLock';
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

function CountdownReadout({
  label,
  remainingMs,
  accent,
  subtitle,
}: {
  label: string;
  remainingMs: number;
  accent: 'cyan' | 'pink';
  subtitle: string;
}) {
  const parts = splitCountdownMs(remainingMs);
  const colorClass = accent === 'cyan' ? 'text-[#00E5FF]' : 'text-[#FF2D95]';
  const borderClass =
    accent === 'cyan' ? 'border-[#00E5FF]/25 bg-[#00E5FF]/[0.05]' : 'border-[#FF2D95]/28 bg-[#FF2D95]/[0.05]';

  const pad = (n: number, len = 2) => String(n).padStart(len, '0');

  return (
    <div className={`rounded-2xl border p-5 text-center sm:p-6 ${borderClass}`}>
      <p className={`font-mono-tabular text-[11px] font-bold uppercase tracking-[0.2em] ${colorClass}`}>
        {label}
      </p>

      <div className="mt-3 flex flex-wrap items-baseline justify-center gap-1 font-mono-tabular font-bold leading-none tracking-tight text-white">
        {parts.isNegative && <span className="text-xl text-amber-300 sm:text-3xl">−</span>}
        {parts.days > 0 && (
          <>
            <span className="text-3xl sm:text-5xl">{pad(parts.days)}</span>
            <span className="text-sm text-white/40 sm:text-base">d</span>
            <span className="mx-0.5 text-white/25">:</span>
          </>
        )}
        <span className="text-3xl sm:text-5xl">{pad(parts.hours)}</span>
        <span className="text-white/30">:</span>
        <span className="text-3xl sm:text-5xl">{pad(parts.minutes)}</span>
        <span className="text-white/30">:</span>
        <span className="text-3xl sm:text-5xl">{pad(parts.seconds)}</span>
        <span className={`${colorClass} text-lg sm:text-2xl`}>.</span>
        <span className={`${colorClass} text-xl sm:text-3xl`}>{pad(parts.milliseconds, 3)}</span>
      </div>

      <p className="mt-2.5 text-[11px] text-white/55">{subtitle}</p>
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

  const checklist = [
    {
      label: 'Audio loaded & fully decoded',
      ok: Boolean(song),
      note: song ? `${formatDurationMs(song.durationMs)} ready in memory` : 'Upload a song in Step 1',
    },
    {
      label: 'Beat drop moment selected',
      ok: Boolean(song && dropMs >= 0),
      note: song ? formatDurationMs(dropMs) : 'Pending song',
    },
    {
      label: 'Web Audio engine unlocked',
      ok: audioState === 'running',
      note: audioState === 'running' ? 'Running' : 'Unlocks automatically when you click Arm',
    },
    {
      label: 'Volume unmuted & audible',
      ok: !muted && volume >= 0.1,
      note: muted ? 'Muted — unmute to hear your drop!' : `${Math.round(volume * 100)}% output`,
    },
    {
      label: 'Clock reference verified',
      ok: true,
      note:
        clockSync.status === 'synced'
          ? `Server sync (±${clockSync.uncertaintyMs?.toFixed(1)} ms bound)`
          : 'Local device clock active',
    },
    {
      label: 'Screen Wake Lock',
      ok: wakeLockStatus === 'active',
      note:
        wakeLockStatus === 'active'
          ? 'Screen will stay awake'
          : wakeLockStatus === 'unsupported'
            ? 'Not supported — disable auto-lock manually'
            : 'Engages automatically when armed',
    },
  ];

  const canArm = Boolean(song && isTargetValid && !hasTargetPassed);

  return (
    <section id="step-arm" className="scroll-mt-32 px-4 pb-20 pt-8 sm:px-6 sm:pb-24 sm:pt-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              Step 4 — Arm Your Countdown
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Live synchronized countdown
            </h2>
          </div>

          <button
            type="button"
            onClick={onEnterFullscreen}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Mode'}</span>
          </button>
        </div>

        {/* Suspended AudioContext Recovery Alert */}
        <AnimatePresence>
          {(audioState === 'suspended' || (audioState as string) === 'interrupted') && isArmed && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              role="alert"
              className="mb-4 flex flex-col gap-3 rounded-2xl border border-red-400/50 bg-red-500/15 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div>
                  <p className="text-sm font-bold text-red-100">
                    Audio engine was suspended by your browser
                  </p>
                  <p className="mt-0.5 text-xs text-red-200/80">
                    Browsers pause audio after backgrounding or locking the screen. Tap below to
                    resume playback scheduling immediately.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onResumeAudio}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Resume Audio Engine
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Missed Start Time — Jump-In Offer */}
        {canJumpIn && !isArmed && (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/[0.12] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <p className="text-sm font-bold text-amber-100">
                  The calculated start time has already passed
                </p>
                <p className="mt-0.5 text-xs text-amber-100/80">
                  No problem! Jump in at{' '}
                  <span className="font-mono-tabular font-bold text-white">
                    {formatDurationMs(currentMissedOffsetMs)}
                  </span>{' '}
                  and your beat drop will still hit {targetLabel} right on time.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onJumpInNow}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-[#050508] hover:bg-amber-300"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Jump In &amp; Sync Now
            </button>
          </div>
        )}

        <div
          className={`glass-panel-glow relative overflow-hidden rounded-3xl p-5 transition-all sm:p-8 ${
            isFinalTenSeconds
              ? 'border-[#FF2D95] shadow-[0_0_90px_rgba(255,45,149,0.45)]'
              : isArmed
                ? 'border-[#00E5FF]/55 shadow-[0_0_60px_rgba(0,229,255,0.2)]'
                : ''
          }`}
        >
          {/* Dramatic Final 10 Seconds Overlay Strip */}
          <AnimatePresence>
            {isFinalTenSeconds && (
              <motion.div
                key="final-ten"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="mb-6 flex flex-col items-center justify-center rounded-2xl border border-[#FF2D95]/60 bg-gradient-to-r from-[#8B5CF6]/25 via-[#FF2D95]/25 to-[#00E5FF]/25 py-5 text-center"
              >
                <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-[0.28em] text-[#ffd1e8]">
                  Brace for the drop
                </span>
                <motion.span
                  key={finalTenValue}
                  initial={{ scale: 1.45, opacity: 0.4 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  className="font-display mt-1 text-6xl font-bold leading-none text-white drop-shadow-[0_0_28px_rgba(255,45,149,0.9)] sm:text-8xl"
                >
                  {finalTenValue}
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Top status bar: live local clock + sync status */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4 text-xs">
            <div className="flex items-center gap-2">
              <Radio
                className={`h-4 w-4 ${isArmed ? 'text-[#00E5FF]' : 'text-white/45'}`}
              />
              <span className="font-semibold text-white/90">
                {phase === 'armed-playing'
                  ? 'LIVE — Song Playing in Sync'
                  : phase === 'armed-waiting'
                    ? 'ARMED — Waiting for Start Time'
                    : !isTargetValid
                      ? 'Invalid Target Date & Time'
                      : hasTargetPassed
                        ? 'Target Time Passed'
                        : 'Standby — Ready to Arm'}
              </span>
              {driftMs !== null && isArmed && (
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 font-mono-tabular text-[10px] text-white/60">
                  Drift Δ {driftMs >= 0 ? '+' : ''}
                  {driftMs.toFixed(1)} ms
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 font-mono-tabular text-white/70">
              <span className="text-[10px] uppercase tracking-wider text-white/45">Local Clock:</span>
              <span className="font-semibold text-white">{formatClockMs(nowMs, timezone)}</span>
            </div>
          </div>

          {/* Dual synchronized countdowns */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <CountdownReadout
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
              accent="cyan"
              subtitle={
                !isTargetValid
                  ? 'Fix target date/time in Step 3'
                  : phase === 'armed-playing'
                    ? `Drop hits right at ${formatDurationMs(dropMs)}`
                    : `Starts ${formatDateTimeInZone(playbackStartEpochMs, timezone, { includeMs: true })}`
              }
            />
            <CountdownReadout
              label={`Time Until ${targetLabel}`}
              remainingMs={isTargetValid ? msUntilTarget : 0}
              accent="pink"
              subtitle={
                isTargetValid
                  ? `Target ${formatDateTimeInZone(targetEpochMs, timezone, { includeMs: false })}`
                  : 'Waiting for valid target'
              }
            />
          </div>

          {/* Song summary + Master Volume */}
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-[1.2fr_1fr]">
            <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-black/35 p-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-gradient-to-br from-[#8B5CF6]/30 to-[#FF2D95]/30">
                {song?.artworkUrl ? (
                  <img
                    src={song.artworkUrl}
                    alt={song.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Music2 className="h-6 w-6 text-white/60" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <p className="truncate font-display text-sm font-bold text-white">
                  {song ? song.title : 'No song selected yet'}
                </p>
                <p className="truncate text-white/55">
                  {song ? song.artist : 'Upload a song or try the demo track'}
                </p>
                {song && (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono-tabular text-[11px] text-white/65">
                    <span className="text-[#FF2D95]">Drop: {formatDurationMs(dropMs)}</span>
                    <span className="text-[#00E5FF]">
                      Latency: −{latencyInfo.effectiveTotalMs.toFixed(1)} ms
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Volume Controls */}
            <div className="flex flex-col justify-center rounded-2xl border border-white/[0.08] bg-black/35 p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-white/75">Master Output Volume</span>
                <span className="font-mono-tabular text-[#00E5FF]">
                  {muted ? 'MUTED' : `${Math.round(volume * 100)}%`}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="rounded-xl border border-white/12 bg-white/[0.05] p-2 text-white/80 hover:text-white"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4.5 w-4.5 text-red-300" />
                  ) : (
                    <Volume2 className="h-4.5 w-4.5 text-[#00E5FF]" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  className="neon-range flex-1"
                  aria-label="Master volume"
                />
              </div>
            </div>
          </div>

          {/* Prominent ARM MIDNIGHT DROP button */}
          <div className="mt-7 flex flex-col items-center">
            <div className="relative">
              {isArmed && (
                <span
                  className="animate-pulse-ring pointer-events-none absolute -inset-2 rounded-2xl border-2 border-[#00E5FF]/60"
                  aria-hidden="true"
                />
              )}
              {isArmed ? (
                <button
                  type="button"
                  onClick={onDisarm}
                  className="relative inline-flex min-w-[260px] items-center justify-center gap-2.5 rounded-2xl border border-[#FF2D95]/70 bg-[#FF2D95]/20 px-9 py-4 font-display text-base font-bold tracking-wide text-white shadow-[0_0_40px_rgba(255,45,149,0.35)] transition-all hover:bg-[#FF2D95]/32 sm:text-lg"
                >
                  <Square className="h-4.5 w-4.5 fill-current" />
                  <span>DISARM &amp; STOP</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canArm}
                  onClick={onArm}
                  className="relative inline-flex min-w-[280px] items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#00E5FF] via-[#8B5CF6] to-[#FF2D95] px-10 py-4.5 font-display text-base font-bold tracking-wide text-white shadow-[0_14px_48px_-8px_rgba(139,92,246,0.7)] transition-all duration-200 hover:scale-[1.02] hover:shadow-[0_18px_56px_-6px_rgba(0,229,255,0.55)] active:scale-[0.99] disabled:opacity-40 sm:text-lg"
                >
                  <ShieldCheck className="h-5.5 w-5.5" />
                  <span>ARM MIDNIGHT DROP</span>
                </button>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-white/55">
              <span className="inline-flex items-center gap-1">
                <SunMedium className="h-3.5 w-3.5 text-amber-300" />
                Do not close this tab, lock your phone, or sleep your device while armed.
              </span>
            </div>
          </div>

          {/* Readiness Checklist */}
          <div className="mt-7 border-t border-white/[0.08] pt-6">
            <p className="mb-3 font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">
              Pre-Flight Readiness Checklist
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {checklist.map((item) => (
                <div
                  key={item.label}
                  className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-xs"
                >
                  {item.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-white/30" />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-white/90">{item.label}</p>
                    <p className="truncate text-[11px] text-white/50">{item.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
