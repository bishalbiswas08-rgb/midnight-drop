import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  formatDurationMs,
  formatShortDuration,
  getNextNewYearTarget,
  isValidTimezone,
  parseLocalDateTimeInZone,
  parseTimestampMs,
  splitCountdownMs,
  zonedWallTimeToEpochMs,
} from '../src/utils/time.ts';

test('clamp bounds values within min and max', () => {
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(clamp(42, 0, 100), 42);
  assert.equal(clamp(250, 0, 100), 100);
});

test('formatDurationMs formats sub-hour, hour+, and edge values', () => {
  assert.equal(formatDurationMs(0), '00:00.000');
  assert.equal(formatDurationMs(48123), '00:48.123');
  assert.equal(formatDurationMs(3_661_050), '1:01:01.050');
  assert.equal(formatDurationMs(-500), '00:00.000');
  assert.equal(formatShortDuration(125_900), '02:05');
});

test('parseTimestampMs accepts valid formats and rejects invalid input', () => {
  assert.equal(parseTimestampMs('01:23.500'), 83_500);
  assert.equal(parseTimestampMs('01:23.5'), 83_500);
  assert.equal(parseTimestampMs('1:02:03.004'), 3_723_004);
  assert.equal(parseTimestampMs('48'), 48_000);
  assert.equal(parseTimestampMs('48.25'), 48_250);
  assert.equal(parseTimestampMs(''), null);
  assert.equal(parseTimestampMs('01:99.000'), null);
  assert.equal(parseTimestampMs('abc'), null);
});

test('splitCountdownMs splits positive and negative durations cleanly', () => {
  const pos = splitCountdownMs((2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000 + 678);
  assert.equal(pos.isNegative, false);
  assert.equal(pos.days, 2);
  assert.equal(pos.hours, 3);
  assert.equal(pos.minutes, 4);
  assert.equal(pos.seconds, 5);
  assert.equal(pos.milliseconds, 678);

  const neg = splitCountdownMs(-1500);
  assert.equal(neg.isNegative, true);
  assert.equal(neg.seconds, 1);
  assert.equal(neg.milliseconds, 500);
});

test('isValidTimezone accepts real IANA zones and rejects invalid strings', () => {
  assert.equal(isValidTimezone('UTC'), true);
  assert.equal(isValidTimezone('Asia/Kolkata'), true);
  assert.equal(isValidTimezone('America/New_York'), true);
  assert.equal(isValidTimezone('Invalid/NotAZone'), false);
  assert.equal(isValidTimezone(''), false);
});

test('parseLocalDateTimeInZone rejects impossible calendar dates', () => {
  assert.equal(parseLocalDateTimeInZone('2027-02-30T12:00:00', 'UTC'), null);
  assert.equal(parseLocalDateTimeInZone('2027-04-31T00:00:00', 'UTC'), null);
  assert.equal(parseLocalDateTimeInZone('2026-13-01T00:00:00', 'UTC'), null);
  assert.equal(parseLocalDateTimeInZone('2028-02-29T00:00:00', 'UTC') !== null, true); // leap year
  assert.equal(parseLocalDateTimeInZone('2027-02-29T00:00:00', 'UTC'), null); // non-leap year
});

test('zonedWallTimeToEpochMs and getNextNewYearTarget respect timezones accurately', () => {
  // 2027-01-01 00:00:00 IST (UTC+05:30) == 2026-12-31 18:30:00 UTC
  const istMidnight = zonedWallTimeToEpochMs(2027, 1, 1, 0, 0, 0, 0, 'Asia/Kolkata');
  assert.equal(istMidnight, Date.UTC(2026, 11, 31, 18, 30, 0, 0));

  // Just before midnight in IST targets 2027; just after midnight targets 2028
  const before = getNextNewYearTarget(istMidnight - 1000, 'Asia/Kolkata');
  assert.equal(before.year, 2027);
  assert.equal(before.epochMs, istMidnight);

  const after = getNextNewYearTarget(istMidnight + 1000, 'Asia/Kolkata');
  assert.equal(after.year, 2028);
  assert.equal(after.epochMs, Date.UTC(2027, 11, 31, 18, 30, 0, 0));

  // 45-minute offset timezone (Asia/Kathmandu UTC+05:45)
  const ktmMidnight = zonedWallTimeToEpochMs(2027, 1, 1, 0, 0, 0, 0, 'Asia/Kathmandu');
  assert.equal(ktmMidnight, Date.UTC(2026, 11, 31, 18, 15, 0, 0));
});
