/**
 * Procedural festival-anthem demo track generator (100% original, synthesized locally
 * via OfflineAudioContext — zero copyrighted audio or external requests).
 *
 * Structure (120 BPM, 1 beat = 0.5s, 1 bar = 2.0s, Total = 88.0s):
 * - 00:00 - 00:16  Atmospheric shimmering intro pad (Am - F - C - G)
 * - 00:16 - 00:32  Driving arpeggio groove + soft kick
 * - 00:32 - 00:46  Dramatic festival buildup: rising snare roll + pitch riser + white-noise sweep
 * - 00:46 - 00:48  Pre-drop silence vacuum + tension echo
 * - 00:48.000      HUGE MAIN BEAT DROP (kick + sidechained saw bass + supersaw chords + hats)
 * - 01:04.000      Peak chorus lift with soaring octave lead
 * - 01:18 - 01:28  Euphoric shimmering outro
 */

export const DEMO_DROP_TIMESTAMP_MS = 48000;

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const numFrames = buffer.length;
  const blockAlign = numChannels * (bitDepth / 8);
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

export function createDemoArtworkDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <defs>
      <radialGradient id="g1" cx="25%" cy="22%" r="75%">
        <stop offset="0%" stop-color="#00E5FF" stop-opacity="0.9"/>
        <stop offset="48%" stop-color="#8B5CF6" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#050508" stop-opacity="1"/>
      </radialGradient>
      <radialGradient id="g2" cx="80%" cy="78%" r="60%">
        <stop offset="0%" stop-color="#FF2D95" stop-opacity="0.88"/>
        <stop offset="60%" stop-color="#8B5CF6" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#050508" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="512" height="512" fill="#050508"/>
    <rect width="512" height="512" fill="url(#g1)"/>
    <rect width="512" height="512" fill="url(#g2)"/>
    <circle cx="256" cy="242" r="118" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>
    <circle cx="256" cy="242" r="90" fill="none" stroke="#00E5FF" stroke-opacity="0.72" stroke-width="5"/>
    <circle cx="256" cy="242" r="56" fill="#050508" fill-opacity="0.58" stroke="#FF2D95" stroke-opacity="0.8" stroke-width="3"/>
    <path d="M256 172 L256 242 L302 268" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="256" y="422" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-weight="700" font-size="30" letter-spacing="6">MIDNIGHT PULSE</text>
    <text x="256" y="454" text-anchor="middle" fill="#00E5FF" font-family="monospace" font-size="16" letter-spacing="4">ORIGINAL DEMO · 120 BPM</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function generateDemoSongFile(): Promise<{
  file: File;
  artworkUrl: string;
  dropHintMs: number;
}> {
  const sampleRate = 32000;
  const durationSec = 88;
  const ctx = new OfflineAudioContext(2, sampleRate * durationSec, sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.86;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 12;
  comp.ratio.value = 5;
  comp.attack.value = 0.005;
  comp.release.value = 0.14;
  master.connect(comp);
  comp.connect(ctx.destination);

  const noiseBuffer = createNoiseBuffer(ctx, 2.0);
  const beat = 0.5; // 120 BPM

  // Chords: Am - F - C - G (MIDI freqs)
  const chords = [
    [220.0, 261.63, 329.63, 392.0], // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [196.0, 246.94, 293.66, 392.0], // G
  ];
  const bassRoots = [55.0, 43.65, 65.41, 49.0]; // A1, F1, C2, G1

  const scheduleKick = (time: number, gainAmt: number, punch = 150) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punch, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
    osc.frequency.exponentialRampToValueAtTime(34, time + 0.28);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.34);
    osc.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.36);

    // Subtle click beater
    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(900, time);
    click.frequency.exponentialRampToValueAtTime(140, time + 0.02);
    cg.gain.setValueAtTime(gainAmt * 0.25, time);
    cg.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
    click.connect(cg);
    cg.connect(master);
    click.start(time);
    click.stop(time + 0.03);
  };

  const scheduleSnare = (time: number, gainAmt: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, time);
    hp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 0.16);
  };

  const scheduleHat = (time: number, gainAmt: number, dur = 0.06) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + dur + 0.02);
  };

  const scheduleCrash = (time: number, gainAmt: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 1.8);
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(time);
    src.stop(time + 1.85);
  };

  // 1) Intro & Groove Pads (0s - 32s)
  for (let bar = 0; bar < 16; bar++) {
    const chord = chords[bar % 4];
    const t0 = bar * 2.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const openFreq = bar < 8 ? 650 + bar * 90 : 1200 + (bar - 8) * 160;
    filter.frequency.setValueAtTime(openFreq, t0);
    const padGain = ctx.createGain();
    const vol = bar < 8 ? 0.06 : 0.08;
    padGain.gain.setValueAtTime(0.001, t0);
    padGain.gain.linearRampToValueAtTime(vol, t0 + 0.4);
    padGain.gain.linearRampToValueAtTime(vol * 0.75, t0 + 1.85);
    padGain.gain.linearRampToValueAtTime(0.001, t0 + 2.02);
    filter.connect(padGain);
    padGain.connect(master);

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1.5) * 8;
      osc.connect(filter);
      osc.start(t0);
      osc.stop(t0 + 2.05);
    });

    // Intro gentle sub-heartbeat
    if (bar >= 4 && bar < 8) {
      scheduleKick(t0, 0.24, 95);
    }

    // Groove section (16s - 32s): light kick + sparkle arp
    if (bar >= 8 && bar < 16) {
      for (let b = 0; b < 4; b++) {
        scheduleKick(t0 + b * beat, 0.42, 125);
        scheduleHat(t0 + b * beat + 0.25, 0.08, 0.05);
      }
      for (let s = 0; s < 8; s++) {
        const note = chord[s % chord.length] * (s >= 4 ? 2 : 1);
        const nt = t0 + s * 0.25;
        const osc = ctx.createOscillator();
        const ng = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = note;
        ng.gain.setValueAtTime(0.001, nt);
        ng.gain.linearRampToValueAtTime(0.075, nt + 0.015);
        ng.gain.exponentialRampToValueAtTime(0.001, nt + 0.22);
        osc.connect(ng);
        ng.connect(master);
        osc.start(nt);
        osc.stop(nt + 0.24);
      }
    }
  }

  // 2) Festival Buildup (32s - 46s)
  for (let t = 32; t < 46; t += 0.5) {
    const progress = (t - 32) / 14;
    if (t < 40) {
      scheduleSnare(t, 0.08 + progress * 0.14);
    } else if (t < 43) {
      scheduleSnare(t, 0.18 + progress * 0.12);
      scheduleSnare(t + 0.25, 0.16 + progress * 0.12);
    } else {
      for (let j = 0; j < 4; j++) {
        scheduleSnare(t + j * 0.125, 0.26 + progress * 0.14);
      }
    }
    // Pulsing high arp accelerates tension
    const chord = chords[Math.floor((t - 32) / 2) % 4];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = chord[Math.floor(t * 2) % 4] * (1 + progress * 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900 + progress * 4800;
    g.gain.setValueAtTime(0.05 + progress * 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  // Pitch riser + sweeping noise (34s - 46.2s)
  const riser = ctx.createOscillator();
  const riserGain = ctx.createGain();
  riser.type = 'sawtooth';
  riser.frequency.setValueAtTime(160, 34);
  riser.frequency.exponentialRampToValueAtTime(1320, 46.2);
  riserGain.gain.setValueAtTime(0.001, 34);
  riserGain.gain.exponentialRampToValueAtTime(0.16, 46.0);
  riserGain.gain.linearRampToValueAtTime(0.001, 46.25);
  riser.connect(riserGain);
  riserGain.connect(master);
  riser.start(34);
  riser.stop(46.3);

  const sweepSrc = ctx.createBufferSource();
  sweepSrc.buffer = noiseBuffer;
  sweepSrc.loop = true;
  const sweepFilter = ctx.createBiquadFilter();
  sweepFilter.type = 'bandpass';
  sweepFilter.Q.value = 2.0;
  sweepFilter.frequency.setValueAtTime(400, 34);
  sweepFilter.frequency.exponentialRampToValueAtTime(6800, 46.2);
  const sweepGain = ctx.createGain();
  sweepGain.gain.setValueAtTime(0.001, 34);
  sweepGain.gain.linearRampToValueAtTime(0.24, 46.0);
  sweepGain.gain.linearRampToValueAtTime(0.001, 46.3);
  sweepSrc.connect(sweepFilter);
  sweepFilter.connect(sweepGain);
  sweepGain.connect(master);
  sweepSrc.start(34);
  sweepSrc.stop(46.35);

  // 3) Dramatic pre-drop vacuum (46.0s - 48.0s): near silence with soft countdown ticks
  for (let tick = 0; tick < 3; tick++) {
    const tt = 46.0 + tick * 0.5;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = tick === 2 ? 1046.5 : 523.25;
    g.gain.setValueAtTime(0.09, tt);
    g.gain.exponentialRampToValueAtTime(0.001, tt + 0.14);
    osc.connect(g);
    g.connect(master);
    osc.start(tt);
    osc.stop(tt + 0.16);
  }

  // 4) MASSIVE BEAT DROP at EXACTLY 48.000s through 78.0s (15 bars)!
  scheduleCrash(48.0, 0.42);
  scheduleCrash(64.0, 0.36);

  // Sub-drop boom right at 48.000s
  const boom = ctx.createOscillator();
  const boomGain = ctx.createGain();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(140, 48.0);
  boom.frequency.exponentialRampToValueAtTime(36, 48.6);
  boomGain.gain.setValueAtTime(0.75, 48.0);
  boomGain.gain.exponentialRampToValueAtTime(0.001, 49.0);
  boom.connect(boomGain);
  boomGain.connect(master);
  boom.start(48.0);
  boom.stop(49.05);

  const leadPattern = [0, 2, 3, 2, 1, 2, 3, 4];
  for (let bar = 24; bar < 39; bar++) {
    const t0 = bar * 2.0;
    const chordIdx = (bar - 24) % 4;
    const chord = chords[chordIdx];
    const rootFreq = bassRoots[chordIdx];
    const isPeakLift = bar >= 32; // 64.0s chorus lift

    // 4-on-the-floor punchy kick + clap + hats
    for (let b = 0; b < 4; b++) {
      const bt = t0 + b * beat;
      scheduleKick(bt, 0.88, 165);
      if (b === 1 || b === 3) {
        scheduleSnare(bt, isPeakLift ? 0.36 : 0.28);
      }
      scheduleHat(bt + 0.25, isPeakLift ? 0.16 : 0.13, 0.09);
      if (isPeakLift) {
        scheduleHat(bt + 0.125, 0.07, 0.04);
        scheduleHat(bt + 0.375, 0.07, 0.04);
      }

      // Sidechained fat supersaw bass + sub sine
      const sub = ctx.createOscillator();
      const saw = ctx.createOscillator();
      const bFilter = ctx.createBiquadFilter();
      bFilter.type = 'lowpass';
      bFilter.frequency.setValueAtTime(1100, bt + 0.09);
      bFilter.frequency.exponentialRampToValueAtTime(280, bt + 0.45);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.001, bt);
      bGain.gain.linearRampToValueAtTime(0.54, bt + 0.09);
      bGain.gain.exponentialRampToValueAtTime(0.18, bt + 0.46);
      bGain.gain.linearRampToValueAtTime(0.001, bt + 0.49);

      sub.type = 'sine';
      sub.frequency.value = rootFreq;
      saw.type = 'sawtooth';
      saw.frequency.value = rootFreq * 2;
      saw.connect(bFilter);
      bFilter.connect(bGain);
      sub.connect(bGain);
      bGain.connect(master);
      sub.start(bt);
      saw.start(bt);
      sub.stop(bt + 0.5);
      saw.stop(bt + 0.5);

      // Anthemic sidechained chord stabs
      const stabFilter = ctx.createBiquadFilter();
      stabFilter.type = 'lowpass';
      stabFilter.frequency.value = isPeakLift ? 4200 : 3000;
      const stabGain = ctx.createGain();
      stabGain.gain.setValueAtTime(0.001, bt);
      stabGain.gain.linearRampToValueAtTime(0.14, bt + 0.08);
      stabGain.gain.exponentialRampToValueAtTime(0.03, bt + 0.44);
      stabGain.gain.linearRampToValueAtTime(0.001, bt + 0.49);
      stabFilter.connect(stabGain);
      stabGain.connect(master);

      chord.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 11;
        osc.connect(stabFilter);
        osc.start(bt);
        osc.stop(bt + 0.5);
      });
    }

    // Soaring lead melody on peak lift
    if (isPeakLift) {
      for (let s = 0; s < 8; s++) {
        const idx = leadPattern[s] % chord.length;
        const f = chord[idx] * 2;
        const nt = t0 + s * 0.25;
        const osc = ctx.createOscillator();
        const lg = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = f;
        const lf = ctx.createBiquadFilter();
        lf.type = 'lowpass';
        lf.frequency.value = 3400;
        lg.gain.setValueAtTime(0.001, nt);
        lg.gain.linearRampToValueAtTime(0.08, nt + 0.015);
        lg.gain.exponentialRampToValueAtTime(0.001, nt + 0.22);
        osc.connect(lf);
        lf.connect(lg);
        lg.connect(master);
        osc.start(nt);
        osc.stop(nt + 0.24);
      }
    }
  }

  // 5) Euphoric outro fade (78s - 88s)
  for (let bar = 39; bar < 44; bar++) {
    const t0 = bar * 2.0;
    const chord = chords[bar % 4];
    const fade = 1 - (bar - 39) / 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.08 * fade, t0 + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.98);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900 + fade * 1200;
    f.connect(g);
    g.connect(master);
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.connect(f);
      osc.start(t0);
      osc.stop(t0 + 2.02);
    });
  }

  const rendered = await ctx.startRendering();
  const wavBlob = encodeAudioBufferToWav(rendered);
  const file = new File([wavBlob], 'Midnight Drop Studio - Midnight Pulse (Demo).wav', {
    type: 'audio/wav',
  });

  return {
    file,
    artworkUrl: createDemoArtworkDataUrl(),
    dropHintMs: DEMO_DROP_TIMESTAMP_MS,
  };
}
