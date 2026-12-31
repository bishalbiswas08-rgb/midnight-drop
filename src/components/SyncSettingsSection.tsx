import { memo, useMemo, useState } from 'react';
import {
  Globe2,
  CalendarClock,
  FlaskConical,
  RefreshCw,
  SlidersHorizontal,
  Info,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Clock,
} from 'lucide-react';
import type {
  AudioLatencyInfo,
  ClockSyncState,
  LatencyMode,
  TargetMode,
} from '../types/midnight';
import {
  formatDateTimeInZone,
  formatDurationMs,
  getTimezonesList,
  getTimezoneOffsetLabel,
} from '../utils/time';

interface SyncSettingsSectionProps {
  targetMode: TargetMode;
  onChangeTargetMode: (mode: TargetMode) => void;
  timezone: string;
  localTimezone: string;
  onChangeTimezone: (tz: string) => void;
  customEventTitle: string;
  onChangeCustomEventTitle: (title: string) => void;
  customEventDateTimeLocal: string;
  onChangeCustomEventDateTimeLocal: (val: string) => void;
  targetEpochMs: number;
  targetLabel: string;
  isTargetValid: boolean;
  targetValidationError: string | null;
  playbackStartEpochMs: number;
  dropTimestampMs: number;
  latencyInfo: AudioLatencyInfo;
  onChangeLatencyMode: (mode: LatencyMode) => void;
  onChangeManualLatencyMs: (ms: number) => void;
  onOpenCalibration: () => void;
  clockSync: ClockSyncState;
  onSyncClock: () => void;
  onStartQuickTest: (seconds: 15 | 30 | 60) => void;
  hasSong: boolean;
  nowMs: number;
}

