import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(path.join(__dirname, 'dist'));
const DIST_PREFIX = DIST_DIR + path.sep;

const rawPort = process.env.PORT !== undefined ? Number(process.env.PORT) : 4173;
if (!Number.isInteger(rawPort) || rawPort < 0 || rawPort > 65535) {
  console.error(`Invalid PORT value: "${process.env.PORT}". Must be an integer between 0 and 65535.`);
  process.exit(1);
}
const PORT = rawPort;
const HOST = process.env.HOST || undefined;

const RATE_LIMIT_WINDOW_MS = Math.max(1000, Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000);
const RATE_LIMIT_MAX = Math.max(1, Number(process.env.RATE_LIMIT_MAX) || 120);
const MAX_TRACKED_CLIENTS = 10_000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' blob: data:",
  "media-src 'self' blob: data:",
  "frame-src https://open.spotify.com",
  "connect-src 'self' https://lrclib.net",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': CSP_HEADER,
};

/** Lightweight per-IP sliding-window rate limiter for API endpoints. */
const rateBuckets = new Map();

function checkRateLimit(clientKey, nowMs = Date.now()) {
  if (rateBuckets.size > MAX_TRACKED_CLIENTS) {
    // Evict expired entries first; clear oldest if still saturated.
    for (const [key, entry] of rateBuckets) {
      if (nowMs >= entry.resetAt) rateBuckets.delete(key);
    }
    if (rateBuckets.size > MAX_TRACKED_CLIENTS) {
      const firstKey = rateBuckets.keys().next().value;
      if (firstKey !== undefined) rateBuckets.delete(firstKey);
    }
  }

  let entry = rateBuckets.get(clientKey);
  if (!entry || nowMs >= entry.resetAt) {
    entry = { count: 0, resetAt: nowMs + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(clientKey, entry);
  }
  entry.count += 1;
  return {
    allowed: entry.count <= RATE_LIMIT_MAX,
    retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
  };
}

function getClientIp(req) {
  // Only trust direct socket address unless explicitly configured behind a trusted proxy.
  if (process.env.TRUST_PROXY === '1') {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
  }
  return req.socket.remoteAddress || 'unknown';
}

function sendJson(req, res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function sendText(req, res, statusCode, text, extraHeaders = {}) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text),
    ...extraHeaders,
  });
  res.end(req.method === 'HEAD' ? undefined : text);
}

function serveFile(req, res, filePath, cacheControl) {
  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      sendText(req, res, 404, 'Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl,
      'Content-Length': stats.size,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        sendText(req, res, 500, 'Internal Server Error');
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
}

function resolveSafeStaticPath(pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (!relative || relative.includes('\0')) return null;

  // Block hidden dotfiles/directories and source maps from static exposure.
  const segments = relative.split(/[\\/]+/);
  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) return null;
  if (relative.toLowerCase().endsWith('.map')) return null;

  const resolved = path.resolve(DIST_DIR, relative);
  if (resolved !== DIST_DIR && !resolved.startsWith(DIST_PREFIX)) {
    return null;
  }
  return resolved;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(req, res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }

  const rawPathPart = (req.url || '/').split('?')[0].split('#')[0];
  let decodedRawPath;
  try {
    decodedRawPath = decodeURIComponent(rawPathPart);
  } catch {
    sendText(req, res, 400, 'Bad Request');
    return;
  }

  if (decodedRawPath.includes('\0')) {
    sendText(req, res, 400, 'Bad Request');
    return;
  }

  // Reject encoded or literal traversal segments before WHATWG URL normalization collapses them.
  const rawSegments = decodedRawPath.split(/[\\/]+/).filter(Boolean);
  if (rawSegments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    sendText(req, res, 403, 'Forbidden');
    return;
  }

  let parsedUrl;
  let pathname;
  try {
    parsedUrl = new URL(req.url || '/', 'http://localhost');
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    sendText(req, res, 400, 'Bad Request');
    return;
  }

  if (pathname.includes('\0')) {
    sendText(req, res, 400, 'Bad Request');
    return;
  }

  if (pathname === '/api/health') {
    const indexExists = fs.existsSync(path.join(DIST_DIR, 'index.html'));
    sendJson(req, res, indexExists ? 200 : 503, {
      status: indexExists ? 'ok' : 'unavailable',
      distReady: indexExists,
      serverTimeMs: Date.now(),
      uptimeSec: Math.floor(process.uptime()),
    });
    return;
  }

  if (pathname === '/api/time') {
    const limit = checkRateLimit(getClientIp(req));
    if (!limit.allowed) {
      sendJson(
        req,
        res,
        429,
        { error: 'Too many requests' },
        { 'Retry-After': String(limit.retryAfterSec) }
      );
      return;
    }
    sendJson(req, res, 200, { serverTimeMs: Date.now() });
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(req, res, 404, { error: 'Not Found' });
    return;
  }

  const candidate = resolveSafeStaticPath(pathname);
  if (!candidate) {
    sendText(req, res, 403, 'Forbidden');
    return;
  }

  fs.stat(candidate, (err, stats) => {
    if (!err && stats.isFile()) {
      const isHashedAsset =
        pathname.startsWith('/assets/') && /\.(js|css|woff2?|svg|png|jpg|jpeg|webp)$/i.test(pathname);
      const isHtml = path.extname(candidate).toLowerCase() === '.html';
      const cacheControl = isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : isHtml
          ? 'no-cache'
          : 'public, max-age=3600';
      serveFile(req, res, candidate, cacheControl);
      return;
    }

    // Do not serve SPA fallback for missing files that look like static assets.
    if (pathname.startsWith('/assets/') || path.extname(pathname)) {
      sendText(req, res, 404, 'Not Found');
      return;
    }

    const indexPath = path.join(DIST_DIR, 'index.html');
    fs.stat(indexPath, (indexErr, indexStats) => {
      if (indexErr || !indexStats.isFile()) {
        sendText(req, res, 503, 'Application build not found. Run "npm run build" first.');
        return;
      }
      serveFile(req, res, indexPath, 'no-cache');
    });
  });
});

// Defensive HTTP timeouts
server.requestTimeout = 10_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;

const distReadyAtStart = fs.existsSync(path.join(DIST_DIR, 'index.html'));
if (!distReadyAtStart) {
  console.warn('Warning: dist/index.html not found. Run "npm run build" before serving requests.');
}

server.listen(PORT, HOST, () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log(`Midnight Drop server running at http://localhost:${actualPort} (with /api/time and /api/health)`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, closing server...`);
  server.close(() => {
    process.exit(0);
  });
  // Force exit if open sockets linger too long.
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
