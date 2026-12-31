import type {
  AudioLatencyInfo,
  LatencyMode,
  RealTimeAudioMetrics,
} from '../types/midnight';
import { clamp } from '../utils/time';

type AudioStateListener = (state: AudioContextState | 'uninitialized') => void;

/**
 * Sample-accurate Web Audio API playback & analysis engine.
 * Decodes audio upfront, schedules `AudioBufferSourceNode.start(when, offset)`
 * directly on the hardware audio clock, tracks live drift, and feeds real-time
 * FFT bass/energy metrics to the celebration visualizer.
 */
class MidnightAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: AudioBuffer | null = null;
  private volume = 0.9;
  private muted = false;

  // Active scheduled playback node (for Armed midnight drop or Test mode)
  private scheduledSource: AudioBufferSourceNode | null = null;
  private scheduledStartCtxTime = 0;
  private scheduledOffsetSec = 0;
  private isScheduledActive = false;

  // Active preview node (for drop suggestion / manual preview)
  private previewSource: AudioBufferSourceNode | null = null;
  private previewStartCtxTime = 0;
  private previewOffsetSec = 0;
  private previewPlaying = false;
  private previewRunId = 0;
  private previewAwaitingResume = false;

  // Subtle keepalive silent source to keep context alive while armed
  private keepaliveOsc: OscillatorNode | null = null;
  private keepaliveGain: GainNode | null = null;

  // FFT analysis buffers
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private bassHistory: number[] = [];
  private lastBeatTimeMs = 0;

  private stateListeners = new Set<AudioStateListener>();

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.ctx.addEventListener('statechange', () => {
        this.emitState();
      });
      this.emitState();
    }
    return this.ctx;
  }

  public getState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  public subscribeState(listener: AudioStateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.getState());
    return () => this.stateListeners.delete(listener);
  }

  private emitState(): void {
    const st = this.getState();
    this.stateListeners.forEach((fn) => fn(st));
  }

  public async resumeContext(): Promise<AudioContextState> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
      await ctx.resume();
    }
    this.emitState();
    return ctx.state;
  }

  /** Decode the full audio file into memory before scheduling. */
  public async decodeFile(blob: Blob): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arrayBuffer = await blob.arrayBuffer();
    // Slice defensive copy in case WebKit mutates/detaches buffer
    const copy = arrayBuffer.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    if (!decoded || decoded.duration <= 0.1) {
      throw new Error('Decoded audio appears empty or too short.');
    }
    this.buffer = decoded;
    return decoded;
  }

  public getBuffer(): AudioBuffer | null {
    return this.buffer;
  }

  public clearBuffer(): void {
    this.stopAll();
    this.buffer = null;
  }

  public setVolume(vol: number, muted = this.muted): void {
    this.volume = clamp(vol, 0, 1);
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  /**
   * Read genuine browser-reported latency without guessing or double-counting.
   */
  public getLatencyInfo(mode: LatencyMode, manualLatencyMs: number): AudioLatencyInfo {
    const ctx = this.ctx as (AudioContext & { outputLatency?: number; baseLatency?: number }) | null;
    const baseMs = ctx && typeof ctx.baseLatency === 'number' && Number.isFinite(ctx.baseLatency)
      ? Math.max(0, ctx.baseLatency * 1000)
      : 0;
    const hasOutput = Boolean(
      ctx && typeof ctx.outputLatency === 'number' && Number.isFinite(ctx.outputLatency) && ctx.outputLatency > 0
    );
    const outMs = hasOutput && ctx?.outputLatency ? ctx.outputLatency * 1000 : 0;
    const reportedTotalMs = baseMs + outMs;
    const clampedManual = clamp(manualLatencyMs, 0, 2000);

    // Strictly mutually exclusive accounting: never double-count browser latency when user selects manual-only total override.
    const effectiveTotalMs =
      mode === 'manual-only' ? clampedManual : reportedTotalMs + clampedManual;

    return {
      reportedBaseLatencyMs: Math.round(baseMs * 10) / 10,
      reportedOutputLatencyMs: Math.round(outMs * 10) / 10,
      reportedTotalMs: Math.round(reportedTotalMs * 10) / 10,
      isOutputLatencySupported: hasOutput,
      effectiveTotalMs: Math.round(effectiveTotalMs * 10) / 10,
      mode,
      manualLatencyMs: clampedManual,
    };
  }

  public startKeepalive(): void {
    if (!this.ctx || this.keepaliveOsc) return;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      g.gain.value = 0; // Pure silence — keeps AudioContext graph active
      osc.frequency.value = 20;
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start();
      this.keepaliveOsc = osc;
      this.keepaliveGain = g;
    } catch {
      // Ignore if context isn't ready
    }
  }

  public stopKeepalive(): void {
    if (this.keepaliveOsc) {
      try {
        this.keepaliveOsc.stop();
        this.keepaliveOsc.disconnect();
      } catch {
        // Already stopped
      }
      this.keepaliveOsc = null;
    }
    if (this.keepaliveGain) {
      try {
        this.keepaliveGain.disconnect();
      } catch {
        // Ignore
      }
      this.keepaliveGain = null;
    }
  }

  /**
   * Schedule exact sample-accurate playback using AudioContext hardware time.
   * @param delayFromNowSec Delay from `ctx.currentTime` (0 to start immediately).
   * @param offsetSec Position inside the decoded AudioBuffer to start reading.
   */
  public schedulePlayback(delayFromNowSec: number, offsetSec: number): {
    startCtxTime: number;
    offsetSec: number;
  } {
    if (!this.buffer) {
      throw new Error('No audio buffer loaded.');
    }
    const ctx = this.ensureContext();
    if (!this.masterGain) {
      throw new Error('Audio gain node unavailable.');
    }
    if (offsetSec >= this.buffer.duration) {
      throw new Error('Target playback position is past the end of the song.');
    }

    this.cancelScheduled();
    this.stopPreview();

    const safeOffset = clamp(offsetSec, 0, Math.max(0, this.buffer.duration - 0.01));
    const safeDelay = Math.max(0, delayFromNowSec);
    const startCtxTime = ctx.currentTime + safeDelay;

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.masterGain);
    src.onended = () => {
      if (this.scheduledSource === src) {
        this.scheduledSource = null;
        this.isScheduledActive = false;
      }
    };

    src.start(startCtxTime, safeOffset);

    this.scheduledSource = src;
    this.scheduledStartCtxTime = startCtxTime;
    this.scheduledOffsetSec = safeOffset;
    this.isScheduledActive = true;

    return { startCtxTime, offsetSec: safeOffset };
  }

  public cancelScheduled(): void {
    if (this.scheduledSource) {
      try {
        this.scheduledSource.onended = null;
        this.scheduledSource.stop();
        this.scheduledSource.disconnect();
      } catch {
        // Node may have already ended
      }
      this.scheduledSource = null;
    }
    this.isScheduledActive = false;
  }

  public getCurrentCtxTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public getScheduledPositionSec(): number | null {
    if (!this.isScheduledActive || !this.ctx) return null;
    const elapsed = this.ctx.currentTime - this.scheduledStartCtxTime;
    if (elapsed < 0) return -elapsed; // negative means still waiting
    return this.scheduledOffsetSec + elapsed;
  }

  public hasScheduledStarted(): boolean {
    if (!this.isScheduledActive || !this.ctx) return false;
    return this.ctx.currentTime >= this.scheduledStartCtxTime;
  }

  /** Play a preview starting at `offsetSec` for optional `durationSec`.
   *  Handles suspended/interrupted AudioContexts cleanly before starting the source
   *  so playback never silently stalls or freezes the playhead on first click.
   */
  public playPreview(offsetSec: number, durationSec?: number): void {
    if (!this.buffer) return;
    const ctx = this.ensureContext();
    this.stopPreview();
    if (!this.masterGain) return;

    const myRun = ++this.previewRunId;
    const safeOffset = clamp(offsetSec, 0, Math.max(0, this.buffer.duration - 0.05));
    const safeDuration =
      durationSec && durationSec > 0
        ? Math.min(durationSec, Math.max(0.05, this.buffer.duration - safeOffset))
        : undefined;

    this.previewOffsetSec = safeOffset;
    this.previewPlaying = true;

    const startNode = () => {
      if (myRun !== this.previewRunId || !this.buffer || !this.masterGain) return;
      this.previewAwaitingResume = false;
      // Ensure gain matches current volume/mute state directly
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime);

      const src = ctx.createBufferSource();
      src.buffer = this.buffer;
      src.connect(this.masterGain);
      src.onended = () => {
        if (this.previewSource === src && myRun === this.previewRunId) {
          this.previewSource = null;
          this.previewPlaying = false;
          this.previewAwaitingResume = false;
        }
      };

      if (safeDuration !== undefined) {
        src.start(0, safeOffset, safeDuration);
      } else {
        src.start(0, safeOffset);
      }

      this.previewSource = src;
      this.previewStartCtxTime = ctx.currentTime;
    };

    if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
      this.previewAwaitingResume = true;
      // Invoke resume() synchronously inside the user gesture for Safari/iOS unlock
      void ctx
        .resume()
        .then(() => {
          startNode();
        })
        .catch(() => {
          if (myRun === this.previewRunId) {
            this.previewPlaying = false;
            this.previewAwaitingResume = false;
          }
        });
    } else {
      startNode();
    }
  }

  public stopPreview(): void {
    this.previewRunId += 1;
    this.previewAwaitingResume = false;
    if (this.previewSource) {
      try {
        this.previewSource.onended = null;
        this.previewSource.stop();
        this.previewSource.disconnect();
      } catch {
        // Ignore
      }
      this.previewSource = null;
    }
    this.previewPlaying = false;
  }

  public isPreviewPlaying(): boolean {
    return this.previewPlaying;
  }

  public getPreviewPositionSec(): number {
    if (!this.previewPlaying || !this.ctx) return 0;
    if (this.previewAwaitingResume) return this.previewOffsetSec;
    return this.previewOffsetSec + Math.max(0, this.ctx.currentTime - this.previewStartCtxTime);
  }

  public stopAll(): void {
    this.cancelScheduled();
    this.stopPreview();
    this.stopKeepalive();
  }

  /** Crisp calibration click/pulse used in the audio-visual latency calibration modal. */
  public playCalibrationClick(accent = false): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1280 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 320 : 220, now + 0.055);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(accent ? 0.55 : 0.35, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Read real-time FFT metrics for beat-reactive celebration visuals. */
  public getRealTimeMetrics(): RealTimeAudioMetrics {
    if (!this.analyser || !this.ctx) {
      return { bass: 0, mid: 0, high: 0, rms: 0, isBeat: false, beatStrength: 0, peakHz: 0 };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const bins = this.freqData.length;
    const nyquist = this.ctx.sampleRate / 2;
    const binHz = nyquist / bins;

    let bassSum = 0;
    let bassCount = 0;
    let midSum = 0;
    let midCount = 0;
    let highSum = 0;
    let highCount = 0;
    let totalSum = 0;
    let peakVal = 0;
    let peakBin = 0;

    for (let i = 1; i < bins; i++) {
      const val = this.freqData[i] / 255;
      const hz = i * binHz;
      totalSum += val;
      if (val > peakVal) {
        peakVal = val;
        peakBin = i;
      }
      if (hz <= 170) {
        bassSum += val;
        bassCount++;
      } else if (hz <= 2200) {
        midSum += val;
        midCount++;
      } else if (hz <= 10000) {
        highSum += val;
        highCount++;
      }
    }

    const bass = bassCount > 0 ? bassSum / bassCount : 0;
    const mid = midCount > 0 ? midSum / midCount : 0;
    const high = highCount > 0 ? highSum / highCount : 0;
    const rms = totalSum / Math.max(1, bins - 1);

    this.bassHistory.push(bass);
    if (this.bassHistory.length > 36) this.bassHistory.shift();
    const avgBass =
      this.bassHistory.reduce((acc, v) => acc + v, 0) / Math.max(1, this.bassHistory.length);

    const nowMs = performance.now();
    const surge = bass - avgBass;
    let isBeat = false;
    let beatStrength = 0;
    if (bass > 0.34 && surge > 0.085 && nowMs - this.lastBeatTimeMs > 175) {
      isBeat = true;
      beatStrength = clamp(surge * 4.5 + bass * 0.45, 0.35, 1);
      this.lastBeatTimeMs = nowMs;
    }

    return {
      bass: clamp(bass, 0, 1),
      mid: clamp(mid, 0, 1),
      high: clamp(high, 0, 1),
      rms: clamp(rms, 0, 1),
      isBeat,
      beatStrength,
      peakHz: Math.round(peakBin * binHz),
    };
  }
}

export const audioEngine = new MidnightAudioEngine();
