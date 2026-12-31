import test from 'node:test';
import assert from 'node:assert/strict';
import { extractAudioMetadata } from '../src/utils/audioMetadata.ts';

function encodeSynchsafe(size: number): [number, number, number, number] {
  return [
    (size >> 21) & 0x7f,
    (size >> 14) & 0x7f,
    (size >> 7) & 0x7f,
    size & 0x7f,
  ];
}

function buildTextFrame(id: string, text: string, synchsafe = false): Uint8Array {
  const enc = new TextEncoder().encode(text);
  const payload = new Uint8Array(1 + enc.length);
  payload[0] = 3; // UTF-8
  payload.set(enc, 1);

  const out = new Uint8Array(10 + payload.length);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  if (synchsafe) {
    out.set(encodeSynchsafe(payload.length), 4);
  } else {
    const view = new DataView(out.buffer);
    view.setUint32(4, payload.length, false);
  }
  out.set(payload, 10);
  return out;
}

function buildApicFrame(mime: string, imageBytes: Uint8Array, synchsafe = false): Uint8Array {
  const mimeBytes = new TextEncoder().encode(mime);
  const payload = new Uint8Array(1 + mimeBytes.length + 1 + 1 + 1 + imageBytes.length);
  let pos = 0;
  payload[pos++] = 0; // ISO-8859-1
  payload.set(mimeBytes, pos);
  pos += mimeBytes.length;
  payload[pos++] = 0; // MIME null terminator
  payload[pos++] = 3; // cover front
  payload[pos++] = 0; // empty desc null terminator
  payload.set(imageBytes, pos);

  const out = new Uint8Array(10 + payload.length);
  out[0] = 'A'.charCodeAt(0);
  out[1] = 'P'.charCodeAt(0);
  out[2] = 'I'.charCodeAt(0);
  out[3] = 'C'.charCodeAt(0);
  if (synchsafe) {
    out.set(encodeSynchsafe(payload.length), 4);
  } else {
    new DataView(out.buffer).setUint32(4, payload.length, false);
  }
  out.set(payload, 10);
  return out;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

test('extractAudioMetadata parses ID3v2.3 tags and validates PNG magic bytes', async () => {
  const pngHeader = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const frames = concatBytes([
    buildTextFrame('TIT2', 'Countdown Anthem'),
    buildTextFrame('TPE1', 'Test Artist'),
    buildTextFrame('TALB', 'NYE 2027'),
    buildApicFrame('image/png', pngHeader),
  ]);
  const header = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, ...encodeSynchsafe(frames.length)]);
  const blob = new Blob([concatBytes([header, frames])], { type: 'audio/mpeg' });

  const tags = await extractAudioMetadata(blob, 'fallback_name.mp3');
  assert.equal(tags.title, 'Countdown Anthem');
  assert.equal(tags.artist, 'Test Artist');
  assert.equal(tags.album, 'NYE 2027');
  assert.equal(tags.artworkBlob?.type, 'image/png');
});

test('extractAudioMetadata rejects spoofed SVG/non-image artwork payloads', async () => {
  const fakeSvg = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
  const frames = concatBytes([
    buildTextFrame('TIT2', 'Unsafe Cover', true),
    buildApicFrame('image/png', fakeSvg, true),
  ]);
  const header = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, ...encodeSynchsafe(frames.length)]);
  const blob = new Blob([concatBytes([header, frames])], { type: 'audio/mpeg' });

  const tags = await extractAudioMetadata(blob, 'unsafe.mp3');
  assert.equal(tags.title, 'Unsafe Cover');
  assert.equal(tags.artworkBlob, null);
});

test('extractAudioMetadata falls back cleanly to cleaned filename on raw files', async () => {
  const blob = new Blob([new Uint8Array(64)], { type: 'audio/mpeg' });
  const tags = await extractAudioMetadata(blob, 'Daft_Punk - One_More_Time.mp3');
  assert.equal(tags.artist, 'Daft Punk');
  assert.equal(tags.title, 'One More Time');
  assert.equal(tags.artworkBlob, null);
});

test('extractAudioMetadata handles deeply nested MP4 atoms safely without stack overflow', async () => {
  // Build 40 nested 'moov' containers (exceeds MAX_MP4_DEPTH = 12)
  let body = new Uint8Array(0);
  for (let i = 0; i < 40; i++) {
    const atom = new Uint8Array(8 + body.length);
    new DataView(atom.buffer).setUint32(0, atom.length, false);
    atom[4] = 'm'.charCodeAt(0);
    atom[5] = 'o'.charCodeAt(0);
    atom[6] = 'o'.charCodeAt(0);
    atom[7] = 'v'.charCodeAt(0);
    atom.set(body, 8);
    body = atom;
  }
  const ftyp = new Uint8Array([
    0, 0, 0, 12,
    0x66, 0x74, 0x79, 0x70, // ftyp
    0x4d, 0x34, 0x41, 0x20, // M4A
  ]);
  const blob = new Blob([concatBytes([ftyp, body])], { type: 'audio/mp4' });
  const tags = await extractAudioMetadata(blob, 'nested.m4a');
  assert.equal(tags.title, 'nested');
  assert.equal(tags.artworkBlob, null);
});
