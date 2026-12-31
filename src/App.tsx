import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AmbientBackground } from './components/AmbientBackground';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { StepIndicator } from './components/StepIndicator';
import { SongUploadSection } from './components/SongUploadSection';
import { WaveformDropSection } from './components/WaveformDropSection';
import { LyricsSyncPanel } from './components/LyricsSyncPanel';
import { SyncSettingsSection } from './components/SyncSettingsSection';
import { CountdownArmSection } from './components/CountdownArmSection';
import { HowItWorksModal } from './components/HowItWorksModal';
import { TestModeDrawer } from './components/TestModeDrawer';
import { CalibrationModal } from './components/CalibrationModal';
import { CelebrationOverlay } from './components/CelebrationOverlay';
import { SpotifyNyePlayer } from './components/SpotifyNyePlayer';
import { Toast, type ToastMessage } from './components/Toast';
import { Logo } from './components/Logo';
import { useTheme } from './hooks/useTheme';
import { useWakeLock } from './hooks/useWakeLock';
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
  AudioAnalysisResult,
  ClockSyncState,
  LatencyMode,
  SongMetadata,
  StoredPreferences,
  TargetMode,
} from './types/midnight';

interface ArmedSnapshot {
  targetEpochMs: number;
  playbackStartEpochMs: number;
  targetLabel: string;
  celebrationHeadline: string;
  targetMode: TargetMode;
}

const SUPPORTED_EXT_RE = /\.(mp3|wav|wave|m4a|mp4|aac|ogg|oga|opus|flac|webm|weba|aiff|aif)$/i;
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB safety guard for in-browser decoding

