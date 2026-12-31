/**
 * Pure browser audio metadata & album artwork extractor.
 * Supports ID3v2.2 / v2.3 / v2.4 (MP3, WAV with ID3 chunk) and MP4/M4A ilst atoms,
 * with graceful filename cleanup fallback. Zero external dependencies or Node polyfills.
 */

export interface ExtractedTags {
  title: string;
  artist: string;
  album: string;
  artworkBlob: Blob | null;
}

const MAX_ARTWORK_BYTES = 8 * 1024 * 1024;
const MAX_MP4_DEPTH = 12;
const MAX_MP4_ATOMS = 2000;

/** Confirm embedded cover art matches a safe raster image signature (JPEG, PNG, WebP). */
function detectSafeImageMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length < 12 || bytes.length > MAX_ARTWORK_BYTES) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function toSafeArtworkBlob(payload: Uint8Array): Blob | null {
  const safeMime = detectSafeImageMime(payload);
  if (!safeMime) return null;
  return new Blob([payload.slice()], { type: safeMime });
}

function cleanFileName(fileName: string): { title: string; artist: string } {
  const base = fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const dashMatch = base.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (dashMatch && dashMatch[1].length > 1 && dashMatch[2].length > 1) {
    return { artist: dashMatch[1].trim(), title: dashMatch[2].trim() };
  }
  return { title: base || 'Untitled Track', artist: 'Unknown Artist' };
}

function readSynchsafe(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function decodeId3Text(bytes: Uint8Array, encoding: number): string {
  try {
    let decoder: TextDecoder;
    if (encoding === 1) {
      decoder = new TextDecoder('utf-16');
    } else if (encoding === 2) {
      decoder = new TextDecoder('utf-16be');
    } else if (encoding === 3) {
      decoder = new TextDecoder('utf-8');
    } else {
      decoder = new TextDecoder('iso-8859-1');
    }
    return decoder.decode(bytes).replace(/\0+/g, '').trim();
  } catch {
    return '';
  }
}

function findTerminator(bytes: Uint8Array, start: number, doubleByte: boolean): number {
  if (!doubleByte) {
    for (let i = start; i < bytes.length; i++) {
      if (bytes[i] === 0) return i;
    }
    return bytes.length;
  }
  for (let i = start; i + 1 < bytes.length; i += 2) {
    if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
  }
  return bytes.length;
}

function parseId3v2(buffer: ArrayBuffer): Partial<ExtractedTags> {
  const result: Partial<ExtractedTags> = {};
  if (buffer.byteLength < 10) return result;
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // Check "ID3" magic
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return result;
  }

  const version = bytes[3]; // 2, 3, or 4
  const flags = bytes[5];
  const tagSize = readSynchsafe(view, 6);
  const limit = Math.min(bytes.length, 10 + tagSize);

  let offset = 10;
  // Skip extended header (v2.3 / v2.4)
  if ((flags & 0x40) !== 0 && offset + 4 <= limit) {
    const extSize = version === 4 ? readSynchsafe(view, offset) : view.getUint32(offset, false);
    const nextOffset = offset + (version === 4 ? extSize : extSize + 4);
    if (extSize <= 0 || nextOffset <= offset || nextOffset > limit) return result;
    offset = nextOffset;
  }

  while (offset < limit) {
    if (version === 2) {
      if (offset + 6 > limit) break;
      const frameId = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2]);
      if (!/^[A-Z0-9]{3}$/.test(frameId)) break;
      const frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
      offset += 6;
      if (frameSize <= 0 || offset + frameSize > limit) break;
      const payload = bytes.subarray(offset, offset + frameSize);
      if (frameId === 'TT2' && payload.length > 1) {
        result.title = decodeId3Text(payload.subarray(1), payload[0]);
      } else if (frameId === 'TP1' && payload.length > 1) {
        result.artist = decodeId3Text(payload.subarray(1), payload[0]);
      } else if (frameId === 'TAL' && payload.length > 1) {
        result.album = decodeId3Text(payload.subarray(1), payload[0]);
      } else if (frameId === 'PIC' && payload.length > 6 && !result.artworkBlob) {
        const encoding = payload[0];
        const descStart = 5;
        const descEnd = findTerminator(payload, descStart, encoding === 1 || encoding === 2);
        const imgStart = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
        if (imgStart < payload.length) {
          result.artworkBlob = toSafeArtworkBlob(payload.subarray(imgStart));
        }
      }
      offset += frameSize;
    } else {
      if (offset + 10 > limit) break;
      const frameId = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
      const frameSize =
        version === 4 ? readSynchsafe(view, offset + 4) : view.getUint32(offset + 4, false);
      offset += 10;
      if (frameSize <= 0 || offset + frameSize > limit) break;
      const payload = bytes.subarray(offset, offset + frameSize);

      if (frameId === 'TIT2' && payload.length > 1) {
        result.title = decodeId3Text(payload.subarray(1), payload[0]);
      } else if (frameId === 'TPE1' && payload.length > 1) {
        result.artist = decodeId3Text(payload.subarray(1), payload[0]);
      } else if (frameId === 'TALB' && payload.length > 1) {
        result.album = decodeId3Text(payload.subarray(1), payload[0]);
      } else if (frameId === 'APIC' && payload.length > 4 && !result.artworkBlob) {
        const encoding = payload[0];
        const mimeEnd = findTerminator(payload, 1, false);
        const descStart = mimeEnd + 2; // skip null + picture type byte
        const isUtf16 = encoding === 1 || encoding === 2;
        if (descStart < payload.length) {
          const descEnd = findTerminator(payload, descStart, isUtf16);
          const imgStart = descEnd + (isUtf16 ? 2 : 1);
          if (imgStart < payload.length) {
            result.artworkBlob = toSafeArtworkBlob(payload.subarray(imgStart));
          }
        }
      }

      offset += frameSize;
    }
  }

  return result;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && start + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

