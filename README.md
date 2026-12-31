# Midnight Drop

> Your favorite song. Your perfect moment. Exactly at midnight.

Midnight Drop is a web app that synchronizes any song's beat drop, chorus, or special moment with exactly **12:00:00.000 AM** on New Year's Day (or any custom event time).

## Features

- **100% Local Audio Processing** — Upload MP3, WAV, M4A, OGG, AAC, FLAC, or WebM via drag-and-drop. Audio is decoded and analyzed strictly in the browser; nothing is uploaded to any server.
- **Automatic Beat Drop Detection** — 1024-point Hann-windowed FFT DSP analyzer detects bass surges (`25–160 Hz`), buildup tension, pre-drop breaks, and onset transients to suggest the top 3 drops with confidence scores and BPM estimation.
- **Interactive Waveform Editor** — Zoomable **WaveSurfer.js** waveform with draggable drop marker, `MM:SS.mmm` manual input, **Mark This Moment** during playback, `±10ms` / `±100ms` / `±1s` fine-tuning, and **Preview (-10s)**.
- **Precision Midnight Synchronization** — Calculates `Playback Start = Target Midnight − Selected Drop − Latency Compensation`, uses hardware-clock Web Audio scheduling (`AudioBufferSourceNode.start(when, offset)`), supports optional 5-sample `/api/time` clock sync, includes anti-double-counting Speaker/Bluetooth calibration, and handles missed start times with instant jump-in.
- **Live Countdown & Test Mode** — Dual synchronized millisecond countdowns, live local clock, Screen Wake Lock support, AudioContext recovery alerts, `15s` / `30s` / `60s` simulated midnight test runs, and Custom Event mode for birthdays and parties.
- **Audio-Reactive Celebration** — Fullscreen Canvas 2D fireworks, shockwave rings, confetti, and dynamic `HAPPY NEW YEAR <YEAR>` headline synced to real-time FFT bass & energy while music plays uninterrupted.
- **Built-in Demo Track** — Synthesizes an original 120 BPM electronic demo track locally via `OfflineAudioContext` with a beat drop at `00:48.000`.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Both `npm run dev` and `npm run preview` expose `/api/time` for optional NTP-style clock sync.

## Scripts

```bash
npm run dev        # Start Vite dev server (with /api/time)
npm run typecheck  # TypeScript strict typecheck
npm run build      # Production build to dist/
npm start          # Serve dist/ + /api/time via Node (port 4173)
```

## Project Structure

- `src/services/audioEngine.ts` — Web Audio playback scheduler, `AnalyserNode` FFT metrics, latency reporting
- `src/services/clockSync.ts` — Multi-sample `/api/time` clock offset & uncertainty estimator
- `src/utils/beatDropDetector.ts` — FFT-based beat drop detection & BPM estimation
- `src/utils/audioMetadata.ts` — Pure-browser ID3v2 & MP4/M4A tag/artwork extractor
- `src/utils/demoSong.ts` — Procedural `OfflineAudioContext` demo track generator
- `src/utils/time.ts` — Timezone-aware wall-clock calculations & formatting
- `src/utils/storage.ts` — `localStorage` preferences & `IndexedDB` audio persistence
- `src/components/` — Hero, Upload, WaveSurfer Drop Editor, Sync Settings, Calibration, Countdown/Arm, Test Mode, Celebration Overlay
- `server.mjs` — Minimal Node HTTP server for production static hosting + `/api/time`

## Notes on Timing Accuracy

- Keep the tab open and awake while armed (mobile lock screens suspend Web Audio).
- Bluetooth headphones/speakers add codec latency (often 40–220 ms); use **Test Mode** and **Calibrate** before midnight to fine-tune.
- `/api/time` reports the host machine clock—deploy behind an NTP-synced server for multi-device parties.