export const SyncSettingsSection = memo(function SyncSettingsSection({
  targetMode,
  onChangeTargetMode,
  timezone,
  localTimezone,
  onChangeTimezone,
  customEventTitle,
  onChangeCustomEventTitle,
  customEventDateTimeLocal,
  onChangeCustomEventDateTimeLocal,
  targetEpochMs,
  targetLabel,
  isTargetValid,
  targetValidationError,
  playbackStartEpochMs,
  dropTimestampMs,
  latencyInfo,
  onChangeLatencyMode,
  onChangeManualLatencyMs,
  onOpenCalibration,
  clockSync,
  onSyncClock,
  onStartQuickTest,
  hasSong,
  nowMs,
}: SyncSettingsSectionProps) {
  const [showLimits, setShowLimits] = useState(false);
  const [tzFilter, setTzFilter] = useState('');

  const allTimezones = useMemo(() => getTimezonesList(localTimezone), [localTimezone]);
  const filteredTimezones = useMemo(() => {
    const q = tzFilter.trim().toLowerCase();
    if (!q) return allTimezones;
    return allTimezones.filter((tz) => tz.toLowerCase().includes(q));
  }, [allTimezones, tzFilter]);

  const offsetLabel = useMemo(
    () => getTimezoneOffsetLabel(targetEpochMs, timezone),
    [targetEpochMs, timezone]
  );

  const isStartInPast = isTargetValid && playbackStartEpochMs <= nowMs && targetEpochMs > nowMs;

  return (
    <section id="step-sync" className="scroll-mt-32 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em] text-[#8B5CF6]">
              Step 3 — Synchronize with Midnight
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Target time, latency &amp; clock sync
            </h2>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono-tabular text-[11px] text-white/65">
            <Globe2 className="h-3.5 w-3.5 text-[#00E5FF]" />
            {timezone} ({offsetLabel})
          </span>
        </div>

        <div className="glass-panel rounded-3xl p-5 sm:p-7">
          {/* Mode selector */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[
              {
                id: 'new-year' as TargetMode,
                title: "New Year's Midnight",
                desc: 'Auto-targets Jan 1, 12:00:00 AM',
                icon: Sparkles,
              },
              {
                id: 'custom-event' as TargetMode,
                title: 'Custom Event',
                desc: 'Birthdays, parties & anniversaries',
                icon: CalendarClock,
              },
              {
                id: 'test' as TargetMode,
                title: 'Quick Test Mode',
                desc: 'Simulate midnight in 15–60s',
                icon: FlaskConical,
              },
            ].map((m) => {
              const Icon = m.icon;
              const active = targetMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeTargetMode(m.id)}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[#00E5FF]/55 bg-[#00E5FF]/12 text-white shadow-[0_0_24px_rgba(0,229,255,0.14)]'
                      : 'border-white/[0.08] bg-white/[0.02] text-white/65 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      active ? 'bg-[#00E5FF] text-[#050508]' : 'bg-white/[0.06] text-white/70'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold">{m.title}</p>
                    <p className="mt-0.5 text-[11px] text-white/55">{m.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mode-specific controls */}
          <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Target & Timezone */}
            <div className="space-y-4 rounded-2xl border border-white/[0.07] bg-black/25 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">Target Settings</h3>
                {timezone !== localTimezone && (
                  <button
                    type="button"
                    onClick={() => onChangeTimezone(localTimezone)}
                    className="text-[11px] font-medium text-[#00E5FF] hover:underline"
                  >
                    Use local ({localTimezone})
                  </button>
                )}
              </div>

              {targetMode === 'test' ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-white/65">
                    Pick a simulated midnight countdown. Midnight Drop automatically starts your song
                    at the exact right offset so your drop lands right at <strong className="text-white">00:00.000</strong>.
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {([15, 30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!hasSong}
                        onClick={() => onStartQuickTest(sec)}
                        className="rounded-xl border border-[#FF2D95]/40 bg-[#FF2D95]/14 py-3 font-mono-tabular text-sm font-bold text-white transition-all hover:border-[#FF2D95] hover:bg-[#FF2D95]/28 disabled:opacity-40"
                      >
                        {sec}s Test
                      </button>
                    ))}
                  </div>
                  {!hasSong && (
                    <p className="text-[11px] text-amber-300/85">
                      Upload a song or click &ldquo;Try a Demo&rdquo; above to launch a live test.
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="tz-select" className="mb-1.5 block text-xs font-medium text-white/65">
                      Timezone
                    </label>
                    <input
                      type="text"
                      aria-label="Filter timezones"
                      value={tzFilter}
                      onChange={(e) => setTzFilter(e.target.value)}
                      placeholder="Filter timezones (e.g. Tokyo, New_York, Kolkata)..."
                      className="mb-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder-white/35 outline-none focus:border-[#00E5FF]/55"
                    />
                    <select
                      id="tz-select"
                      value={timezone}
                      onChange={(e) => onChangeTimezone(e.target.value)}
                      className="w-full rounded-xl border border-white/12 bg-[#0d0d16] px-3 py-2.5 text-xs text-white outline-none focus:border-[#00E5FF]/55"
                    >
                      {!filteredTimezones.includes(timezone) && (
                        <option value={timezone}>{timezone}</option>
                      )}
                      {filteredTimezones.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>

                  {targetMode === 'custom-event' && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label
                          htmlFor="event-title"
                          className="mb-1.5 block text-xs font-medium text-white/65"
                        >
                          Celebration Headline
                        </label>
                        <input
                          id="event-title"
                          type="text"
                          value={customEventTitle}
                          maxLength={60}
                          onChange={(e) => onChangeCustomEventTitle(e.target.value)}
                          placeholder="HAPPY BIRTHDAY!"
                          className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder-white/35 outline-none focus:border-[#00E5FF]/55"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="event-datetime"
                          className="mb-1.5 block text-xs font-medium text-white/65"
                        >
                          Target Date &amp; Time ({timezone})
                        </label>
                        <input
                          id="event-datetime"
                          type="datetime-local"
                          step="1"
                          value={customEventDateTimeLocal}
                          aria-invalid={!isTargetValid}
                          aria-describedby={!isTargetValid ? 'event-datetime-error' : undefined}
                          onChange={(e) => onChangeCustomEventDateTimeLocal(e.target.value)}
                          className={`w-full rounded-xl border bg-[#0d0d16] px-3 py-2.5 font-mono-tabular text-xs text-white outline-none focus:border-[#00E5FF]/55 ${
                            !isTargetValid ? 'border-red-400/60' : 'border-white/12'
                          }`}
                        />
                        {targetValidationError && (
                          <p
                            id="event-datetime-error"
                            role="alert"
                            className="mt-1.5 text-[11px] text-red-300"
                          >
                            {targetValidationError}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right: Calculated formula readout */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#8B5CF6]/28 bg-gradient-to-br from-[#8B5CF6]/[0.1] via-[#090913]/80 to-[#00E5FF]/[0.07] p-4 sm:p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF]">
                    Exact Sync Calculation
                  </span>
                  {isStartInPast && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      Start Passed
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/55">Target ({targetLabel})</span>
                    <span className="font-mono-tabular text-right font-semibold text-white">
                      {isTargetValid
                        ? formatDateTimeInZone(targetEpochMs, timezone, { includeMs: true })
                        : 'Invalid date/time'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/55">− Selected Beat Drop</span>
                    <span className="font-mono-tabular font-semibold text-[#FF2D95]">
                      −{formatDurationMs(dropTimestampMs)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white/55">
                      − Latency Comp. ({latencyInfo.mode === 'manual-only' ? 'Manual' : 'Auto+Man'})
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#00E5FF]">
                      −{latencyInfo.effectiveTotalMs.toFixed(1)} ms
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-white/12 bg-black/45 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-white/55">
                  <Clock className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>Calculated Playback Start Time</span>
                </div>
                <p className="font-mono-tabular mt-1.5 text-base font-bold text-white sm:text-lg">
                  {isTargetValid
                    ? formatDateTimeInZone(playbackStartEpochMs, timezone, { includeMs: true })
                    : 'Set a valid target time'}
                </p>
                {isTargetValid && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-white/45">
                    <span>Drop lands right at</span>
                    <ArrowRight className="h-3 w-3 text-[#FF2D95]" />
                    <span className="font-mono-tabular text-[#ffd1e8]">
                      {formatDateTimeInZone(targetEpochMs, timezone, { includeDate: false, includeMs: true })}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Bottom row: Clock Sync + Audio Latency Calibration */}
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Clock Sync */}
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">Clock Synchronization</h3>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Probes <code className="font-mono text-white/75">/api/time</code> with 5 NTP-style samples and falls back cleanly to local clock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSyncClock}
                  disabled={clockSync.status === 'syncing'}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-2 text-[11px] font-semibold text-[#c5f8ff] transition-colors hover:bg-[#00E5FF]/20 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${clockSync.status === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>{clockSync.status === 'syncing' ? 'Syncing...' : 'Sync Clock'}</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-black/30 px-3.5 py-2.5 text-[11px]">
                {clockSync.status === 'synced' ? (
                  <>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Server Synced
                    </span>
                    <span className="font-mono-tabular text-white/70">
                      Offset: {clockSync.offsetMs >= 0 ? '+' : ''}
                      {clockSync.offsetMs.toFixed(1)} ms
                    </span>
                    <span className="font-mono-tabular text-white/60">
                      Bound: ±{clockSync.uncertaintyMs?.toFixed(1)} ms (RTT {clockSync.rttMs?.toFixed(1)} ms)
                    </span>
                  </>
                ) : clockSync.status === 'fallback' ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Fallback: Local device clock ({clockSync.error})
                  </span>
                ) : (
                  <span className="text-white/60">
                    Using local device clock · Click &ldquo;Sync Clock&rdquo; to measure server offset
                  </span>
                )}
              </div>
            </div>

            {/* Audio Output Latency Calibration */}
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">
                    Audio Latency Compensation
                  </h3>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Browser report:{' '}
                    {latencyInfo.isOutputLatencySupported
                      ? `${latencyInfo.reportedOutputLatencyMs.toFixed(1)} ms output + ${latencyInfo.reportedBaseLatencyMs.toFixed(1)} ms base`
                      : `base ${latencyInfo.reportedBaseLatencyMs.toFixed(1)} ms (outputLatency unavailable)`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenCalibration}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-2 text-[11px] font-semibold text-[#e6dcff] transition-colors hover:bg-[#8B5CF6]/25"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Calibrate</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <div className="flex rounded-lg border border-white/10 bg-black/35 p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    aria-pressed={latencyInfo.mode === 'auto-plus-manual'}
                    onClick={() => onChangeLatencyMode('auto-plus-manual')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      latencyInfo.mode === 'auto-plus-manual'
                        ? 'bg-[#00E5FF] text-[#050508]'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    Auto+Manual
                  </button>
                  <button
                    type="button"
                    aria-pressed={latencyInfo.mode === 'manual-only'}
                    onClick={() => onChangeLatencyMode('manual-only')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      latencyInfo.mode === 'manual-only'
                        ? 'bg-[#FF2D95] text-white'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    Manual Total
                  </button>
                </div>

                <div className="flex min-w-[140px] flex-1 items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={1000}
                    step={5}
                    value={Math.min(1000, latencyInfo.manualLatencyMs)}
                    onChange={(e) => onChangeManualLatencyMs(Number(e.target.value))}
                    className="neon-range flex-1"
                    aria-label="Manual latency offset in milliseconds"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={2000}
                      step={5}
                      value={latencyInfo.manualLatencyMs}
                      aria-label="Exact manual latency in milliseconds"
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) onChangeManualLatencyMs(Math.round(v));
                      }}
                      className="font-mono-tabular w-16 rounded-lg border border-white/12 bg-black/45 px-1.5 py-1 text-right text-xs font-semibold text-white outline-none focus:border-[#00E5FF]"
                    />
                    <span className="font-mono-tabular text-[11px] text-white/50">ms</span>
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-white/45">
                Applied once (never double-counted):{' '}
                <strong className="font-mono-tabular text-white/80">
                  −{latencyInfo.effectiveTotalMs.toFixed(1)} ms
                </strong>
              </p>
            </div>
          </div>

          {/* Honest limitations disclosure */}
          <div className="mt-4">
            <button
              type="button"
              aria-expanded={showLimits}
              aria-controls="accuracy-limits-panel"
              onClick={() => setShowLimits((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white/55 transition-colors hover:text-[#00E5FF]"
            >
              <Info className="h-3.5 w-3.5" />
              <span>
                {showLimits
                  ? 'Hide accuracy & hardware limitations'
                  : 'What browser & hardware limits affect accuracy?'}
              </span>
            </button>

            {showLimits && (
              <div
                id="accuracy-limits-panel"
                className="mt-2.5 grid grid-cols-1 gap-2 rounded-2xl border border-white/[0.08] bg-black/30 p-4 text-[11px] leading-relaxed text-white/65 sm:grid-cols-2"
              >
                <div>
                  <p className="font-semibold text-white/90">Bluetooth &amp; Wireless Speakers</p>
                  <p className="mt-0.5">
                    SBC/AAC/aptX codecs add 40–220 ms of buffering that browsers frequently cannot detect.
                    Test your setup with Test Mode before midnight.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-white/90">Mobile Sleep &amp; Background Tabs</p>
                  <p className="mt-0.5">
                    Locking your phone or switching tabs can suspend Web Audio. We request Screen Wake Lock,
                    but keep the page visible and plugged in for reliability.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-white/90">Device Clock &amp; Drift</p>
                  <p className="mt-0.5">
                    System clocks can differ from UTC by hundreds of ms to several seconds. Server sync
                    displays its real measured RTT uncertainty — never fake precision.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-white/90">Server Time Reference</p>
                  <p className="mt-0.5">
                    When run locally via Vite or <code className="font-mono">node server.mjs</code>,{' '}
                    <code className="font-mono">/api/time</code> reflects the host machine clock. Deploy behind an NTP-synced server for multi-device parties.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
});
