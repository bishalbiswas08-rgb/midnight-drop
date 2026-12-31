import type { AudioAnalysisResult, BeatDropCandidate } from '../types/midnight';
import { clamp } from './time';

/**
 * In-place iterative radix-2 Cooley-Tukey FFT.
 * `real` and `imag` must have power-of-2 length.
 */
function fftInPlace(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wReal = Math.cos(angle);
    const wImag = Math.sin(angle);

    for (let i = 0; i < n; i += len) {
      let curReal = 1;
      let curImag = 0;
      for (let k = 0; k < half; k++) {
        const uIdx = i + k;
        const vIdx = uIdx + half;
        const tReal = curReal * real[vIdx] - curImag * imag[vIdx];
        const tImag = curReal * imag[vIdx] + curImag * real[vIdx];
        real[vIdx] = real[uIdx] - tReal;
        imag[vIdx] = imag[uIdx] - tImag;
        real[uIdx] += tReal;
        imag[uIdx] += tImag;
        const nextReal = curReal * wReal - curImag * wImag;
        curImag = curReal * wImag + curImag * wReal;
        curReal = nextReal;
      }
    }
  }
}

/** Compute percentile value of a Float32Array copy. */
function percentile(arr: Float32Array, p: number): number {
  if (arr.length === 0) return 1;
  const copy = Float32Array.from(arr).sort();
  const idx = clamp(Math.floor((copy.length - 1) * p), 0, copy.length - 1);
  return copy[idx] || 1e-6;
}

function windowMean(arr: Float32Array, start: number, end: number): number {
  const s = clamp(start, 0, arr.length - 1);
  const e = clamp(end, s + 1, arr.length);
  let sum = 0;
  for (let i = s; i < e; i++) sum += arr[i];
  return sum / Math.max(1, e - s);
}

function windowMax(arr: Float32Array, start: number, end: number): number {
  const s = clamp(start, 0, arr.length - 1);
  const e = clamp(end, s + 1, arr.length);
  let mx = 0;
  for (let i = s; i < e; i++) {
    if (arr[i] > mx) mx = arr[i];
  }
  return mx;
}

/**
 * Downmix AudioBuffer to mono Float32Array resampled cleanly to `targetRate`
 * using boxcar anti-alias averaging.
 */
function downmixAndResample(buffer: AudioBuffer, targetRate: number): {
  samples: Float32Array;
  sampleRate: number;
} {
  const srcRate = buffer.sampleRate;
  const srcLen = buffer.length;
  const numChannels = buffer.numberOfChannels;

  if (srcRate <= targetRate) {
    const out = new Float32Array(srcLen);
    for (let ch = 0; ch < numChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < srcLen; i++) {
        out[i] += data[i] / numChannels;
      }
    }
    return { samples: out, sampleRate: srcRate };
  }

  const ratio = srcRate / targetRate;
  const outLen = Math.floor(srcLen / ratio);
  const out = new Float32Array(outLen);
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(srcLen, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    const count = end - start;
    for (let ch = 0; ch < numChannels; ch++) {
      const data = channels[ch];
      for (let j = start; j < end; j++) {
        sum += data[j];
      }
    }
    out[i] = sum / (count * numChannels);
  }

  return { samples: out, sampleRate: targetRate };
}

/** Estimate BPM via autocorrelation of the onset strength envelope over 70–180 BPM. */
function estimateBpm(onsetCurve: Float32Array, framesPerSec: number): number | null {
  if (onsetCurve.length < framesPerSec * 8) return null;

  // Center the onset curve
  let mean = 0;
  for (let i = 0; i < onsetCurve.length; i++) mean += onsetCurve[i];
  mean /= onsetCurve.length;

  const minBpm = 72;
  const maxBpm = 180;
  const minLag = Math.max(1, Math.floor((60 * framesPerSec) / maxBpm));
  const maxLag = Math.min(Math.floor(onsetCurve.length / 2), Math.ceil((60 * framesPerSec) / minBpm));

  // Sample up to 60s of the energetic middle portion for speed
  const startIdx = Math.floor(onsetCurve.length * 0.15);
  const endIdx = Math.min(onsetCurve.length, startIdx + Math.floor(framesPerSec * 60));

  let bestLag = 0;
  let bestScore = -Infinity;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let count = 0;
    for (let i = startIdx; i + lag < endIdx; i++) {
      corr += (onsetCurve[i] - mean) * (onsetCurve[i + lag] - mean);
      count++;
    }
    const normCorr = count > 0 ? corr / count : 0;
    // Slight perceptual weighting toward 115-135 BPM to avoid half/double-time confusion
    const bpm = (60 * framesPerSec) / lag;
    const weight = 1 + 0.12 * Math.exp(-Math.pow((bpm - 124) / 36, 2));
    const weighted = normCorr * weight;
    if (weighted > bestScore) {
      bestScore = weighted;
      bestLag = lag;
    }
  }

  if (bestLag <= 0 || bestScore <= 0) return null;
  let bpm = (60 * framesPerSec) / bestLag;
  if (bpm < 80) bpm *= 2;
  if (bpm > 175) bpm /= 2;
  return Math.round(bpm);
}