export function App() {
  const localTimezone = useMemo(() => detectLocalTimezone(), []);
  const initialPrefs = useMemo<StoredPreferences>(() => loadPreferences(), []);
  const { preference: themePreference, resolvedTheme, setPreference: setThemePreference } = useTheme();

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
  const previousTargetModeRef = useRef<Exclude<TargetMode, 'test'>>(
    initialPrefs.targetMode === 'custom-event' ? 'custom-event' : 'new-year'
  );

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
  const clockOffsetMs = clockSync.status === 'synced' ? clockSync.offsetMs : 0;
  const clockOffsetRef = useRef(0);
  clockOffsetRef.current = clockOffsetMs;

  // Frozen snapshot captured on Arm / Start Test so midnight rollover never shifts targetEpochMs
  const [armedSnapshot, setArmedSnapshot] = useState<ArmedSnapshot | null>(null);
  const isArmed = armedSnapshot !== null;
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [celebrationMeta, setCelebrationMeta] = useState<{
    headline: string;
    isTest: boolean;
  } | null>(null);
  const [driftMs, setDriftMs] = useState<number | null>(null);

  const { wakeLockStatus, acquireWakeLock, releaseWakeLock } = useWakeLock();

  // Slow 1-second boundary clock in App so heavy sections stay idle (33ms ticks live inside countdown components)
  const [coarseNowMs, setCoarseNowMs] = useState<number>(() => Date.now());

  // Modals & UI chrome
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false);
  const [isTestDrawerOpen, setIsTestDrawerOpen] = useState(false);
  const [isCalibrationOpen, setIsCalibrationOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [lyricsQueryOverride, setLyricsQueryOverride] = useState<{
    id: number;
    query: string;
  } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Refs for cancellation & scheduler lifecycle
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const artworkUrlRef = useRef<string | null>(null);
  const committedWindowRef = useRef(false);
  const scheduledAnchorRef = useRef<{ epochMs: number; ctxTime: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const loadRunIdRef = useRef(0);
  const analysisRunIdRef = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const songDurationMsRef = useRef(0);
  songDurationMsRef.current = song?.durationMs ?? 0;

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToast({ id, message, tone });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3800);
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

  // Coarse 1s clock tick only for boundary checks (past target / midnight rollover)
  useEffect(() => {
    setCoarseNowMs(syncedNowMs());
    const id = window.setInterval(() => {
      setCoarseNowMs(syncedNowMs());
    }, 1000);
    return () => window.clearInterval(id);
  }, [syncedNowMs, clockOffsetMs]);

  // Clean up blob URL, timers, audio engine, and in-flight analysis on unmount
  useEffect(() => {
    return () => {
      analysisAbortRef.current?.abort();
      audioEngine.stopAll();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (artworkUrlRef.current && artworkUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(artworkUrlRef.current);
        artworkUrlRef.current = null;
      }
    };
  }, []);

  // Run clock sync once silently on mount
  const handleSyncClock = useCallback(
    async (silent = false) => {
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
    },
    [showToast]
  );

  useEffect(() => {
    void handleSyncClock(true);
  }, [handleSyncClock]);

  // Re-run beat drop analysis on current AudioBuffer (with AbortController cancellation)
  const runAnalysis = useCallback(
    async (buffer: AudioBuffer, preferredDropMs?: number) => {
      analysisAbortRef.current?.abort();
      const controller = new AbortController();
      analysisAbortRef.current = controller;

      const runId = ++analysisRunIdRef.current;
      setIsAnalyzing(true);
      setAnalysisProgress(4);
      setAnalysisStage('Starting DSP analyzer...');
      try {
        const result = await analyzeBeatDrops(
          buffer,
          (pct, stage) => {
            if (analysisRunIdRef.current === runId && !controller.signal.aborted) {
              setAnalysisProgress(pct);
              setAnalysisStage(stage);
            }
          },
          controller.signal
        );
        if (analysisRunIdRef.current !== runId || controller.signal.aborted) return;
        setAnalysis(result);

        if (typeof preferredDropMs === 'number' && preferredDropMs > 0) {
          const clamped = clamp(preferredDropMs, 0, Math.round(buffer.duration * 1000));
          setDropMs(clamped);
        } else if (result.candidates.length > 0) {
          setDropMs(result.candidates[0].timestampMs);
          void updateLastSongDropMs(result.candidates[0].timestampMs);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (analysisRunIdRef.current === runId) {
          showToast(
            'Beat analysis failed — you can still pick a drop manually on the waveform.',
            'warn'
          );
        }
      } finally {
        if (analysisRunIdRef.current === runId) {
          setIsAnalyzing(false);
        }
      }
    },
    [showToast]
  );

  // Clean up previous blob artwork URL
  const replaceArtworkUrl = useCallback((newUrl: string | null) => {
    if (artworkUrlRef.current && artworkUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(artworkUrlRef.current);
    }
    artworkUrlRef.current = newUrl;
  }, []);

  // Disarm helper
  const disarmAll = useCallback(
    (stopAudio = true) => {
      setArmedSnapshot(null);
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

  // Load any uploaded File or restored Blob (guarded against concurrent load races)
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
      const loadId = ++loadRunIdRef.current;
      analysisAbortRef.current?.abort();
      setUploadError(null);
      setIsDecoding(true);
      disarmAll(true);
      setIsCelebrating(false);
      setCelebrationMeta(null);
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

        // Ignore stale decode if a newer file was chosen while decoding
        if (loadRunIdRef.current !== loadId) {
          if (opts?.artworkUrlOverride?.startsWith('blob:')) {
            URL.revokeObjectURL(opts.artworkUrlOverride);
          }
          return;
        }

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
        setDropMs(
          opts?.preferredDropMs !== undefined
            ? clamp(opts.preferredDropMs, 0, metadata.durationMs)
            : Math.round(decoded.duration * 350)
        );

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
            document
              .getElementById('step-drop')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        }

        void runAnalysis(decoded, opts?.preferredDropMs);
        showToast(`Loaded "${metadata.title}" — analyzing beat drops...`, 'success');
      } catch {
        if (loadRunIdRef.current !== loadId) return;
        setUploadError(
          'This file could not be decoded as audio. Please upload a valid MP3, WAV, M4A, OGG, AAC, or FLAC file.'
        );
      } finally {
        if (loadRunIdRef.current === loadId) {
          setIsDecoding(false);
        }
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
      if (file.size > MAX_UPLOAD_BYTES) {
        setUploadError(
          `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(0)} MB. Please choose a file under 200 MB so browser audio decoding stays reliable.`
        );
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
    loadRunIdRef.current += 1;
    analysisAbortRef.current?.abort();
    disarmAll(true);
    audioEngine.clearBuffer();
    replaceArtworkUrl(null);
    setSong(null);
    setAudioBuffer(null);
    setAnalysis(null);
    setDropMs(0);
    setIsCelebrating(false);
    setCelebrationMeta(null);
    setTestTargetEpochMs(null);
    void clearLastSong();
    showToast('Song removed.', 'info');
  }, [disarmAll, replaceArtworkUrl, showToast]);

  const handleChangeDropMs = useCallback((nextMs: number) => {
    const maxMs = songDurationMsRef.current || 600_000;
    const clamped = clamp(Math.round(nextMs), 0, maxMs);
    setDropMs(clamped);
    void updateLastSongDropMs(clamped);
  }, []);

  const handleReanalyze = useCallback(() => {
    if (audioBuffer) void runAnalysis(audioBuffer);
  }, [audioBuffer, runAnalysis]);

  const handleRequestSong = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleJumpTo = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleChooseSongCta = useCallback(() => {
    if (song) {
      document.getElementById('step-drop')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    document.getElementById('step-upload')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => fileInputRef.current?.click(), 380);
  }, [song]);

  // Target calculations
  const nyeMinuteBucket = Math.floor(coarseNowMs / 60_000);
  const nyeTarget = useMemo(() => {
    return getNextNewYearTarget(coarseNowMs, timezone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nyeMinuteBucket, timezone]);

  const liveTarget = useMemo(() => {
    if (targetMode === 'test' && testTargetEpochMs !== null) {
      const cameFromCustom = previousTargetModeRef.current === 'custom-event';
      const customTitle = customEventTitle.trim() || 'CELEBRATION TIME';
      return {
        targetEpochMs: testTargetEpochMs,
        targetLabel: 'Test Midnight',
        celebrationHeadline: cameFromCustom
          ? customTitle.toUpperCase()
          : `HAPPY NEW YEAR ${nyeTarget.year}`,
        isTargetValid: true,
        targetValidationError: null as string | null,
      };
    }
    if (targetMode === 'custom-event') {
      const parsed = parseLocalDateTimeInZone(customEventDateTimeLocal, timezone);
      const title = customEventTitle.trim() || 'CELEBRATION TIME';
      if (parsed === null) {
        return {
          targetEpochMs: 0,
          targetLabel: title,
          celebrationHeadline: title.toUpperCase(),
          isTargetValid: false,
          targetValidationError: 'Enter a valid calendar date and time.',
        };
      }
      const isPast = parsed <= coarseNowMs;
      return {
        targetEpochMs: parsed,
        targetLabel: title,
        celebrationHeadline: title.toUpperCase(),
        isTargetValid: true,
        targetValidationError: isPast
          ? 'This target time has passed — choose a future date and time.'
          : null,
      };
    }
    return {
      targetEpochMs: nyeTarget.epochMs,
      targetLabel: `New Year ${nyeTarget.year}`,
      celebrationHeadline: `HAPPY NEW YEAR ${nyeTarget.year}`,
      isTargetValid: true,
      targetValidationError: null as string | null,
    };
  }, [
    targetMode,
    testTargetEpochMs,
    nyeTarget,
    customEventDateTimeLocal,
    timezone,
    customEventTitle,
    coarseNowMs,
  ]);

  const latencyInfo = useMemo(
    () => audioEngine.getLatencyInfo(latencyMode, manualLatencyMs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [latencyMode, manualLatencyMs, audioState]
  );

  const livePlaybackStartEpochMs = useMemo(
    () => liveTarget.targetEpochMs - dropMs - latencyInfo.effectiveTotalMs,
    [liveTarget.targetEpochMs, dropMs, latencyInfo.effectiveTotalMs]
  );

  // Use frozen snapshot while armed so midnight rollover never shifts the active target to next year
  const activeTargetEpochMs = armedSnapshot?.targetEpochMs ?? liveTarget.targetEpochMs;
  const activePlaybackStartEpochMs =
    armedSnapshot?.playbackStartEpochMs ?? livePlaybackStartEpochMs;
  const activeTargetLabel = armedSnapshot?.targetLabel ?? liveTarget.targetLabel;
  const activeHeadline = armedSnapshot?.celebrationHeadline ?? liveTarget.celebrationHeadline;

  // Core precision Web Audio scheduler loop while armed
  useEffect(() => {
    if (!armedSnapshot || !song || !audioBuffer || isCelebrating) return;

    const targetMs = armedSnapshot.targetEpochMs;
    const startMs = armedSnapshot.playbackStartEpochMs;

    const evaluate = () => {
      const now = syncedNowMs();
      const msToTarget = targetMs - now;
      const msToStart = startMs - now;

      // Exact celebration trigger
      if (msToTarget <= 0) {
        if (!committedWindowRef.current && msToTarget > -song.durationMs) {
          const offsetSec = clamp(
            (now - startMs) / 1000,
            0,
            Math.max(0, audioBuffer.duration - 0.05)
          );
          try {
            audioEngine.schedulePlayback(0, offsetSec);
            committedWindowRef.current = true;
          } catch {
            // Safe ignore
          }
        }
        setCelebrationMeta({
          headline: armedSnapshot.celebrationHeadline,
          isTest: armedSnapshot.targetMode === 'test',
        });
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
        const offsetSec = (now - startMs) / 1000;
        if (offsetSec < audioBuffer.duration - 0.05) {
          try {
            const sched = audioEngine.schedulePlayback(0, offsetSec);
            committedWindowRef.current = true;
            scheduledAnchorRef.current = { epochMs: now, ctxTime: sched.startCtxTime };
          } catch {
            // Retry next tick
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
            epochMs: startMs,
            ctxTime: sched.startCtxTime,
          };
        } catch {
          // Retry next tick
        }
      }
    };

    evaluate();
    const intervalId = window.setInterval(evaluate, 50);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
        if (audioEngine.getState() === 'suspended') {
          showToast('Audio context suspended while away — tap Resume Audio Engine!', 'warn');
        }
        // If we haven't started playing yet, re-anchor against current wall clock
        if (syncedNowMs() < startMs - 100 && !audioEngine.hasScheduledStarted()) {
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
  }, [armedSnapshot, song, audioBuffer, isCelebrating, syncedNowMs, acquireWakeLock, showToast]);

  // Arm Midnight Drop handler (explicit user gesture unlocks Web Audio)
  const handleArm = useCallback(async () => {
    if (!song || !audioBuffer) return;
    if (!liveTarget.isTargetValid) {
      showToast('Enter a valid target date and time in Step 3 before arming.', 'warn');
      return;
    }

    try {
      await audioEngine.resumeContext();
    } catch {
      showToast('Browser blocked audio unlock. Click anywhere and try Arm again.', 'warn');
      return;
    }

    const now = syncedNowMs();
    if (liveTarget.targetEpochMs <= now) {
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
    setCelebrationMeta(null);
    setArmedSnapshot({
      targetEpochMs: liveTarget.targetEpochMs,
      playbackStartEpochMs: livePlaybackStartEpochMs,
      targetLabel: liveTarget.targetLabel,
      celebrationHeadline: liveTarget.celebrationHeadline,
      targetMode,
    });
    void acquireWakeLock();

    if (livePlaybackStartEpochMs <= now) {
      showToast('Jumping straight in at exact sync position!', 'success');
    } else {
      showToast('Midnight Drop armed! Keep this tab open and awake.', 'success');
    }
  }, [
    song,
    audioBuffer,
    liveTarget,
    livePlaybackStartEpochMs,
    targetMode,
    syncedNowMs,
    acquireWakeLock,
    showToast,
  ]);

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

      if (targetMode !== 'test') {
        previousTargetModeRef.current = targetMode;
      }

      const now = syncedNowMs();
      const target = now + seconds * 1000;
      const startEpoch = target - dropMs - latencyInfo.effectiveTotalMs;
      const cameFromCustom = previousTargetModeRef.current === 'custom-event';
      const testHeadline = cameFromCustom
        ? (customEventTitle.trim() || 'CELEBRATION TIME').toUpperCase()
        : `HAPPY NEW YEAR ${nyeTarget.year}`;

      setLastTestDurationSec(seconds);
      setTargetMode('test');
      setTestTargetEpochMs(target);
      setIsCelebrating(false);
      setCelebrationMeta({ headline: testHeadline, isTest: true });
      committedWindowRef.current = false;
      scheduledAnchorRef.current = {
        epochMs: now,
        ctxTime: audioEngine.getCurrentCtxTime(),
      };
      setArmedSnapshot({
        targetEpochMs: target,
        playbackStartEpochMs: startEpoch,
        targetLabel: 'Test Midnight',
        celebrationHeadline: testHeadline,
        targetMode: 'test',
      });
      void acquireWakeLock();

      document.getElementById('step-arm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast(`${seconds}s test countdown started! Drop hits at 00:00.000`, 'success');
    },
    [
      song,
      audioBuffer,
      targetMode,
      syncedNowMs,
      dropMs,
      latencyInfo.effectiveTotalMs,
      customEventTitle,
      nyeTarget.year,
      acquireWakeLock,
      showToast,
    ]
  );

  const handleReplayCelebration = useCallback(() => {
    if (celebrationMeta?.isTest || targetMode === 'test') {
      void handleStartTest(lastTestDurationSec);
    } else {
      void handleStartTest(15);
    }
  }, [celebrationMeta, targetMode, lastTestDurationSec, handleStartTest]);

  const handleExitCelebration = useCallback(() => {
    setIsCelebrating(false);
    setCelebrationMeta(null);
    disarmAll(true);
    if (targetMode === 'test') {
      setTargetMode(previousTargetModeRef.current);
      setTestTargetEpochMs(null);
    }
  }, [disarmAll, targetMode]);

  const handleFineTuneFromCelebration = useCallback(
    (deltaMs: number) => {
      if (!song) return;
      const next = clamp(dropMs + deltaMs, 0, song.durationMs);
      setDropMs(next);
      void updateLastSongDropMs(next);
      const direction = deltaMs > 0 ? 'earlier' : 'later';
      showToast(
        `Drop set to ${formatDurationMs(next)} (song starts ${Math.abs(deltaMs)} ms ${direction}). Hit Replay to verify!`,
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
    previousTargetModeRef.current = 'custom-event';
    setTargetMode('custom-event');
    setCustomEventDateTimeLocal(formatDateTimeInputValue(syncedNowMs() + 10 * 60 * 1000, timezone));
    window.setTimeout(() => {
      document.getElementById('step-sync')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, [syncedNowMs, timezone]);

  const handleChangeTargetMode = useCallback(
    (mode: TargetMode) => {
      if (isArmed) disarmAll(true);
      if (mode !== 'test') {
        previousTargetModeRef.current = mode;
        setTestTargetEpochMs(null);
      }
      setTargetMode(mode);
    },
    [isArmed, disarmAll]
  );

  const handleChangeTimezone = useCallback(
    (tz: string) => {
      if (isArmed) disarmAll(true);
      setTimezone(tz);
    },
    [isArmed, disarmAll]
  );

  const handleChangeLatencyMode = useCallback((mode: LatencyMode) => {
    setLatencyMode(mode);
  }, []);

  const handleChangeManualLatencyMs = useCallback((ms: number) => {
    setManualLatencyMs(clamp(ms, 0, 2000));
  }, []);

  const handleOpenCalibration = useCallback(() => {
    setIsCalibrationOpen(true);
  }, []);

  const handleSyncClockClick = useCallback(() => {
    void handleSyncClock(false);
  }, [handleSyncClock]);

  const handleStartQuickTest = useCallback(
    (s: 15 | 30 | 60) => {
      void handleStartTest(s);
    },
    [handleStartTest]
  );

  const handleChangeVolume = useCallback(
    (v: number) => {
      setVolume(v);
      if (v > 0 && muted) setMuted(false);
    },
    [muted]
  );

  const handleToggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  return (
    <div className="relative min-h-screen bg-[var(--md-bg)] text-[var(--md-text)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <AmbientBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onOpenHowItWorks={() => setIsHowItWorksOpen(true)}
          onOpenTestMode={() => setIsTestDrawerOpen(true)}
          onScrollTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          onJumpTo={handleJumpTo}
          isArmed={isArmed}
          hasSong={Boolean(song)}
          isCelebrating={isCelebrating}
          themePreference={themePreference}
          resolvedTheme={resolvedTheme}
          onChangeTheme={setThemePreference}
        />

        <main id="main-content" className="flex-1">
          <HeroSection
            nyeEpochMs={nyeTarget.epochMs}
            clockOffsetMs={clockOffsetMs}
            tickEnabled={!isCelebrating}
            nyeYear={nyeTarget.year}
            timezone={timezone}
            resolvedTheme={resolvedTheme}
            onChooseSong={handleChooseSongCta}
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
            onJumpTo={handleJumpTo}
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
            onReanalyze={handleReanalyze}
            isArmed={isArmed}
            resolvedTheme={resolvedTheme}
            volume={volume}
            muted={muted}
            onChangeVolume={handleChangeVolume}
            onToggleMute={handleToggleMute}
            onRequestSong={handleRequestSong}
            onTryDemo={() => void handleTryDemo()}
          />

          <LyricsSyncPanel
            song={song}
            dropMs={dropMs}
            onChangeDropMs={handleChangeDropMs}
            isArmed={isArmed}
            externalQuery={lyricsQueryOverride}
          />

          <SyncSettingsSection
            targetMode={targetMode}
            onChangeTargetMode={handleChangeTargetMode}
            timezone={timezone}
            localTimezone={localTimezone}
            onChangeTimezone={handleChangeTimezone}
            customEventTitle={customEventTitle}
            onChangeCustomEventTitle={setCustomEventTitle}
            customEventDateTimeLocal={customEventDateTimeLocal}
            onChangeCustomEventDateTimeLocal={setCustomEventDateTimeLocal}
            targetEpochMs={activeTargetEpochMs}
            targetLabel={activeTargetLabel}
            isTargetValid={liveTarget.isTargetValid || isArmed}
            targetValidationError={isArmed ? null : liveTarget.targetValidationError}
            playbackStartEpochMs={activePlaybackStartEpochMs}
            dropTimestampMs={dropMs}
            latencyInfo={latencyInfo}
            onChangeLatencyMode={handleChangeLatencyMode}
            onChangeManualLatencyMs={handleChangeManualLatencyMs}
            onOpenCalibration={handleOpenCalibration}
            clockSync={clockSync}
            onSyncClock={handleSyncClockClick}
            onStartQuickTest={handleStartQuickTest}
            hasSong={Boolean(song)}
            nowMs={coarseNowMs}
          />

          <CountdownArmSection
            song={song}
            dropMs={dropMs}
            targetEpochMs={activeTargetEpochMs}
            targetLabel={activeTargetLabel}
            isTargetValid={liveTarget.isTargetValid || isArmed}
            playbackStartEpochMs={activePlaybackStartEpochMs}
            timezone={timezone}
            clockOffsetMs={clockOffsetMs}
            isCelebrating={isCelebrating}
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
            onJumpInNow={() => void handleArm()}
            onResumeAudio={() => void handleResumeAudio()}
            onEnterFullscreen={() => void handleToggleFullscreen()}
            isFullscreen={isFullscreen}
          />

          <SpotifyNyePlayer
            resolvedTheme={resolvedTheme}
            onFindLyrics={(query) => {
              setLyricsQueryOverride({ id: Date.now(), query });
              document
                .getElementById('lyrics-timing')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        </main>

        <footer className="border-t border-[var(--md-border)] bg-[var(--md-bg-subtle)] px-4 py-8 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
            <Logo size="sm" />
            <p className="text-xs text-[var(--md-text-muted)]">
              Local-first audio timing studio · All audio is decoded &amp; analyzed strictly in your browser.
            </p>
          </div>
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
        onStartTest={handleStartQuickTest}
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
        headline={celebrationMeta?.headline ?? activeHeadline}
        subtitle={
          song
            ? `Now playing "${song.title}" by ${song.artist}`
            : 'Welcome to the new chapter'
        }
        isTestMode={celebrationMeta?.isTest ?? false}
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

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
