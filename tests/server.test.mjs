import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.resolve(__dirname, '../server.mjs');

function startServer(envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [serverPath], {
      env: { ...process.env, PORT: '0', ...envOverrides },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Server failed to start in time. Output: ${output}`));
    }, 5000);

    child.stdout.on('data', (chunk) => {
      output += chunk.toString();
      const m = output.match(/http:\/\/localhost:(\d+)/);
      if (m) {
        clearTimeout(timeout);
        resolve({ child, port: Number(m[1]) });
      }
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('exit', (code) => {
      clearTimeout(timeout);
      if (!output.match(/http:\/\/localhost:(\d+)/)) {
        reject(new Error(`Server exited early with code ${code}: ${output}`));
      }
    });
  });
}

function rawRequest(port, method, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: rawPath }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('production server enforces security headers, API semantics, traversal protection, and rate limits', async () => {
  const { child, port } = await startServer({ RATE_LIMIT_MAX: '3', RATE_LIMIT_WINDOW_MS: '60000' });
  try {
    // 1. /api/health
    const health = await rawRequest(port, 'GET', '/api/health');
    assert.equal(health.statusCode, 200);
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'DENY');
    assert.ok(health.headers['content-security-policy']?.includes("object-src 'none'"));
    assert.ok(health.headers['content-security-policy']?.includes('frame-src https://open.spotify.com'));
    assert.ok(health.headers['content-security-policy']?.includes('https://lrclib.net'));
    const healthJson = JSON.parse(health.body);
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.distReady, true);

    // 2. /api/time GET + HEAD + POST 405
    const t1 = await rawRequest(port, 'GET', '/api/time');
    assert.equal(t1.statusCode, 200);
    assert.match(t1.headers['cache-control'] || '', /no-store/);
    const t1Json = JSON.parse(t1.body);
    assert.equal(typeof t1Json.serverTimeMs, 'number');

    const tHead = await rawRequest(port, 'HEAD', '/api/time');
    assert.equal(tHead.statusCode, 200);
    assert.equal(tHead.body, '');

    const tPost = await rawRequest(port, 'POST', '/api/time');
    assert.equal(tPost.statusCode, 405);
    assert.equal(tPost.headers.allow, 'GET, HEAD');

    // 3. Rate limiting kicks in after RATE_LIMIT_MAX=3 requests to /api/time
    const t3 = await rawRequest(port, 'GET', '/api/time');
    assert.equal(t3.statusCode, 200);
    const t4 = await rawRequest(port, 'GET', '/api/time');
    assert.equal(t4.statusCode, 429);
    assert.ok(t4.headers['retry-after']);

    // 4. Static index.html + SPA fallback + missing asset 404
    const root = await rawRequest(port, 'GET', '/');
    assert.equal(root.statusCode, 200);
    assert.match(root.body, /Midnight Drop/);
    assert.equal(root.headers['cache-control'], 'no-cache');

    const spa = await rawRequest(port, 'GET', '/some-route');
    assert.equal(spa.statusCode, 200);
    assert.match(spa.body, /Midnight Drop/);

    const missingAsset = await rawRequest(port, 'GET', '/assets/does-not-exist.js');
    assert.equal(missingAsset.statusCode, 404);

    // 5. Unknown API route returns JSON 404
    const api404 = await rawRequest(port, 'GET', '/api/unknown');
    assert.equal(api404.statusCode, 404);

    // 6. Traversal, dotfile, malformed URL, null byte protections
    const traversal1 = await rawRequest(port, 'GET', '/../../package.json');
    assert.ok([403, 404].includes(traversal1.statusCode));
    assert.ok(!traversal1.body.includes('"syncat12"'));

    const traversal2 = await rawRequest(port, 'GET', '/%2e%2e/package.json');
    assert.equal(traversal2.statusCode, 403);
    assert.ok(!traversal2.body.includes('"syncat12"'));

    const traversal3 = await rawRequest(port, 'GET', '/%5c..%5cpackage.json');
    assert.equal(traversal3.statusCode, 403);
    assert.ok(!traversal3.body.includes('"syncat12"'));

    const dotfile = await rawRequest(port, 'GET', '/.env');
    assert.equal(dotfile.statusCode, 403);

    const badUrl = await rawRequest(port, 'GET', '/%E0%A4%A');
    assert.equal(badUrl.statusCode, 400);

    const nullByte = await rawRequest(port, 'GET', '/index.html%00.png');
    assert.equal(nullByte.statusCode, 400);
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
  }
});
