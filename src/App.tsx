import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AmbientBackground } from './components/AmbientBackground';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { StepIndicator } from './components/StepIndicator';
import { SongUploadSection } from './components/SongUploadSection';
import { WaveformDropSection } from './components/WaveformDropSection';
import { SyncSettingsSection } from './components/SyncSettingsSection';
import { CountdownArmSection } from './components/CountdownArmSection';
import { HowItWorksModal } from './components/HowItWorksModal';
import { TestModeDrawer } from './components/TestModeDrawer';
import { CalibrationModal } from './components/CalibrationModal';
import { CelebrationOverlay } from './components/CelebrationOverlay';
import { audioEngine } from './services/audioEngine';
import { syncWithTimeServer } from './services/clockSync';
import { analyzeBeatDrops } from './utils/beatDropDetector';
import { extractAudioMetadata } from './utils/audioMetadata';
import { createDemoArtworkDataUrl, generateDemoSongFile } from './utils/demoSong';
import {
  clearLastSong,
  loadLastSong,
  loadPreferences,
  saveLastSong,
  savePreferences,
  updateLastSongDropMs,
} from './utils/storage';
import {
  clamp,
  detectLocalTimezone,
  formatDateTimeInputValue,
  formatDurationMs,
  getNextNewYearTarget,
  parseLocalDateTimeInZone,
} from './utils/time';
import type {
  AppPhase,
  AudioAnalysisResult,
  ClockSyncState,
  LatencyMode,
  SongMetadata,
  StoredPreferences,
  TargetMode,
} from './types/midnight';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

const SUPPORTED_EXT_RE = /\.(mp3|wav|wave|m4a|mp4|aac|ogg|oga|opus|flac|webm|weba|aiff|aif)$/i;

