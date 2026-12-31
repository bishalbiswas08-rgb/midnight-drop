import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const entryPath = path.resolve(__dirname, '../src/utils/beatDropDetector.ts');

async function loadDetector() {
  const result = await build({
    entryPoints: [entryPath],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return import(dataUrl);
}

function makeAudioBuffer(samples, sampleRate) {
  return {
    sampleRate,
    length: samples.length,
    duration: samples.length / sampleRate,
    numberOfChannels: 1,
    getChannelData: () => samples,
  };
}

test('analyzeBeatDrops detects silence honestly with low confidence', async () => {
  const { analyzeBeatDrops } = await loadDetector();
  const sampleRate = 22050;
  const silent = new Float32Array(sampleRate * 10);
  const res = await analyzeBeatDrops(makeAudioBuffer(silent, sampleRate));

  assert.equal(res.candidates.length, 1);
  assert.equal(res.candidates[0].confidence, 15);
  assert.equal(res.estimatedBpm, null);
  assert.match(res.candidates[0].reasons[0], /silent/i);
});

test('analyzeBeatDrops locates a synthetic bass drop accurately', async () => {
  const { analyzeBeatDrops } = await loadDetector();
  const sampleRate = 22050;
  const durationSec = 28;
  const dropAtSec = 14.0;
  const samples = new Float32Array(sampleRate * durationSec);

  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    if (t < dropAtSec - 1.0) {
      // Soft high-frequency pad intro
      samples[i] = 0.08 * Math.sin(2 * Math.PI * 880 * t);
    } else if (t < dropAtSec) {
      // Pre-drop silence break
      samples[i] = 0.005 * Math.sin(2 * Math.PI * 1000 * t);
    } else {
      // Punchy 120 BPM bass kick drop (60–110 Hz) + bright chord
      const beatPhase = (t - dropAtSec) % 0.5;
      const kickEnv = Math.exp(-beatPhase * 9);
      const kickFreq = 58 + 75 * Math.exp(-beatPhase * 28);
      samples[i] =
        0.72 * kickEnv * Math.sin(2 * Math.PI * kickFreq * beatPhase) +
        0.22 * Math.sin(2 * Math.PI * 440 * t);
    }
  }

  const res = await analyzeBeatDrops(makeAudioBuffer(samples, sampleRate));
  assert.ok(res.candidates.length >= 1, 'Expected at least one drop candidate');
  const top = res.candidates[0];
  assert.ok(
    Math.abs(top.timestampMs - dropAtSec * 1000) <= 600,
    `Expected top drop near ${dropAtSec * 1000}ms, got ${top.timestampMs}ms`
  );
  assert.ok(top.confidence >= 80, `Expected high confidence, got ${top.confidence}`);
  assert.equal(res.envelope.length, 180);
});

test('analyzeBeatDrops respects AbortSignal cancellation', async () => {
  const { analyzeBeatDrops } = await loadDetector();
  const sampleRate = 22050;
  const buf = makeAudioBuffer(new Float32Array(sampleRate * 12), sampleRate);
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () => analyzeBeatDrops(buf, undefined, controller.signal),
    (err) => err && err.name === 'AbortError'
  );
});
