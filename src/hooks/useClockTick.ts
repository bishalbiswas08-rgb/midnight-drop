import { useEffect, useState } from 'react';

/**
 * Isolated wall-clock ticker so only components displaying live millisecond
 * countdowns re-render at high frequency, keeping the rest of the studio idle.
 */
export function useClockTick(
  intervalMs: number,
  clockOffsetMs: number,
  enabled = true
): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    if (!enabled) return;

    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [intervalMs, clockOffsetMs, enabled]);

  return nowMs;
}