/** Lightweight MP4/M4A atom walker to grab title, artist, album, and cover art. */
function parseMp4Tags(buffer: ArrayBuffer): Partial<ExtractedTags> {
  const result: Partial<ExtractedTags> = {};
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder('utf-8');

  if (buffer.byteLength < 12) return result;
  const ftyp = readAscii(bytes, 4, 4);
  if (ftyp !== 'ftyp') return result;

  const containers = new Set(['moov', 'udta', 'meta', 'ilst']);
  let visitedAtoms = 0;

  const walk = (start: number, end: number, depth: number) => {
    if (depth > MAX_MP4_DEPTH || start >= end) return;
    let pos = start;
    while (pos + 8 <= end) {
      if (++visitedAtoms > MAX_MP4_ATOMS) return;
      let size = view.getUint32(pos, false);
      const type = readAscii(bytes, pos + 4, 4);
      let headerSize = 8;

      if (size === 1) {
        if (pos + 16 > end) break;
        const high = view.getUint32(pos + 8, false);
        const low = view.getUint32(pos + 12, false);
        size = high * 4294967296 + low;
        headerSize = 16;
      } else if (size === 0) {
        size = end - pos;
      }

      if (size < headerSize || pos + size > end) break;
      const bodyStart = pos + headerSize;
      const bodyEnd = pos + size;

      if (containers.has(type)) {
        // 'meta' has a 4-byte version/flags field before child atoms
        const childStart = type === 'meta' ? bodyStart + 4 : bodyStart;
        walk(childStart, bodyEnd, depth + 1);
      } else if (type === '\xa9nam' || type === '\xa9ART' || type === '\xa9alb' || type === 'covr') {
        // Look inside for 'data' atom
        let inner = bodyStart;
        while (inner + 16 <= bodyEnd) {
          const dataSize = view.getUint32(inner, false);
          const dataType = readAscii(bytes, inner + 4, 4);
          if (dataSize < 16 || inner + dataSize > bodyEnd) break;
          if (dataType === 'data') {
            const payload = bytes.subarray(inner + 16, inner + dataSize);
            if (type === '\xa9nam' && !result.title) {
              result.title = utf8.decode(payload).trim();
            } else if (type === '\xa9ART' && !result.artist) {
              result.artist = utf8.decode(payload).trim();
            } else if (type === '\xa9alb' && !result.album) {
              result.album = utf8.decode(payload).trim();
            } else if (type === 'covr' && !result.artworkBlob) {
              result.artworkBlob = toSafeArtworkBlob(payload);
            }
          }
          inner += dataSize;
        }
      }

      pos += size;
    }
  };

  walk(0, buffer.byteLength, 0);
  return result;
}

export async function extractAudioMetadata(file: File | Blob, fileName: string): Promise<ExtractedTags> {
  const fallback = cleanFileName(fileName);
  let parsed: Partial<ExtractedTags> = {};

  try {
    // Only scan up to the first 6 MB to stay snappy on huge WAV files while still grabbing large cover art.
    const headSlice = file.slice(0, Math.min(file.size, 6 * 1024 * 1024));
    const buffer = await headSlice.arrayBuffer();
    parsed = parseId3v2(buffer);

    if (!parsed.title && !parsed.artworkBlob) {
      // M4A metadata can sit at the end of the file (moov after mdat); read full buffer only for mp4/m4a up to 40MB
      const lower = fileName.toLowerCase();
      if ((lower.endsWith('.m4a') || lower.endsWith('.mp4') || file.type.includes('mp4')) && file.size <= 40 * 1024 * 1024) {
        const fullBuf = buffer.byteLength === file.size ? buffer : await file.arrayBuffer();
        parsed = parseMp4Tags(fullBuf);
      }
    }
  } catch {
    // Ignore tag parse errors cleanly and fall back to filename
  }

  return {
    title: parsed.title || fallback.title,
    artist: parsed.artist || fallback.artist,
    album: parsed.album || '',
    artworkBlob: parsed.artworkBlob ?? null,
  };
}
