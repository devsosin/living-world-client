// Minimal dependency-free PNG codec (bit depth 1/2/4/8/16, non-interlaced; gray/RGB/palette/+alpha and tRNS in, 8-bit RGBA out).
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** @returns {{width:number,height:number,data:Uint8Array}} data is RGBA, 4 bytes per pixel. */
export function decodePng(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let pos = 8;
  let ihdr = null;
  let palette = null;
  let trns = null;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') ihdr = data;
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!ihdr) throw new Error('PNG has no IHDR');
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const depth = ihdr[8];
  const colorType = ihdr[9];
  if (![1, 2, 4, 8, 16].includes(depth)) throw new Error(`unsupported PNG bit depth ${depth}`);
  if (ihdr[12] !== 0) throw new Error('interlaced PNG is not supported');
  const ch = CHANNELS[colorType];
  if (!ch) throw new Error(`unsupported PNG color type ${colorType}`);
  const allowed = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
  if (!allowed[colorType].includes(depth))
    throw new Error(`PNG color type ${colorType} cannot have bit depth ${depth}`);
  if (colorType === 3 && !palette) throw new Error('indexed PNG without PLTE');

  const raw = inflateSync(Buffer.concat(idat));
  const bitsPerPixel = ch * depth;
  const bpp = Math.max(1, bitsPerPixel >> 3); // filter distance in bytes
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      let v = raw[src + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`bad PNG filter ${filter}`);
      px[y * stride + x] = v & 0xff;
    }
  }

  // Sample n (0-based within the row) of the row starting at byte `row`, as the raw unsigned value.
  const sample = (row, n) => {
    if (depth === 8) return px[row + n];
    if (depth === 16) return (px[row + n * 2] << 8) | px[row + n * 2 + 1];
    const perByte = 8 / depth;
    const shift = 8 - depth - (n % perByte) * depth;
    return (px[row + Math.floor(n / perByte)] >> shift) & ((1 << depth) - 1);
  };
  const max = (1 << depth) - 1;
  const to8 = (v) => (depth === 8 ? v : Math.round((v * 255) / max));
  // tRNS: palette alpha (type 3) or a colour key in raw sample units (types 0 and 2).
  const key =
    trns && colorType === 0 && trns.length >= 2
      ? [trns.readUInt16BE(0)]
      : trns && colorType === 2 && trns.length >= 6
        ? [trns.readUInt16BE(0), trns.readUInt16BE(2), trns.readUInt16BE(4)]
        : null;

  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    for (let x = 0; x < width; x++) {
      let r,
        g,
        b,
        a = 255;
      if (colorType === 3) {
        const idx = sample(row, x);
        if (idx * 3 + 2 >= palette.length) throw new Error('palette index out of range');
        r = palette[idx * 3];
        g = palette[idx * 3 + 1];
        b = palette[idx * 3 + 2];
        if (trns && idx < trns.length) a = trns[idx];
      } else if (colorType === 0 || colorType === 4) {
        const v = sample(row, x * ch);
        r = g = b = to8(v);
        if (colorType === 4) a = to8(sample(row, x * ch + 1));
        else if (key && v === key[0]) a = 0;
      } else {
        const o = x * ch;
        const rv = sample(row, o);
        const gv = sample(row, o + 1);
        const bv = sample(row, o + 2);
        r = to8(rv);
        g = to8(gv);
        b = to8(bv);
        if (colorType === 6) a = to8(sample(row, o + 3));
        else if (key && rv === key[0] && gv === key[1] && bv === key[2]) a = 0;
      }
      data.set([r, g, b, a], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

/** Encodes RGBA pixels as an 8-bit RGBA PNG (filter 0, deterministic output). */
export function encodePng({ width, height, data }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(
      raw,
      y * (width * 4 + 1) + 1,
    );
  }
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Encodes opaque RGBA pixels as an 8-bit indexed PNG (colour type 3), about a third of the RGBA size.
 * Returns null when there are more than 256 colours or any pixel is not fully opaque (caller falls back to `encodePng`).
 * The palette is ordered by first appearance, so the output is deterministic.
 */
export function encodeIndexedPng({ width, height, data }) {
  const index = new Map();
  const plte = [];
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (data[o + 3] !== 255) return null;
      const key = (data[o] << 16) | (data[o + 1] << 8) | data[o + 2];
      let i = index.get(key);
      if (i === undefined) {
        if (index.size === 256) return null;
        i = index.size;
        index.set(key, i);
        plte.push(data[o], data[o + 1], data[o + 2]);
      }
      raw[y * (width + 1) + 1 + x] = i;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 3;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('PLTE', Buffer.from(plte)),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
