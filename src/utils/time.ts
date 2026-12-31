export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

/** Format milliseconds as MM:SS.mmm (or H:MM:SS.mmm when >= 1 hour). */
export function formatDurationMs(ms: number, includeHoursWhenNeeded = true): string {
  const safe = Math.max(0, Math.round(Number.isFinite(ms) ? ms : 0));
  const totalSeconds = Math.floor(safe / 1000);
  const millis = safe % 1000;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (includeHoursWhenNeeded && hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  }
  const totalMinutes = hours * 60 + minutes;
  return `${String(totalMinutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Format milliseconds cleanly for compact labels (MM:SS). */
export function formatShortDuration(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Parse MM:SS.mmm (also accepts HH:MM:SS.mmm, MM:SS, MM:SS.m, or decimal seconds).
 * Returns null if invalid.
 */
export function parseTimestampMs(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // HH:MM:SS(.mmm)? or MM:SS(.mmm)?
  const colonMatch = trimmed.match(/^(?:(\d+):)?(\d{1,3}):([0-5]?\d)(?:\.(\d{1,3}))?$/);
  if (colonMatch) {
    const hours = colonMatch[1] ? Number(colonMatch[1]) : 0;
    const minutes = Number(colonMatch[2]);
    const seconds = Number(colonMatch[3]);
    const fracStr = colonMatch[4] ?? '';
    const millis = fracStr ? Number(fracStr.padEnd(3, '0')) : 0;
    if (!colonMatch[1] && minutes > 599) return null;
    return (hours * 3600 + minutes * 60 + seconds) * 1000 + millis;
  }

  // Raw seconds e.g. "83.5" or "83.500"
  const secMatch = trimmed.match(/^(\d+)(?:\.(\d{1,3}))?$/);
  if (secMatch) {
    const seconds = Number(secMatch[1]);
    const millis = secMatch[2] ? Number(secMatch[2].padEnd(3, '0')) : 0;
    return seconds * 1000 + millis;
  }

  return null;
}

export interface CountdownParts {
  isNegative: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  milliseconds: number;
  totalHours: number;
}

export function splitCountdownMs(remainingMs: number): CountdownParts {
  const isNegative = remainingMs < 0;
  const abs = Math.max(0, Math.abs(Math.floor(remainingMs)));
  const milliseconds = abs % 1000;
  const totalSeconds = Math.floor(abs / 1000);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return {
    isNegative,
    totalMs: abs,
    days,
    hours,
    minutes,
    seconds,
    milliseconds,
    totalHours,
  };
}

/** Detect user's local IANA timezone. */
export function detectLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Validate an IANA timezone identifier without throwing. */
export function isValidTimezone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Extract wall-clock date/time components for a UTC epoch ms in a given IANA timezone.
 */
function getZonedParts(epochMs: number, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const safeZone = isValidTimezone(timeZone) ? timeZone : 'UTC';
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: safeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(new Date(epochMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  const hour = map.hour === 24 ? 0 : (map.hour ?? 0);
  return {
    year: map.year ?? 1970,
    month: map.month ?? 1,
    day: map.day ?? 1,
    hour,
    minute: map.minute ?? 0,
    second: map.second ?? 0,
  };
}

/**
 * Convert a wall-clock datetime in a specific IANA timezone to exact UTC epoch ms.
 * Uses iterative offset refinement so DST transitions are handled accurately.
 */
export function zonedWallTimeToEpochMs(
  year: number,
  month: number, // 1-12
  day: number, // 1-31
  hour: number,
  minute: number,
  second: number,
  millisecond: number,
  timeZone: string
): number {
  const desiredUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  let guess = desiredUtcMs;

  for (let i = 0; i < 4; i++) {
    const p = getZonedParts(guess, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, millisecond);
    const diff = desiredUtcMs - asUtc;
    guess += diff;
    if (diff === 0) break;
  }

  return guess;
}

/** Parse YYYY-MM-DDTHH:mm(:ss)?(.mmm)? string into epoch ms in a timezone. */
export function parseLocalDateTimeInZone(value: string, timeZone: string): number | null {
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] ? Number(m[6]) : 0;
  const ms = m[7] ? Number(m[7].padEnd(3, '0')) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  // Reject impossible calendar dates (e.g. Feb 30, Apr 31) instead of silently rolling over.
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }
  return zonedWallTimeToEpochMs(year, month, day, hour, minute, second, ms, timeZone);
}

/**
 * Compute the next upcoming New Year's midnight (Jan 1, 00:00:00.000) in the specified timezone.
 */
export function getNextNewYearTarget(nowMs: number, timeZone: string): {
  epochMs: number;
  year: number;
} {
  const current = getZonedParts(nowMs, timeZone);
  let targetYear = current.year + 1;
  let epochMs = zonedWallTimeToEpochMs(targetYear, 1, 1, 0, 0, 0, 0, timeZone);
  if (epochMs <= nowMs) {
    targetYear += 1;
    epochMs = zonedWallTimeToEpochMs(targetYear, 1, 1, 0, 0, 0, 0, timeZone);
  }
  return { epochMs, year: targetYear };
}

/** Format an epoch timestamp in a given timezone with optional milliseconds. */
export function formatDateTimeInZone(
  epochMs: number,
  timeZone: string,
  options?: { includeMs?: boolean; includeDate?: boolean; includeSeconds?: boolean }
): string {
  const includeMs = options?.includeMs ?? false;
  const includeDate = options?.includeDate ?? true;
  const includeSeconds = options?.includeSeconds ?? true;

  const d = new Date(epochMs);
  const datePart = includeDate
    ? new Intl.DateTimeFormat('en-US', {
        timeZone,
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(d)
    : '';

  const p = getZonedParts(epochMs, timeZone);
  const period = p.hour >= 12 ? 'PM' : 'AM';
  const hour12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const ms = ((Math.floor(epochMs) % 1000) + 1000) % 1000;

  let timePart = `${hour12}:${String(p.minute).padStart(2, '0')}`;
  if (includeSeconds) {
    timePart += `:${String(p.second).padStart(2, '0')}`;
  }
  if (includeMs) {
    timePart += `.${String(ms).padStart(3, '0')}`;
  }
  timePart += ` ${period}`;

  return includeDate ? `${datePart}, ${timePart}` : timePart;
}

/** Format short clock label for live local clock. */
export function formatClockMs(epochMs: number, timeZone: string): string {
  const p = getZonedParts(epochMs, timeZone);
  const period = p.hour >= 12 ? 'PM' : 'AM';
  const hour12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const ms = ((Math.floor(epochMs) % 1000) + 1000) % 1000;
  return `${String(hour12).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:${String(p.second).padStart(2, '0')}.${String(ms).padStart(3, '0')} ${period}`;
}

/** Format timezone short offset label (e.g., "GMT+05:30"). */
export function getTimezoneOffsetLabel(epochMs: number, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date(epochMs));
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/** Curated comprehensive list of IANA timezones, always ensuring local timezone is present. */
export function getTimezonesList(localTz: string): string[] {
  const curated = [
    'UTC',
    'Pacific/Honolulu',
    'America/Anchorage',
    'America/Los_Angeles',
    'America/Denver',
    'America/Chicago',
    'America/New_York',
    'America/Sao_Paulo',
    'America/Argentina/Buenos_Aires',
    'Europe/London',
    'Europe/Dublin',
    'Europe/Lisbon',
    'Europe/Paris',
    'Europe/Berlin',
    'Europe/Madrid',
    'Europe/Rome',
    'Europe/Amsterdam',
    'Europe/Stockholm',
    'Europe/Athens',
    'Europe/Istanbul',
    'Africa/Cairo',
    'Africa/Johannesburg',
    'Africa/Lagos',
    'Asia/Dubai',
    'Asia/Karachi',
    'Asia/Kolkata',
    'Asia/Dhaka',
    'Asia/Bangkok',
    'Asia/Singapore',
    'Asia/Hong_Kong',
    'Asia/Shanghai',
    'Asia/Seoul',
    'Asia/Tokyo',
    'Australia/Perth',
    'Australia/Sydney',
    'Pacific/Auckland',
    'Pacific/Kiritimati',
  ];

  // Try full browser list if available for total coverage
  const supported =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : curated;

  const set = new Set<string>([localTz, ...curated, ...supported]);
  return Array.from(set).filter(Boolean);
}

/** Format a YYYY-MM-DDTHH:mm:ss string for default custom event input (+10 minutes from now). */
export function formatDateTimeInputValue(epochMs: number, timeZone: string): string {
  const p = getZonedParts(epochMs, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:${String(p.second).padStart(2, '0')}`;
}

export function getTargetYear(epochMs: number, timeZone: string): number {
  return getZonedParts(epochMs, timeZone).year;
}
