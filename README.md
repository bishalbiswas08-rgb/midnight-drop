# Midnight Drop

> Your favorite song. Your perfect moment. Exactly at midnight.

Midnight Drop is a local-first web app that synchronizes any song's beat drop, chorus, or special moment with exactly **12:00:00.000 AM** on New Year's Day (or any custom event time).

## Features

- **100% Local Audio Processing** — Upload MP3, WAV, M4A, OGG, AAC, FLAC, or WebM (up to 200 MB) via drag-and-drop. Audio is decoded and analyzed strictly in the browser; nothing is uploaded to any server.
- **Automatic Beat Drop Detection** — 1024-point Hann-windowed FFT DSP analyzer detects bass surges (`25–160 Hz`), buildup tension, pre-drop breaks, and onset transients to suggest the top 3 drops with confidence scores, BPM estimation, honest near-silence handling, and `AbortSignal` cancellation.
- **Interactive Waveform Editor** — Zoomable **WaveSurfer.js** waveform with draggable drop marker, `MM:SS.mmm` manual input with validation, **Mark This Moment** during playback, `Space` hotkey preview toggle, `±10ms` / `±100ms` / `±1s` fine-tuning, and **Preview (-10s)**.
- **Precision Midnight Synchronization** — Calculates `Playback Start = Target Midnight − Selected Drop − Latency Compensation`, pins the armed target snapshot so midnight rollover never skips the drop, uses hardware-clock Web Audio scheduling (`AudioBufferSourceNode.start(when, offset)`), supports optional 5-sample `/api/time` clock sync, and handles missed start times with instant jump-in.
- **Phase-Aligned Latency Calibration** — Fires a Web Audio click while delaying the visual cyan flash by your offset so you can align Bluetooth/speaker delay by ear without human reaction-time bias or double-counting browser-reported latency.
- **Live Countdown & Test Mode** — Dual synchronized millisecond countdowns, isolated 30fps ticking (zero root re-render storms), live local clock, Screen Wake Lock support, AudioContext recovery alerts, `15s` / `30s` / `60s` simulated midnight test runs, and Custom Event mode for birthdays and parties.
- **Theme System & Zero-Mark Identity** — Complete Dark (`Graphite Stage`) and Light (`Daylight Studio`) themes with persisted `Light` / `Dark` / `System` preference, CSP-safe pre-paint theme initialization (`public/theme-init.js`), `Manrope` + `JetBrains Mono` typography, and the adaptive Zero-Mark SVG logo (`src/components/Logo.tsx`, `public/favicon.svg`).
- **Floating Navigation & Focus Countdown** — Single floating dock combining the brand mark, stage switcher, Guide, Test Mode, theme toggle, and fullscreen toggle, plus a dedicated fullscreen Focus Countdown view that hands off straight into the fireworks celebration at `00:00:00.000`.
- **Audio-Reactive Celebration** — Fullscreen Canvas 2D fireworks in a refined champagne-gold, ivory, cerulean, and coral-vermilion palette reacting to real-time FFT bass & energy while music plays uninterrupted. Includes a calm static `prefers-reduced-motion` mode.
- **Built-in Demo Track** — Synthesizes an original 120 BPM electronic demo track locally via `OfflineAudioContext` with a beat drop at `00:48.000`.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Both `npm run dev` and `npm run preview` expose `/api/time` and `/api/health`.

## Scripts

```bash
npm run dev        # Start Vite dev server (with /api/time and /api/health)
npm run typecheck  # TypeScript strict typecheck
npm test           # Run unit & server integration tests (Node 24 built-in runner)
npm run build      # Production build to dist/ (code-split vendor chunks)
npm start          # Serve dist/ + /api/time + /api/health via hardened Node server
```

## Production Server & Configuration

[server.mjs](server.mjs) serves the built `dist/` bundle with strict security headers (CSP, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP), path-traversal & dotfile blocking, static asset caching, `GET`/`HEAD` enforcement (`405` on other methods), `/api/health`, rate-limited `/api/time`, and graceful `SIGTERM`/`SIGINT` shutdown.

No database, accounts, or API keys are required. Optional environment variables for `npm start`:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4173` | Listening port (`0–65535`) |
| `HOST` | unset (Node default) | Network interface to bind (e.g. `0.0.0.0`) |
| `RATE_LIMIT_MAX` | `120` | Max `/api/time` requests per IP per window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Sliding rate-limit window duration in ms |
| `TRUST_PROXY` | unset | Set to `1` only when deployed behind a trusted reverse proxy setting `X-Forwarded-For` |

## Project Structure

- `src/services/audioEngine.ts` — Web Audio playback scheduler, `AnalyserNode` FFT metrics, latency reporting
- `src/services/clockSync.ts` — Multi-sample `/api/time` clock offset & uncertainty estimator
- `src/hooks/` — `useClockTick`, `useWakeLock`, `useModalBehavior`, `useTheme`
- `src/utils/beatDropDetector.ts` — FFT-based beat drop detection, BPM estimation, silence detection & abort support
- `src/utils/audioMetadata.ts` — Pure-browser ID3v2 & MP4/M4A tag/artwork extractor with magic-byte image checks & depth limits
- `src/utils/demoSong.ts` — Procedural `OfflineAudioContext` demo track generator
- `src/utils/time.ts` — Timezone-aware wall-clock calculations, calendar validation & formatting
- `src/utils/storage.ts` — Validated `localStorage` preferences & `IndexedDB` audio persistence
- `src/components/` — `Logo`, `ErrorBoundary`, `Toast`, Hero, Upload, WaveSurfer Drop Editor, Sync Settings, Calibration, Countdown/Arm, Test Mode, Celebration Overlay
- `tests/` — Unit tests (`time`, `audioMetadata`, `beatDropDetector`) and `server.mjs` integration tests
- `server.mjs` — Hardened Node HTTP server for production static hosting + `/api/time` + `/api/health`
- `public/favicon.svg` — Adaptive light/dark Zero-Mark brand icon
- `public/theme-init.js` — Same-origin CSP-compliant pre-paint theme initializer

## Notes on Timing Accuracy

- Keep the tab open and awake while armed (mobile lock screens suspend Web Audio).
- Bluetooth headphones/speakers add codec latency (often 40–220 ms); use **Test Mode** and **Calibrate** before midnight to fine-tune.
- `/api/time` reports the host machine clock—deploy behind an NTP-synced server for multi-device parties.
