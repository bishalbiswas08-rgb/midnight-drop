export interface SongMetadata {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  durationMs: number;
  sampleRate: number;
  channels: number;
  isDemo?: boolean;
}

export interface BeatDropCandidate {
  id: string;
  rank: number;
  timestampMs: number;
  confidence: number; // 0-100 normalized score
  label: string;
  reasons: string[];
  metrics: {
    bassJumpPct: number;
    energyJumpPct: number;
    buildupStrength: number; // 0-100
    onsetStrength: number; // 0-100
  };
}

export interface AudioAnalysisResult {
  candidates: BeatDropCandidate[];
  estimatedBpm: number | null;
  envelope: Float32Array; // downsampled bass+energy preview (~200 bins)
  analyzedAtMs: number;
  analysisDurationMs: number;
}

export type TargetMode = 'new-year' | 'custom-event' | 'test';

export type LatencyMode = 'auto-plus-manual' | 'manual-only';

export interface ClockSyncState {
  status: 'local' | 'syncing' | 'synced' | 'fallback';
  offsetMs: number; // serverTime - localTime
  rttMs: number | null;
  uncertaintyMs: number | null; // bestRtt / 2
  samplesUsed: number;
  lastSyncedAtMs: number | null;
  error: string | null;
}

export interface AudioLatencyInfo {
  reportedBaseLatencyMs: number;
  reportedOutputLatencyMs: number;
  reportedTotalMs: number;
  isOutputLatencySupported: boolean;
  effectiveTotalMs: number;
  mode: LatencyMode;
  manualLatencyMs: number;
}

export interface StoredPreferences {
  latencyMode: LatencyMode;
  manualLatencyMs: number;
  timezone: string;
  volume: number;
  customEventTitle: string;
  customEventDateTimeLocal: string; // YYYY-MM-DDTHH:mm:ss
  targetMode: TargetMode;
  lastDropMs?: number;
}

export interface StoredSongRecord {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  title: string;
  artist: string;
  album: string;
  artworkBlob: Blob | null;
  isDemo: boolean;
  dropMs: number;
  savedAtMs: number;
}

export interface RealTimeAudioMetrics {
  bass: number; // 0..1
  mid: number; // 0..1
  high: number; // 0..1
  rms: number; // 0..1
  isBeat: boolean;
  beatStrength: number; // 0..1
  peakHz: number;
}

export type AppPhase =
  | 'idle'
  | 'armed-waiting'
  | 'armed-playing'
  | 'celebrating'
  | 'late-missed-start'
  | 'target-passed';