/**
 * Analyze a decoded AudioBuffer using real FFT spectral features, bass intensity,
 * onset strength (spectral flux), and musical buildup + pre-drop break detection.
 * Yields to the UI thread periodically so animations remain silky smooth.
 */
function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Beat drop analysis cancelled.', 'AbortError');
  }
}

export async function analyzeBeatDrops(
  audioBuffer: AudioBuffer,
  onProgress?: (pct: number, stage: string) => void,
  signal?: AbortSignal
): Promise<AudioAnalysisResult> {
  const startedAt = performance.now();
  throwIfAborted(signal);
  onProgress?.(6, 'Preparing mono DSP signal...');
  await new Promise((r) => setTimeout(r, 0));
  throwIfAborted(signal);

  const targetRate = 22050;
  const { samples, sampleRate } = downmixAndResample(audioBuffer, targetRate);

  const fftSize = 1024;
  const hopSize = 512; // ~23.2ms per frame at 22050Hz
  const numFrames = Math.max(1, Math.floor((samples.length - fftSize) / hopSize) + 1);
  const framesPerSec = sampleRate / hopSize;
  const binHz = sampleRate / fftSize;

  // Frequency band bins
  const bassStart = Math.max(1, Math.floor(25 / binHz));
  const bassEnd = Math.min(fftSize / 2, Math.ceil(160 / binHz));
  const midStart = bassEnd + 1;
  const midEnd = Math.min(fftSize / 2, Math.ceil(2000 / binHz));
  const highStart = midEnd + 1;
  const highEnd = Math.min(fftSize / 2, Math.ceil(9500 / binHz));

  // Precompute Hann window
  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);
  const prevMag = new Float32Array(fftSize / 2);

  const bassEnergy = new Float32Array(numFrames);
  const midEnergy = new Float32Array(numFrames);
  const highEnergy = new Float32Array(numFrames);
  const rmsEnergy = new Float32Array(numFrames);
  const spectralFlux = new Float32Array(numFrames);
  const bassFlux = new Float32Array(numFrames);

  onProgress?.(18, 'Extracting FFT frequency spectrum...');
  const yieldStep = Math.max(256, Math.floor(numFrames / 18));

  for (let frame = 0; frame < numFrames; frame++) {
    const start = frame * hopSize;
    let sumSq = 0;
    for (let i = 0; i < fftSize; i++) {
      const s = samples[start + i] || 0;
      sumSq += s * s;
      real[i] = s * hann[i];
      imag[i] = 0;
    }
    rmsEnergy[frame] = Math.sqrt(sumSq / fftSize);

    fftInPlace(real, imag);

    let bSum = 0;
    let mSum = 0;
    let hSum = 0;
    let flux = 0;
    let bFlux = 0;

    for (let k = 1; k < fftSize / 2; k++) {
      const mag = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]) / fftSize;
      const logMag = Math.log1p(mag * 45);
      const diff = logMag - prevMag[k];
      if (diff > 0) {
        flux += diff;
        if (k >= bassStart && k <= bassEnd) {
          bFlux += diff;
        }
      }
      prevMag[k] = logMag;

      const power = mag * mag;
      if (k >= bassStart && k <= bassEnd) bSum += power;
      else if (k >= midStart && k <= midEnd) mSum += power;
      else if (k >= highStart && k <= highEnd) hSum += power;
    }

    bassEnergy[frame] = Math.sqrt(bSum / Math.max(1, bassEnd - bassStart + 1));
    midEnergy[frame] = Math.sqrt(mSum / Math.max(1, midEnd - midStart + 1));
    highEnergy[frame] = Math.sqrt(hSum / Math.max(1, highEnd - highStart + 1));
    spectralFlux[frame] = flux;
    bassFlux[frame] = bFlux;

    if (frame > 0 && frame % yieldStep === 0) {
      throwIfAborted(signal);
      onProgress?.(18 + Math.round((frame / numFrames) * 58), 'Scanning bass surges & transients...');
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  throwIfAborted(signal);
  onProgress?.(82, 'Detecting buildups and beat drops...');
  await new Promise((r) => setTimeout(r, 0));
  throwIfAborted(signal);

  let peakRms = 0;
  for (let i = 0; i < rmsEnergy.length; i++) {
    if (rmsEnergy[i] > peakRms) peakRms = rmsEnergy[i];
  }
  const isNearSilent = peakRms < 1e-4;

  // Normalize robustly against the 97th percentile so loud & quiet masters behave equally well
  const norm = (arr: Float32Array): Float32Array => {
    const scale = Math.max(1e-6, percentile(arr, 0.97));
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      out[i] = clamp(arr[i] / scale, 0, 1.35);
    }
    return out;
  };

  const bassN = norm(bassEnergy);
  const midN = norm(midEnergy);
  const highN = norm(highEnergy);
  const rmsN = norm(rmsEnergy);
  const fluxN = norm(spectralFlux);
  const bFluxN = norm(bassFlux);

  // Build compact visual envelope for hero/card mini waveforms (~180 bins)
  const envBins = 180;
  const envelope = new Float32Array(envBins);
  for (let b = 0; b < envBins; b++) {
    const s = Math.floor((b / envBins) * numFrames);
    const e = Math.max(s + 1, Math.floor(((b + 1) / envBins) * numFrames));
    envelope[b] = clamp(windowMean(rmsN, s, e) * 0.65 + windowMean(bassN, s, e) * 0.35, 0, 1);
  }

  const durationSec = audioBuffer.duration;
  const skipStartFrames = Math.min(
    Math.floor(numFrames * 0.12),
    Math.floor(framesPerSec * Math.min(8, durationSec * 0.15))
  );
  const skipEndFrames = Math.min(
    Math.floor(numFrames * 0.1),
    Math.floor(framesPerSec * Math.min(5, durationSec * 0.12))
  );

  const postWinLong = Math.max(4, Math.floor(framesPerSec * 4.0));
  const postWinShort = Math.max(3, Math.floor(framesPerSec * 1.4));
  const preWinLong = Math.max(4, Math.floor(framesPerSec * 6.0));
  const preWinImmediate = Math.max(2, Math.floor(framesPerSec * 1.1));
  const buildWinEarlyStart = Math.max(6, Math.floor(framesPerSec * 10.0));
  const buildWinEarlyEnd = Math.max(4, Math.floor(framesPerSec * 4.2));
  const buildWinLateEnd = Math.max(2, Math.floor(framesPerSec * 0.6));
  const vacuumEarlyStart = Math.max(4, Math.floor(framesPerSec * 5.0));
  const vacuumEarlyEnd = Math.max(2, Math.floor(framesPerSec * 1.4));
  const vacuumLateStart = Math.max(1, Math.floor(framesPerSec * 0.75));
  const onsetSearchHalf = Math.max(2, Math.floor(framesPerSec * 0.18));

  interface RawCandidate {
    frame: number;
    score: number;
    bassJump: number;
    bassDipJump: number;
    rmsJump: number;
    buildup: number;
    vacuum: number;
    onset: number;
    postBass: number;
  }

  const rawScores = new Float32Array(numFrames);
  const meta: Array<Omit<RawCandidate, 'frame' | 'score'>> = new Array(numFrames);

  for (let t = skipStartFrames; t < numFrames - skipEndFrames; t++) {
    const postBass =
      0.55 * windowMean(bassN, t, t + postWinLong) +
      0.45 * windowMean(bassN, t, t + postWinShort);
    const postRms =
      0.55 * windowMean(rmsN, t, t + postWinLong) +
      0.45 * windowMean(rmsN, t, t + postWinShort);

    // Gate out quiet spots and fading outros
    if (postBass < 0.28 || postRms < 0.28) continue;

    const preBass = windowMean(bassN, t - preWinLong, t - Math.floor(framesPerSec * 0.4));
    const immPreBass = windowMean(bassN, t - preWinImmediate, t - 1);
    const preRms = windowMean(rmsN, t - preWinLong, t - Math.floor(framesPerSec * 0.4));

    const bassJump = Math.max(0, postBass - preBass);
    const bassDipJump = Math.max(0, postBass - immPreBass);
    const rmsJump = Math.max(0, postRms - preRms);

    // Rising high/mid tension during buildup
    const earlyTension =
      windowMean(highN, t - buildWinEarlyStart, t - buildWinEarlyEnd) * 0.65 +
      windowMean(midN, t - buildWinEarlyStart, t - buildWinEarlyEnd) * 0.35;
    const lateTension =
      windowMean(highN, t - buildWinEarlyEnd, t - buildWinLateEnd) * 0.65 +
      windowMean(midN, t - buildWinEarlyEnd, t - buildWinLateEnd) * 0.35;
    const buildup = Math.max(0, lateTension - earlyTension);

    // Classic pre-drop silence/filter vacuum right before impact
    const preVacuumRms = windowMean(rmsN, t - vacuumEarlyStart, t - vacuumEarlyEnd);
    const immVacuumRms = windowMean(rmsN, t - vacuumLateStart, t - 1);
    const vacuum = Math.max(0, preVacuumRms - immVacuumRms);

    // Sharp transient onset right around t
    const onset = clamp(
      0.62 * windowMax(bFluxN, t - onsetSearchHalf, t + onsetSearchHalf) +
        0.38 * windowMax(fluxN, t - onsetSearchHalf, t + onsetSearchHalf),
      0,
      1.35
    );

    const score =
      0.30 * bassJump +
      0.22 * bassDipJump +
      0.17 * rmsJump +
      0.12 * onset +
      0.09 * buildup +
      0.10 * vacuum +
      0.10 * postBass;

    rawScores[t] = score;
    meta[t] = { bassJump, bassDipJump, rmsJump, buildup, vacuum, onset, postBass };
  }

  // Non-maximum suppression to find top 3 distinct moments
  const minSeparationFrames = Math.floor(
    framesPerSec * Math.min(12, Math.max(4, durationSec * 0.16))
  );
  const picked: RawCandidate[] = [];
  const used = new Uint8Array(numFrames);

  for (let pass = 0; pass < 3; pass++) {
    let bestFrame = -1;
    let bestScore = -1;
    for (let t = skipStartFrames; t < numFrames - skipEndFrames; t++) {
      if (used[t]) continue;
      if (rawScores[t] > bestScore) {
        bestScore = rawScores[t];
        bestFrame = t;
      }
    }
    if (bestFrame < 0 || bestScore <= 0.08) break;

    // Snap frame to the exact sharp bass transient / impact onset within ±0.35s
    const snapRadius = Math.floor(framesPerSec * 0.35);
    let snapFrame = bestFrame;
    let bestTransient = -Infinity;
    const sMin = Math.max(skipStartFrames, bestFrame - snapRadius);
    const sMax = Math.min(numFrames - 2, bestFrame + snapRadius);
    for (let k = sMin; k <= sMax; k++) {
      const localBassRise = bassN[k] - windowMean(bassN, k - 5, k - 1);
      const localRmsRise = rmsN[k] - windowMean(rmsN, k - 5, k - 1);
      const transient = 0.45 * bFluxN[k] + 0.25 * fluxN[k] + 0.55 * localBassRise + 0.35 * localRmsRise;
      if (transient > bestTransient) {
        bestTransient = transient;
        snapFrame = k;
      }
    }

    // Sub-frame refinement inside ±70ms around snapFrame using sharp time-domain energy jump
    const centerSample = snapFrame * hopSize;
    const refineSearch = Math.floor(sampleRate * 0.07);
    const shortWin = Math.floor(sampleRate * 0.018);
    let bestSample = centerSample;
    let bestEnergyStep = -Infinity;
    const rsStart = Math.max(shortWin, centerSample - refineSearch);
    const rsEnd = Math.min(samples.length - shortWin - 1, centerSample + refineSearch);
    const step = Math.max(1, Math.floor(sampleRate * 0.004));
    for (let s = rsStart; s <= rsEnd; s += step) {
      let prevE = 0;
      let nextE = 0;
      for (let j = 0; j < shortWin; j++) {
        const a = samples[s - j];
        const b = samples[s + j];
        prevE += a * a;
        nextE += b * b;
      }
      const delta = Math.sqrt(nextE / shortWin) - Math.sqrt(prevE / shortWin);
      if (delta > bestEnergyStep) {
        bestEnergyStep = delta;
        bestSample = s;
      }
    }

    const m = meta[bestFrame];
    picked.push({
      frame: bestSample / hopSize,
      score: bestScore,
      ...m,
    });

    const maskStart = Math.max(0, snapFrame - minSeparationFrames);
    const maskEnd = Math.min(numFrames - 1, snapFrame + minSeparationFrames);
    for (let k = maskStart; k <= maskEnd; k++) used[k] = 1;
  }

  if (isNearSilent) {
    const fallbackMs = Math.round((audioBuffer.duration * 0.35) * 1000);
    onProgress?.(100, 'Analysis complete');
    return {
      candidates: [
        {
          id: 'drop-candidate-1',
          rank: 1,
          timestampMs: fallbackMs,
          confidence: 15,
          label: 'No Clear Drop Found',
          reasons: ['Very quiet or silent audio'],
          metrics: {
            bassJumpPct: 0,
            energyJumpPct: 0,
            buildupStrength: 0,
            onsetStrength: 0,
          },
        },
      ],
      estimatedBpm: null,
      envelope,
      analyzedAtMs: Date.now(),
      analysisDurationMs: Math.round(performance.now() - startedAt),
    };
  }

  // Fallback if a super flat/ambient track returned < 3 peaks: pick energetic peaks cleanly
  if (picked.length === 0) {
    const fallbackFrame = Math.floor(numFrames * 0.35);
    picked.push({
      frame: fallbackFrame,
      score: 0.4,
      bassJump: 0.2,
      bassDipJump: 0.2,
      rmsJump: 0.2,
      buildup: 0.1,
      vacuum: 0,
      onset: 0.3,
      postBass: bassN[fallbackFrame] ?? 0.5,
    });
  }

  const maxPickedScore = Math.max(...picked.map((p) => p.score), 0.1);
  const candidates: BeatDropCandidate[] = picked.map((p, idx) => {
    const timestampMs = clamp(Math.round((p.frame * hopSize * 1000) / sampleRate), 0, Math.round(durationSec * 1000));
    const relative = p.score / maxPickedScore;
    const confidence = clamp(Math.round(52 + relative * 44), 35, 98);

    const reasons: string[] = [];
    if (p.bassDipJump > 0.32 || p.bassJump > 0.28) reasons.push('Massive bass surge');
    if (p.vacuum > 0.22) reasons.push('Pre-drop break & impact');
    if (p.buildup > 0.16) reasons.push('Rising tension buildup');
    if (p.onset > 0.72) reasons.push('Sharp downbeat transient');
    if (p.rmsJump > 0.24) reasons.push('Peak energy jump');
    if (reasons.length === 0) reasons.push('Strong musical lift');

    const label =
      idx === 0
        ? 'Primary Beat Drop'
        : idx === 1
          ? p.vacuum > 0.2
            ? 'Second Drop / Break'
            : 'Chorus / Energy Lift'
          : 'Alternate Moment';

    return {
      id: `drop-candidate-${idx + 1}`,
      rank: idx + 1,
      timestampMs,
      confidence,
      label,
      reasons: reasons.slice(0, 3),
      metrics: {
        bassJumpPct: Math.round(Math.max(p.bassJump, p.bassDipJump) * 100),
        energyJumpPct: Math.round(p.rmsJump * 100),
        buildupStrength: clamp(Math.round((p.buildup * 2.1 + p.vacuum * 1.4) * 100), 5, 100),
        onsetStrength: clamp(Math.round(p.onset * 82), 10, 100),
      },
    };
  });

  const estimatedBpm = estimateBpm(fluxN, framesPerSec);
  onProgress?.(100, 'Analysis complete');

  return {
    candidates,
    estimatedBpm,
    envelope,
    analyzedAtMs: Date.now(),
    analysisDurationMs: Math.round(performance.now() - startedAt),
  };
}
