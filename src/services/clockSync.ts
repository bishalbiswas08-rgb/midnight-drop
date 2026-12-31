import type { ClockSyncState } from '../types/midnight';

interface TimeSample {
  rttMs: number;
  offsetMs: number;
}

/**
 * Perform NTP-style multi-sample round-trip clock synchronization against `/api/time`.
 * Filters outliers by keeping the lowest-RTT samples so reported uncertainty is honest.
 * Falls back gracefully to local system clock if the endpoint is unreachable (e.g. static host).
 */
export async function syncWithTimeServer(
  endpoint = '/api/time',
  sampleCount = 5
): Promise<ClockSyncState> {
  const samples: TimeSample[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const t0Perf = performance.now();
    const t0Epoch = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${endpoint}?r=${Math.random().toString(36).slice(2)}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const t1Perf = performance.now();
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { serverTimeMs?: unknown };
      if (typeof data.serverTimeMs !== 'number' || !Number.isFinite(data.serverTimeMs)) {
        throw new Error('Invalid server time payload');
      }

      const rttMs = Math.max(0, t1Perf - t0Perf);
      const localMidEpoch = t0Epoch + rttMs / 2;
      const offsetMs = data.serverTimeMs - localMidEpoch;
      samples.push({ rttMs, offsetMs });
    } catch {
      // Continue remaining samples unless all fail
    }
    if (i < sampleCount - 1) {
      await new Promise((r) => setTimeout(r, 80));
    }
  }

  if (samples.length === 0) {
    return {
      status: 'fallback',
      offsetMs: 0,
      rttMs: null,
      uncertaintyMs: null,
      samplesUsed: 0,
      lastSyncedAtMs: null,
      error: 'Time server unavailable — using local device clock.',
    };
  }

  // Sort by lowest RTT (best symmetry) and average the top half
  samples.sort((a, b) => a.rttMs - b.rttMs);
  const keepCount = Math.max(1, Math.min(3, Math.ceil(samples.length / 2)));
  const best = samples.slice(0, keepCount);
  const avgOffset = best.reduce((acc, s) => acc + s.offsetMs, 0) / best.length;
  const bestRtt = best[0].rttMs;
  const avgRtt = best.reduce((acc, s) => acc + s.rttMs, 0) / best.length;

  return {
    status: 'synced',
    offsetMs: Math.round(avgOffset * 10) / 10,
    rttMs: Math.round(avgRtt * 10) / 10,
    uncertaintyMs: Math.max(0.5, Math.round((bestRtt / 2) * 10) / 10),
    samplesUsed: best.length,
    lastSyncedAtMs: Date.now(),
    error: null,
  };
}
