import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export type WakeLockStatus = 'active' | 'unsupported' | 'inactive' | 'error';

export function useWakeLock() {
  const [status, setStatus] = useState<WakeLockStatus>(() =>
    typeof navigator !== 'undefined' && 'wakeLock' in navigator ? 'inactive' : 'unsupported'
  );
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const acquire = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      setStatus('unsupported');
      return;
    }
    try {
      if (sentinelRef.current && !sentinelRef.current.released) {
        setStatus('active');
        return;
      }
      const sentinel = await nav.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setStatus('active');
      sentinel.addEventListener?.('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setStatus('inactive');
        }
      });
    } catch {
      setStatus('error');
    }
  }, []);

  const release = useCallback(async () => {
    if (sentinelRef.current) {
      try {
        await sentinelRef.current.release();
      } catch {
        // Ignore if already released by the browser
      }
      sentinelRef.current = null;
    }
    setStatus((prev) => (prev === 'unsupported' ? 'unsupported' : 'inactive'));
  }, []);

  // Ensure wake lock is released on unmount
  useEffect(() => {
    return () => {
      const s = sentinelRef.current;
      sentinelRef.current = null;
      if (s && !s.released) {
        void s.release().catch(() => undefined);
      }
    };
  }, []);

  return { wakeLockStatus: status, acquireWakeLock: acquire, releaseWakeLock: release };
}
