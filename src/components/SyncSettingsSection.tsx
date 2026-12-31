import { memo, useMemo, useState } from 'react';
import {
  Globe2,
  CalendarClock,
  FlaskConical,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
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
    () => getTimezoneOffsetLabel(targetEpochMs || nowMs, timezone),
    [targetEpochMs, nowMs, timezone]
  );

  const isStartInPast = isTargetValid && playbackStartEpochMs <= nowMs && targetEpochMs > nowMs;
  const isDifferentZone = timezone !== localTimezone;

  return (
    <section id="step-sync" className="scroll-mt-24 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker">03 — Event &amp; Timing Desk</p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-[-0.025em] text-[var(--md-text)] sm:text-[1.75rem]">
              Target time, clock sync &amp; latency
            </h2>
          </div>

          <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--md-text-muted)]">
            <Globe2 className="h-3.5 w-3.5 text-[var(--md-accent)]" />
            {timezone} ({offsetLabel})
          </span>
        </div>

        <div className="md-panel overflow-hidden">
          {/* Top segmented mode switcher */}
          <div className="border-b border-[var(--md-border)] bg-[var(--md-surface-well)] p-2">
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
              {[
                {
                  id: 'new-year' as TargetMode,
                  title: "New Year's Day",
                  desc: 'Jan 1, 00:00:00.000',
                  icon: Sparkles,
                },
                {
                  id: 'custom-event' as TargetMode,
                  title: 'Custom Event',
                  desc: 'Birthday, party or launch',
                  icon: CalendarClock,
                },
                {
                  id: 'test' as TargetMode,
                  title: 'Quick Test Run',
                  desc: 'Simulate in 15–60 seconds',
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
                    className={`flex items-center gap-3 rounded-[7px] px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border border-[var(--md-border-strong)] bg-[var(--md-surface)] text-[var(--md-text)] shadow-xs'
                        : 'border border-transparent text-[var(--md-text-secondary)] hover:bg-[var(--md-hover-surface)] hover:text-[var(--md-text)]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[var(--md-accent)]' : 'text-[var(--md-text-muted)]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-tight">{m.title}</p>
                      <p className="mt-0.5 truncate font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                        {m.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main 2-column grid: Event Controls | Timing Ledger */}
          <div className="grid grid-cols-1 divide-y divide-[var(--md-border)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* Left: Target configuration */}
            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--md-text)]">
                  Event Configuration
                </h3>
                {isDifferentZone && targetMode !== 'test' && (
                  <button
                    type="button"
                    onClick={() => onChangeTimezone(localTimezone)}
                    className="font-mono-tabular text-[11px] font-medium text-[var(--md-accent)] hover:underline"
                  >
                    Reset to local
                  </button>
                )}
              </div>

              {targetMode === 'test' ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-[var(--md-text-secondary)]">
                    Launch a simulated midnight countdown to verify your cue point, audio latency,
                    and fullscreen fireworks sequence right now.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {([15, 30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!hasSong}
                        onClick={() => onStartQuickTest(sec)}
                        className="md-btn md-btn-secondary font-mono-tabular h-11 text-sm font-semibold hover:border-[var(--md-drop-border)] hover:text-[var(--md-drop)]"
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                  {!hasSong && (
                    <p className="text-[11px] text-[var(--md-warning)]">
                      Load a song or demo track above to run a live test.
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <label
                      htmlFor="tz-select"
                      className="block font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--md-text-muted)]"
                    >
                      Event Timezone
                    </label>
                    <input
                      type="text"
                      aria-label="Filter timezones"
                      value={tzFilter}
                      onChange={(e) => setTzFilter(e.target.value)}
                      placeholder="Filter timezones (e.g. Tokyo, London, New_York)…"
                      className="md-input h-9 w-full px-3 text-xs"
                    />
                    <select
                      id="tz-select"
                      value={timezone}
                      onChange={(e) => onChangeTimezone(e.target.value)}
                      className="md-input h-9 w-full px-3 text-xs"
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
                          className="mb-1.5 block font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--md-text-muted)]"
                        >
                          Event Title
                        </label>
                        <input
                          id="event-title"
                          type="text"
                          value={customEventTitle}
                          maxLength={60}
                          onChange={(e) => onChangeCustomEventTitle(e.target.value)}
                          placeholder="HAPPY BIRTHDAY"
                          className="md-input h-9 w-full px-3 text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="event-datetime"
                          className="mb-1.5 block font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--md-text-muted)]"
                        >
                          Target Date &amp; Time ({timezone})
                        </label>
                        <input
                          id="event-datetime"
                          type="datetime-local"
                          step="1"
                          value={customEventDateTimeLocal}
                          aria-invalid={!isTargetValid}
                          aria-describedby={!isTargetValid || targetValidationError ? 'event-datetime-error' : undefined}
                          onChange={(e) => onChangeCustomEventDateTimeLocal(e.target.value)}
                          className={`md-input font-mono-tabular h-9 w-full px-3 text-xs ${
                            !isTargetValid ? 'border-[var(--md-error)]' : ''
                          }`}
                        />
                        {targetValidationError && (
                          <p
                            id="event-datetime-error"
                            role="alert"
                            className="mt-1.5 text-xs font-medium text-[var(--md-error)]"
                          >
                            {targetValidationError}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {isDifferentZone && isTargetValid && (
                    <div className="md-well grid grid-cols-2 gap-3 p-3 font-mono-tabular text-[11px]">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--md-text-muted)]">
                          Event ({timezone})
                        </p>
                        <p className="mt-0.5 font-semibold text-[var(--md-text)]">
                          {formatDateTimeInZone(targetEpochMs, timezone, { includeSeconds: true })}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--md-text-muted)]">
                          Your Local ({localTimezone})
                        </p>
                        <p className="mt-0.5 font-semibold text-[var(--md-text-secondary)]">
                          {formatDateTimeInZone(targetEpochMs, localTimezone, { includeSeconds: true })}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right: Monospace Timing Accounting Ledger */}
            <div className="flex flex-col justify-between p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[var(--md-text)]">
                    Sync Schedule Ledger
                  </h3>
                  {isStartInPast && (
                    <span className="rounded-[4px] border border-[var(--md-warning-border)] bg-[var(--md-warning-soft)] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase text-[var(--md-warning)]">
                      Start passed
                    </span>
                  )}
                </div>

                <dl className="mt-4 space-y-2.5 font-mono-tabular text-xs">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[var(--md-text-secondary)]">Target ({targetLabel})</dt>
                    <dd className="text-right font-semibold text-[var(--md-gold)]">
                      {isTargetValid
                        ? formatDateTimeInZone(targetEpochMs, timezone, { includeMs: true })
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[var(--md-text-secondary)]">− Cue point offset</dt>
                    <dd className="font-semibold text-[var(--md-drop)]">
                      −{formatDurationMs(dropTimestampMs)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[var(--md-text-secondary)]">
                      − Latency comp. ({latencyInfo.mode === 'manual-only' ? 'Manual' : 'Auto + Man'})
                    </dt>
                    <dd className="font-semibold text-[var(--md-accent)]">
                      −{latencyInfo.effectiveTotalMs.toFixed(1)} ms
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="md-well mt-5 px-4 py-3.5">
                <p className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-[var(--md-text-muted)]">
                  Scheduled Playback Start
                </p>
                <p className="font-mono-tabular mt-1 text-base font-bold text-[var(--md-text)] sm:text-lg">
                  {isTargetValid
                    ? formatDateTimeInZone(playbackStartEpochMs, timezone, { includeMs: true })
                    : 'Set a valid target date & time'}
                </p>
                {isTargetValid && (
                  <p className="mt-1 font-mono-tabular text-[11px] text-[var(--md-text-secondary)]">
                    Cue hits target at{' '}
                    <span className="text-[var(--md-gold)]">
                      {formatDateTimeInZone(targetEpochMs, timezone, { includeDate: false, includeMs: true })}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Bottom utility row: Clock Sync | Output Latency */}
          <div className="grid grid-cols-1 divide-y divide-[var(--md-border)] border-t border-[var(--md-border)] bg-[var(--md-surface-well)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* Clock Sync */}
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--md-text)]">
                    Clock Reference
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[var(--md-text-secondary)]">
                    5-sample probe against <code className="font-mono">/api/time</code> with local fallback.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSyncClock}
                  disabled={clockSync.status === 'syncing'}
                  className="md-btn md-btn-secondary h-8 shrink-0 px-3 text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${clockSync.status === 'syncing' ? 'animate-spin' : ''}`} />
                  <span>{clockSync.status === 'syncing' ? 'Syncing…' : 'Sync'}</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-[11px]">
                {clockSync.status === 'synced' ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--md-success)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Synced
                    </span>
                    <span className="text-[var(--md-text-secondary)]">
                      Offset {clockSync.offsetMs >= 0 ? '+' : ''}
                      {clockSync.offsetMs.toFixed(1)} ms
                    </span>
                    <span className="text-[var(--md-text-muted)]">
                      ±{clockSync.uncertaintyMs?.toFixed(1)} ms · RTT {clockSync.rttMs?.toFixed(1)} ms
                    </span>
                  </>
                ) : clockSync.status === 'fallback' ? (
                  <span className="inline-flex items-center gap-1.5 text-[var(--md-warning)]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Using local device clock ({clockSync.error})
                  </span>
                ) : (
                  <span className="text-[var(--md-text-muted)]">
                    Local device clock active · Run Sync to check offset
                  </span>
                )}
              </div>
            </div>

            {/* Output Latency */}
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--md-text)]">
                    Audio Output Latency
                  </h3>
                  <p className="mt-0.5 font-mono-tabular text-[11px] text-[var(--md-text-secondary)]">
                    {latencyInfo.isOutputLatencySupported
                      ? `Browser reports ${latencyInfo.reportedOutputLatencyMs.toFixed(1)} ms output + ${latencyInfo.reportedBaseLatencyMs.toFixed(1)} ms base`
                      : `Base ${latencyInfo.reportedBaseLatencyMs.toFixed(1)} ms (outputLatency unsupported here)`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenCalibration}
                  className="md-btn md-btn-secondary h-8 shrink-0 px-3 text-xs"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--md-accent)]" />
                  <span>Calibrate</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <div className="flex rounded-[6px] border border-[var(--md-border)] bg-[var(--md-surface)] p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    aria-pressed={latencyInfo.mode === 'auto-plus-manual'}
                    onClick={() => onChangeLatencyMode('auto-plus-manual')}
                    className={`rounded-[4px] px-2 py-1 transition-colors ${
                      latencyInfo.mode === 'auto-plus-manual'
                        ? 'bg-[var(--md-text)] text-[var(--md-text-inverse)]'
                        : 'text-[var(--md-text-muted)] hover:text-[var(--md-text)]'
                    }`}
                  >
                    Auto + Manual
                  </button>
                  <button
                    type="button"
                    aria-pressed={latencyInfo.mode === 'manual-only'}
                    onClick={() => onChangeLatencyMode('manual-only')}
                    className={`rounded-[4px] px-2 py-1 transition-colors ${
                      latencyInfo.mode === 'manual-only'
                        ? 'bg-[var(--md-text)] text-[var(--md-text-inverse)]'
                        : 'text-[var(--md-text-muted)] hover:text-[var(--md-text)]'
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
                    className="studio-range flex-1"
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
                      className="md-input font-mono-tabular h-7 w-16 px-1.5 text-right text-xs font-semibold"
                    />
                    <span className="font-mono-tabular text-[11px] text-[var(--md-text-muted)]">ms</span>
                  </div>
                </div>
              </div>
              <p className="mt-2 font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                Applied once (no double-counting):{' '}
                <strong className="text-[var(--md-text)]">
                  −{latencyInfo.effectiveTotalMs.toFixed(1)} ms
                </strong>
              </p>
            </div>
          </div>

          {/* Honest hardware limitations disclosure */}
          <div className="border-t border-[var(--md-border)] px-5 py-3">
            <button
              type="button"
              aria-expanded={showLimits}
              aria-controls="accuracy-limits-panel"
              onClick={() => setShowLimits((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-text-secondary)] transition-colors hover:text-[var(--md-text)]"
            >
              {showLimits ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>Hardware &amp; browser timing limitations</span>
            </button>

            {showLimits && (
              <div
                id="accuracy-limits-panel"
                className="mt-3 grid grid-cols-1 gap-3 border-t border-[var(--md-border)] pt-3 text-xs leading-relaxed text-[var(--md-text-secondary)] sm:grid-cols-2"
              >
                <div>
                  <p className="font-semibold text-[var(--md-text)]">Bluetooth &amp; wireless buffering</p>
                  <p className="mt-0.5 text-[11px]">
                    SBC/AAC/aptX codecs commonly add 40–220 ms that browsers cannot inspect. Run
                    Calibrate and a 15s Test before midnight.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[var(--md-text)]">Background tabs &amp; mobile sleep</p>
                  <p className="mt-0.5 text-[11px]">
                    Lock screens and background tabs suspend Web Audio. We request Screen Wake Lock,
                    but keep the page visible and plugged in.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[var(--md-text)]">Device clock drift</p>
                  <p className="mt-0.5 text-[11px]">
                    OS quartz clocks can drift by hundreds of milliseconds or several seconds. Server
                    sync shows measured RTT uncertainty instead of claiming atomic accuracy.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[var(--md-text)]">Scheduling vs acoustic output</p>
                  <p className="mt-0.5 text-[11px]">
                    Web Audio schedules buffer starts on the hardware audio clock, while final room
                    timing depends on DAC, amp, speaker codec, and host clock accuracy.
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