export function App() {
  const localTimezone = useMemo(() => detectLocalTimezone(), []);
  const initialPrefs = useMemo<StoredPreferences>(() => loadPreferences(), []);

  // Preferences & Target state
  const [targetMode, setTargetMode] = useState<TargetMode>(
    initialPrefs.targetMode === 'test' ? 'new-year' : initialPrefs.targetMode
  );
  const [timezone, setTimezone] = useState<string>(initialPrefs.timezone || localTimezone);
  const [customEventTitle, setCustomEventTitle] = useState<string>(initialPrefs.customEventTitle);
  const [customEventDateTimeLocal, setCustomEventDateTimeLocal] = useState<string>(
    initialPrefs.customEventDateTimeLocal
  );
  const [latencyMode, setLatencyMode] = useState<LatencyMode>(initialPrefs.latencyMode);
  const [manualLatencyMs, setManualLatencyMs] = useState<number>(initialPrefs.manualLatencyMs);
  const [volume, setVolume] = useState<number>(initialPrefs.volume);
  const [muted, setMuted] = useState<boolean>(false);

  // Test mode active target
  const [testTargetEpochMs, setTestTargetEpochMs] = useState<number | null>(null);
  const [lastTestDurationSec, setLastTestDurationSec] = useState<15 | 30 | 60>(15);

  // Song & DSP state
  const [song, setSong] = useState<SongMetadata | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [analysis, setAnalysis] = useState<AudioAnalysisResult | null>(null);
  const [dropMs, setDropMs] = useState<number>(initialPrefs.lastDropMs ?? 0);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStage, setAnalysisStage] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Engine & Reliability state
  const [audioState, setAudioState] = useState<AudioContextState | 'uninitialized'>(() =>
    audioEngine.getState()
  );
  const [clockSync, setClockSync] = useState<ClockSyncState>({
    status: 'local',
    offsetMs: 0,
    rttMs: null,
    uncertaintyMs: null,
    samplesUsed: 0,
    lastSyncedAtMs: null,
    error: null,
  });
  const clockOffsetRef = useRef(0);
  clockOffsetRef.current = clockSync.status === 'synced' ? clockSync.offsetMs : 0;

  const [isArmed, setIsArmed] = useState(false);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [celebrationIsTest, setCelebrationIsTest] = useState(false);
  const [driftMs, setDriftMs] = useState<number | null>(null);
  const [wakeLockStatus, setWakeLockStatus] = useState<
    'active' | 'unsupported' | 'inactive' | 'error'
  >(() =>
    typeof navigator !== 'undefined' && 'wakeLock' in navigator ? 'inactive' : 'unsupported'
  );
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  // Live clock tick
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Modals & UI chrome
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);
  const [isTestDrawerOpen, setIsTestDrawerOpen] = useState(false);
  const [isCalibrationOpen, setIsCalibrationOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; tone: 'info' | 'success' | 'warn' } | null>(
    null
  );

  // Refs for scheduler loop
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const artworkUrlRef = useRef<string | null>(null);
  const committedWindowRef = useRef(false);
  const scheduledAnchorRef = useRef<{ epochMs: number; ctxTime: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const analysisRunIdRef = useRef(0);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const syncedNowMs = useCallback(() => Date.now() + clockOffsetRef.current, []);

  // Persist preferences to localStorage
  useEffect(() => {
    savePreferences({
      latencyMode,
      manualLatencyMs,
      timezone,
      volume,
      customEventTitle,
      customEventDateTimeLocal,
      targetMode: targetMode === 'test' ? 'new-year' : targetMode,
      lastDropMs: dropMs,
    });
  }, [
    latencyMode,
    manualLatencyMs,
    timezone,
    volume,
    customEventTitle,
    customEventDateTimeLocal,
    targetMode,
    dropMs,
  ]);

  // Apply volume/mute to Web Audio engine
  useEffect(() => {
    audioEngine.setVolume(volume, muted);
  }, [volume, muted]);

  // Subscribe to AudioContext state changes
  useEffect(() => {
    return audioEngine.subscribeState(setAudioState);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Close open modals cleanly with Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isHowItWorksOpen) setIsHowItWorksOpen(false);
      else if (isTestDrawerOpen) setIsTestDrawerOpen(false);
      else if (isCalibrationOpen) setIsCalibrationOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHowItWorksOpen, isTestDrawerOpen, isCalibrationOpen]);

  // Smooth live clock ticker (33ms ≈ 30fps for crisp millisecond updates with low overhead)
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(syncedNowMs());
    }, 33);
    return () => window.clearInterval(id);
  }, [syncedNowMs]);

  // Run clock sync once silently on mount
  const handleSyncClock = useCallback(async (silent = false) => {
    setClockSync((prev) => ({ ...prev, status: 'syncing', error: null }));
    const res = await syncWithTimeServer('/api/time', 5);
    setClockSync(res);
    if (!silent) {
      if (res.status === 'synced') {
        showToast(
          `Clock synced (offset ${res.offsetMs >= 0 ? '+' : ''}${res.offsetMs.toFixed(1)} ms, ±${res.uncertaintyMs?.toFixed(1)} ms bound)`,
          'success'
        );
      } else {
        showToast('Time server unavailable — using local device clock.', 'warn');
      }
    }
  }, [showToast]);

  useEffect(() => {
    void handleSyncClock(true);
  }, [handleSyncClock]);

  // Wake Lock management
  const acquireWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      setWakeLockStatus('unsupported');
      return;
    }
    try {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        setWakeLockStatus('active');
        return;
      }
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockStatus('active');
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockStatus('inactive');
        }
      });
    } catch {
      setWakeLockStatus('error');
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore
      }
      wakeLockRef.current = null;
    }
    setWakeLockStatus((prev) => (prev === 'unsupported' ? 'unsupported' : 'inactive'));
  }, []);

  // Re-run beat drop analysis on current AudioBuffer
  const runAnalysis = useCallback(
    async (buffer: AudioBuffer, preferredDropMs?: number) => {
      const runId = ++analysisRunIdRef.current;
      setIsAnalyzing(true);
      setAnalysisProgress(4);
      setAnalysisStage('Starting DSP analyzer...');
      try {
        const result = await analyzeBeatDrops(buffer, (pct, stage) => {
          if (analysisRunIdRef.current === runId) {
            setAnalysisProgress(pct);
            setAnalysisStage(stage);
          }
        });
        if (analysisRunIdRef.current !== runId) return;
        setAnalysis(result);

        if (typeof preferredDropMs === 'number' && preferredDropMs > 0) {
          const clamped = clamp(preferredDropMs, 0, Math.round(buffer.duration * 1000));
          setDropMs(clamped);
        } else if (result.candidates.length > 0) {
          setDropMs(result.candidates[0].timestampMs);
          void updateLastSongDropMs(result.candidates[0].timestampMs);
        }
      } catch {
        if (analysisRunIdRef.current === runId) {
          showToast('Beat analysis failed — you can still pick a drop manually on the waveform.', 'warn');
        }
      } finally {
        if (analysisRunIdRef.current === runId) {
          setIsAnalyzing(false);
        }
      }
    },
    [showToast]
  );

  // Clean up artwork URL
  const replaceArtworkUrl = useCallback((newUrl: string | null) => {
    if (artworkUrlRef.current && artworkUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(artworkUrlRef.current);
    }
    artworkUrlRef.current = newUrl;
  }, []);

  // Disarm helper
  const disarmAll = useCallback(
    (stopAudio = true) => {
      setIsArmed(false);
      committedWindowRef.current = false;
      scheduledAnchorRef.current = null;
      setDriftMs(null);
      if (stopAudio) {
        audioEngine.cancelScheduled();
      }
      audioEngine.stopKeepalive();
      void releaseWakeLock();
    },
    [releaseWakeLock]
  );

  // Load any uploaded File or restored Blob
  const loadAudioBlob = useCallback(
    async (
      blob: Blob,
      fileName: string,
      opts?: {
        isDemo?: boolean;
        artworkUrlOverride?: string | null;
        overrideTitle?: string;
        overrideArtist?: string;
        overrideAlbum?: string;
        preferredDropMs?: number;
        skipPersist?: boolean;
        scrollToDrop?: boolean;
      }
    ) => {
      setUploadError(null);
      setIsDecoding(true);
      disarmAll(true);
      setIsCelebrating(false);
      setTestTargetEpochMs(null);

      try {
        const [decoded, tags] = await Promise.all([
          audioEngine.decodeFile(blob),
          opts?.isDemo
            ? Promise.resolve({
                title: opts.overrideTitle ?? 'Midnight Pulse (Demo)',
                artist: opts.overrideArtist ?? 'Midnight Drop Studio',
                album: opts.overrideAlbum ?? 'Original Web Audio Synth',
                artworkBlob: null,
              })
            : extractAudioMetadata(blob, fileName),
        ]);

        let artworkUrl: string | null = opts?.artworkUrlOverride ?? null;
        if (!artworkUrl && tags.artworkBlob) {
          artworkUrl = URL.createObjectURL(tags.artworkBlob);
        }
        replaceArtworkUrl(artworkUrl);

        const metadata: SongMetadata = {
          title: opts?.overrideTitle ?? tags.title,
          artist: opts?.overrideArtist ?? tags.artist,
          album: opts?.overrideAlbum ?? tags.album,
          artworkUrl,
          fileName,
          fileSize: blob.size,
          mimeType: blob.type || 'audio/mpeg',
          durationMs: Math.round(decoded.duration * 1000),
          sampleRate: decoded.sampleRate,
          channels: decoded.numberOfChannels,
          isDemo: opts?.isDemo,
        };

        setSong(metadata);
        setAudioBuffer(decoded);
        setAnalysis(null);
        setDropMs(opts?.preferredDropMs ?? Math.round(decoded.duration * 350));

        if (!opts?.skipPersist) {
          void saveLastSong({
            blob,
            fileName,
            mimeType: metadata.mimeType,
            title: metadata.title,
            artist: metadata.artist,
            album: metadata.album,
            artworkBlob: tags.artworkBlob,
            isDemo: Boolean(opts?.isDemo),
            dropMs: opts?.preferredDropMs ?? 0,
          });
        }

        if (opts?.scrollToDrop) {
          window.setTimeout(() => {
            document.getElementById('step-drop')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        }

        void runAnalysis(decoded, opts?.preferredDropMs);
        showToast(`Loaded "${metadata.title}" — analyzing beat drops...`, 'success');
      } catch {
        setUploadError(
          'This file could not be decoded as audio. Please upload a valid MP3, WAV, M4A, OGG, AAC, or FLAC file.'
        );
      } finally {
        setIsDecoding(false);
      }
    },
    [disarmAll, replaceArtworkUrl, runAnalysis, showToast]
  );

  // Restore last saved song from IndexedDB silently on mount
  useEffect(() => {
    let active = true;
    void loadLastSong().then((record) => {
      if (!active || !record || !record.blob) return;
      let artworkUrl: string | null = null;
      if (record.isDemo) {
        artworkUrl = createDemoArtworkDataUrl();
      } else if (record.artworkBlob) {
        artworkUrl = URL.createObjectURL(record.artworkBlob);
      }
      void loadAudioBlob(record.blob, record.fileName, {
        isDemo: record.isDemo,
        artworkUrlOverride: artworkUrl,
        overrideTitle: record.title,
        overrideArtist: record.artist,
        overrideAlbum: record.album,
        preferredDropMs: record.dropMs > 0 ? record.dropMs : undefined,
        skipPersist: true,
        scrollToDrop: false,
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileSelected = useCallback(
    (file: File) => {
      const looksAudio = file.type.startsWith('audio/') || SUPPORTED_EXT_RE.test(file.name);
      if (!looksAudio) {
        setUploadError(
          `"${file.name}" does not look like a supported audio format. Please choose an MP3, WAV, M4A, OGG, AAC, FLAC, or WebM audio file.`
        );
        return;
      }
      if (file.size === 0) {
        setUploadError(`"${file.name}" appears to be empty (0 bytes).`);
        return;
      }
      void loadAudioBlob(file, file.name, { scrollToDrop: true });
    },
    [loadAudioBlob]
  );

  const handleTryDemo = useCallback(async () => {
    if (isDemoLoading) return;
    setIsDemoLoading(true);
    setUploadError(null);
    try {
      const demo = await generateDemoSongFile();
      await loadAudioBlob(demo.file, demo.file.name, {
        isDemo: true,
        artworkUrlOverride: demo.artworkUrl,
        overrideTitle: 'Midnight Pulse (Demo)',
        overrideArtist: 'Midnight Drop Studio',
        overrideAlbum: 'Original Web Audio Synth · 120 BPM',
        preferredDropMs: demo.dropHintMs,
        scrollToDrop: true,
      });
    } catch {
      showToast('Could not synthesize demo track in this browser.', 'warn');
    } finally {
      setIsDemoLoading(false);
    }
  }, [isDemoLoading, loadAudioBlob, showToast]);

  const handleClearSong = useCallback(() => {
    disarmAll(true);
    audioEngine.clearBuffer();
    replaceArtworkUrl(null);
    setSong(null);
    setAudioBuffer(null);
    setAnalysis(null);
    setDropMs(0);
    setIsCelebrating(false);
    setTestTargetEpochMs(null);
    void clearLastSong();
    showToast('Song removed.', 'info');
  }, [disarmAll, replaceArtworkUrl, showToast]);

  const handleChangeDropMs = useCallback(
    (nextMs: number) => {
      const maxMs = song ? song.durationMs : 600000;
      const clamped = clamp(Math.round(nextMs), 0, maxMs);
      setDropMs(clamped);
      void updateLastSongDropMs(clamped);
    },
    [song]
  );

  // Target calculations
  const nyeTarget = useMemo(() => {
    // Re-evaluate only on day/minute boundaries or timezone change
    return getNextNewYearTarget(nowMs, timezone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(nowMs / 60000), timezone]);

  const { targetEpochMs, targetLabel, celebrationHeadline } = useMemo(() => {
    if (targetMode === 'test' && testTargetEpochMs !== null) {
      return {
        targetEpochMs: testTargetEpochMs,
        targetLabel: 'Test Midnight',
        celebrationHeadline: `HAPPY NEW YEAR ${nyeTarget.year}`,
      };
    }
    if (targetMode === 'custom-event') {
      const parsed = parseLocalDateTimeInZone(customEventDateTimeLocal, timezone);
      const fallback = Date.now() + 10 * 60 * 1000;
      const epoch = parsed ?? fallback;
      const title = customEventTitle.trim() || 'CELEBRATION TIME';
      return {
        targetEpochMs: epoch,
        targetLabel: title,
        celebrationHeadline: title.toUpperCase(),
      };
    }
    return {
      targetEpochMs: nyeTarget.epochMs,
      targetLabel: `New Year ${nyeTarget.year}`,
      celebrationHeadline: `HAPPY NEW YEAR ${nyeTarget.year}`,
    };
  }, [targetMode, testTargetEpochMs, nyeTarget, customEventDateTimeLocal, timezone, customEventTitle]);

  const latencyInfo = useMemo(
    () => audioEngine.getLatencyInfo(latencyMode, manualLatencyMs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [latencyMode, manualLatencyMs, audioState]
  );

  const playbackStartEpochMs = useMemo(
    () => targetEpochMs - dropMs - latencyInfo.effectiveTotalMs,
    [targetEpochMs, dropMs, latencyInfo.effectiveTotalMs]
  );

  // Core precision Web Audio scheduler loop while armed
  useEffect(() => {
    if (!isArmed || !song || !audioBuffer || isCelebrating) return;

    const evaluate = () => {
      const now = syncedNowMs();
      const msToTarget = targetEpochMs - now;
      const msToStart = playbackStartEpochMs - now;

      // Exact celebration trigger
      if (msToTarget <= 0) {
        // Ensure music is playing if user armed right as it crossed
        if (!committedWindowRef.current && msToTarget > -song.durationMs) {
          const offsetSec = clamp((now - playbackStartEpochMs) / 1000, 0, Math.max(0, audioBuffer.duration - 0.05));
          try {
            audioEngine.schedulePlayback(0, offsetSec);
            committedWindowRef.current = true;
          } catch {
            // Safe ignore
          }
        }
        setCelebrationIsTest(targetMode === 'test');
        setIsCelebrating(true);
        return;
      }

      // Compute drift between wall clock and AudioContext clock
      if (scheduledAnchorRef.current) {
        const wallElapsed = now - scheduledAnchorRef.current.epochMs;
        const ctxElapsed =
          (audioEngine.getCurrentCtxTime() - scheduledAnchorRef.current.ctxTime) * 1000;
        setDriftMs(Math.round((wallElapsed - ctxElapsed) * 10) / 10);
      }

      // If start time already passed (Test mode or late jump-in), launch immediately at exact offset
      if (msToStart <= 0 && !committedWindowRef.current) {
        const offsetSec = (now - playbackStartEpochMs) / 1000;
        if (offsetSec < audioBuffer.duration - 0.05) {
          try {
            const sched = audioEngine.schedulePlayback(0, offsetSec);
            committedWindowRef.current = true;
            scheduledAnchorRef.current = { epochMs: now, ctxTime: sched.startCtxTime };
          } catch {
            // Ignore
          }
        }
        return;
      }

      // Commit sample-accurate hardware AudioContext scheduling inside final 2.5s window
      if (msToStart > 0 && msToStart <= 2500 && !committedWindowRef.current) {
        try {
          const delaySec = msToStart / 1000;
          const sched = audioEngine.schedulePlayback(delaySec, 0);
          committedWindowRef.current = true;
          scheduledAnchorRef.current = {
            epochMs: playbackStartEpochMs,
            ctxTime: sched.startCtxTime,
          };
        } catch {
          // Retry next tick
        }
      }
    };

    evaluate();
    const intervalId = window.setInterval(evaluate, 100);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
        if (audioEngine.getState() === 'suspended') {
          showToast('Audio context suspended while away — tap Resume Audio Engine!', 'warn');
        }
        // If we haven't started playing yet, re-anchor against current wall clock
        if (syncedNowMs() < playbackStartEpochMs - 100 && !audioEngine.hasScheduledStarted()) {
          audioEngine.cancelScheduled();
          committedWindowRef.current = false;
        }
        evaluate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    isArmed,
    song,
    audioBuffer,
    isCelebrating,
    targetEpochMs,
    playbackStartEpochMs,
    syncedNowMs,
    targetMode,
    acquireWakeLock,
    showToast,
  ]);

  // Arm Midnight Drop handler (explicit user gesture unlocks Web Audio)
  const handleArm = useCallback(async () => {
    if (!song || !audioBuffer) return;
    try {
      await audioEngine.resumeContext();
    } catch {
      showToast('Browser blocked audio unlock. Click anywhere and try Arm again.', 'warn');
      return;
    }

    const now = syncedNowMs();
    if (targetEpochMs <= now) {
      showToast('Target time has already passed. Pick a future time or use Test Mode.', 'warn');
      return;
    }

    audioEngine.stopPreview();
    audioEngine.startKeepalive();
    committedWindowRef.current = false;
    scheduledAnchorRef.current = {
      epochMs: now,
      ctxTime: audioEngine.getCurrentCtxTime(),
    };
    setIsCelebrating(false);
    setIsArmed(true);
    void acquireWakeLock();

    if (playbackStartEpochMs <= now) {
      showToast('Jumping straight in at exact sync position!', 'success');
    } else {
      showToast('Midnight Drop armed! Keep this tab open and awake.', 'success');
    }
  }, [song, audioBuffer, syncedNowMs, targetEpochMs, playbackStartEpochMs, acquireWakeLock, showToast]);

  const handleJumpInNow = useCallback(async () => {
    await handleArm();
  }, [handleArm]);

  const handleStartTest = useCallback(
    async (seconds: 15 | 30 | 60) => {
      if (!song || !audioBuffer) {
        setIsTestDrawerOpen(true);
        return;
      }
      try {
        await audioEngine.resumeContext();
      } catch {
        showToast('Could not start audio context. Please try again.', 'warn');
        return;
      }
      audioEngine.stopPreview();
      audioEngine.cancelScheduled();
      audioEngine.startKeepalive();

      const now = syncedNowMs();
      const target = now + seconds * 1000;
      setLastTestDurationSec(seconds);
      setTargetMode('test');
      setTestTargetEpochMs(target);
      setCelebrationIsTest(true);
      setIsCelebrating(false);
      committedWindowRef.current = false;
      scheduledAnchorRef.current = {
        epochMs: now,
        ctxTime: audioEngine.getCurrentCtxTime(),
      };
      setIsArmed(true);
      void acquireWakeLock();

      document.getElementById('step-arm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast(`${seconds}s test countdown started! Drop hits at 00:00.000`, 'success');
    },
    [song, audioBuffer, syncedNowMs, acquireWakeLock, showToast]
  );

  const handleReplayCelebration = useCallback(() => {
    if (celebrationIsTest || targetMode === 'test') {
      void handleStartTest(lastTestDurationSec);
    } else {
      // Replay from 15s before drop into celebration
      void handleStartTest(15);
    }
  }, [celebrationIsTest, targetMode, lastTestDurationSec, handleStartTest]);

  const handleExitCelebration = useCallback(() => {
    setIsCelebrating(false);
    disarmAll(true);
    if (targetMode === 'test') {
      setTargetMode('new-year');
      setTestTargetEpochMs(null);
    }
  }, [disarmAll, targetMode]);

  const handleFineTuneFromCelebration = useCallback(
    (deltaMs: number) => {
      if (!song) return;
      const next = clamp(dropMs + deltaMs, 0, song.durationMs);
      setDropMs(next);
      void updateLastSongDropMs(next);
      showToast(
        `Drop timestamp adjusted ${deltaMs > 0 ? '+' : '−'}${Math.abs(deltaMs)}ms (${formatDurationMs(next)}). Hit Replay to verify!`,
        'info'
      );
    },
    [song, dropMs, showToast]
  );

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Fullscreen mode is blocked or unsupported in this browser.', 'warn');
    }
  }, [showToast]);

  const handleResumeAudio = useCallback(async () => {
    try {
      await audioEngine.resumeContext();
      showToast('Audio engine resumed!', 'success');
    } catch {
      showToast('Could not resume audio context — tap the page and try again.', 'warn');
    }
  }, [showToast]);

  const handleOpenCustomEvent = useCallback(() => {
    setTargetMode('custom-event');
    setCustomEventDateTimeLocal(formatDateTimeInputValue(syncedNowMs() + 10 * 60 * 1000, timezone));
    window.setTimeout(() => {
      document.getElementById('step-sync')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, [syncedNowMs, timezone]);

  // Derived app phase
  const msUntilStart = playbackStartEpochMs - nowMs;
  const msUntilTarget = targetEpochMs - nowMs;
  const phase: AppPhase = isCelebrating
    ? 'celebrating'
    : isArmed
      ? msUntilStart <= 0
        ? 'armed-playing'
        : 'armed-waiting'
      : msUntilTarget <= 0
        ? 'target-passed'
        : msUntilStart <= 0
          ? 'late-missed-start'
          : 'idle';

  const isFinalTenSeconds = isArmed && !isCelebrating && msUntilTarget > 0 && msUntilTarget <= 10000;
  const finalTenValue = Math.max(1, Math.min(10, Math.ceil(msUntilTarget / 1000)));
  const nyeRemainingMs = nyeTarget.epochMs - nowMs;

  return (
    <div className="relative min-h-screen bg-[#050508] text-white">
      <AmbientBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onOpenHowItWorks={() => setIsHowItWorksOpen(true)}
          onOpenTestMode={() => setIsTestDrawerOpen(true)}
          onScrollTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          isArmed={isArmed}
        />

        <main className="flex-1">
          <HeroSection
            nyeRemainingMs={nyeRemainingMs}
            nyeYear={nyeTarget.year}
            timezone={timezone}
            onChooseSong={() => {
              document.getElementById('step-upload')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              if (!song) {
                window.setTimeout(() => fileInputRef.current?.click(), 380);
              }
            }}
            onTryDemo={() => void handleTryDemo()}
            isDemoLoading={isDemoLoading}
            hasSong={Boolean(song)}
            envelope={analysis?.envelope ?? null}
          />

          <StepIndicator
            hasSong={Boolean(song)}
            hasDrop={Boolean(song && dropMs >= 0)}
            isArmed={isArmed}
            isCelebrating={isCelebrating}
            onJumpTo={(id) =>
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          />

          <SongUploadSection
            song={song}
            estimatedBpm={analysis?.estimatedBpm ?? null}
            isDecoding={isDecoding}
            isDemoLoading={isDemoLoading}
            error={uploadError}
            onFileSelected={handleFileSelected}
            onTryDemo={() => void handleTryDemo()}
            onClearSong={handleClearSong}
            fileInputRef={fileInputRef}
          />

          <WaveformDropSection
            song={song}
            audioBuffer={audioBuffer}
            analysis={analysis}
            isAnalyzing={isAnalyzing}
            analysisProgress={analysisProgress}
            analysisStage={analysisStage}
            dropMs={dropMs}
            onChangeDropMs={handleChangeDropMs}
            onReanalyze={() => {
              if (audioBuffer) void runAnalysis(audioBuffer);
            }}
            isArmed={isArmed}
            onRequestSong={() => fileInputRef.current?.click()}
            onTryDemo={() => void handleTryDemo()}
          />

          <SyncSettingsSection
            targetMode={targetMode}
            onChangeTargetMode={(mode) => {
              if (isArmed) disarmAll(true);
              setTargetMode(mode);
              if (mode !== 'test') setTestTargetEpochMs(null);
            }}
            timezone={timezone}
            localTimezone={localTimezone}
            onChangeTimezone={(tz) => {
              if (isArmed) disarmAll(true);
              setTimezone(tz);
            }}
            customEventTitle={customEventTitle}
            onChangeCustomEventTitle={setCustomEventTitle}
            customEventDateTimeLocal={customEventDateTimeLocal}
            onChangeCustomEventDateTimeLocal={setCustomEventDateTimeLocal}
            targetEpochMs={targetEpochMs}
            targetLabel={targetLabel}
            playbackStartEpochMs={playbackStartEpochMs}
            dropTimestampMs={dropMs}
            latencyInfo={latencyInfo}
            onChangeLatencyMode={(mode) => setLatencyMode(mode)}
            onChangeManualLatencyMs={(ms) => setManualLatencyMs(clamp(ms, 0, 2000))}
            onOpenCalibration={() => setIsCalibrationOpen(true)}
            clockSync={clockSync}
            onSyncClock={() => void handleSyncClock(false)}
            onStartQuickTest={(s) => void handleStartTest(s)}
            hasSong={Boolean(song)}
            nowMs={nowMs}
          />

          <CountdownArmSection
            song={song}
            dropMs={dropMs}
            targetEpochMs={targetEpochMs}
            targetLabel={targetLabel}
            playbackStartEpochMs={playbackStartEpochMs}
            timezone={timezone}
            nowMs={nowMs}
            phase={phase}
            isArmed={isArmed}
            audioState={audioState}
            clockSync={clockSync}
            latencyInfo={latencyInfo}
            driftMs={driftMs}
            wakeLockStatus={wakeLockStatus}
            volume={volume}
            muted={muted}
            onChangeVolume={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onArm={() => void handleArm()}
            onDisarm={() => {
              disarmAll(true);
              showToast('Countdown disarmed.', 'info');
            }}
            onJumpInNow={() => void handleJumpInNow()}
            onResumeAudio={() => void handleResumeAudio()}
            onEnterFullscreen={() => void handleToggleFullscreen()}
            isFullscreen={isFullscreen}
            isFinalTenSeconds={isFinalTenSeconds}
            finalTenValue={finalTenValue}
          />
        </main>

        <footer className="border-t border-white/[0.06] bg-[#050508]/70 px-4 py-6 text-center text-xs text-white/45 backdrop-blur-md">
          <p className="font-display font-medium text-white/70">
            Midnight Drop — Your favorite song. Your perfect moment. Exactly at midnight.
          </p>
          <p className="mt-1">
            All uploaded audio is decoded and analyzed strictly in your browser. Zero server uploads.
          </p>
        </footer>
      </div>

      {/* Modals & Fullscreen Celebration */}
      <HowItWorksModal open={isHowItWorksOpen} onClose={() => setIsHowItWorksOpen(false)} />

      <TestModeDrawer
        open={isTestDrawerOpen}
        onClose={() => setIsTestDrawerOpen(false)}
        hasSong={Boolean(song)}
        songTitle={song?.title ?? null}
        dropMs={dropMs}
        isDemoLoading={isDemoLoading}
        onTryDemo={() => void handleTryDemo()}
        onStartTest={(s) => void handleStartTest(s)}
        onOpenCustomEvent={handleOpenCustomEvent}
      />

      <CalibrationModal
        open={isCalibrationOpen}
        onClose={() => setIsCalibrationOpen(false)}
        latencyMode={latencyMode}
        manualLatencyMs={manualLatencyMs}
        reportedLatencyMs={latencyInfo.reportedTotalMs}
        onApply={(mode, ms) => {
          setLatencyMode(mode);
          setManualLatencyMs(ms);
          showToast(
            `Latency updated (${mode === 'manual-only' ? 'Manual Total' : 'Auto+Manual'}: ${ms} ms).`,
            'success'
          );
        }}
      />

      <CelebrationOverlay
        open={isCelebrating}
        headline={celebrationHeadline}
        subtitle={
          song
            ? `Now playing "${song.title}" by ${song.artist}`
            : 'Welcome to the new chapter'
        }
        isTestMode={celebrationIsTest}
        volume={volume}
        muted={muted}
        onChangeVolume={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onReplay={handleReplayCelebration}
        onExit={handleExitCelebration}
        onFineTuneDrop={handleFineTuneFromCelebration}
        currentDropMs={dropMs}
      />

      {/* Non-intrusive toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className={`fixed bottom-5 right-5 z-[80] max-w-sm rounded-2xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-xl ${
              toast.tone === 'success'
                ? 'border-emerald-400/40 bg-[#071912]/90 text-emerald-100'
                : toast.tone === 'warn'
                  ? 'border-amber-400/45 bg-[#1b1407]/90 text-amber-100'
                  : 'border-[#00E5FF]/35 bg-[#07131a]/90 text-[#dffbff]'
            }`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
