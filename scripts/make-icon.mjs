// Draws the app icon (build/icon.png, 512×512) with no image libraries:
// a gold kite inside a faint range ring on the game's panel colour.
// Run with `node scripts/make-icon.mjs`; electron-builder turns it into .ico.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 512;
const SS = 4; // supersamples per axis, for smooth edges

const BG = [18, 24, 33]; // #121821 panel
const EDGE = [47, 61, 80]; // #2f3d50 border
const RING = [200, 155, 60]; // #c89b3c accent
const KITE = [200, 155, 60];
const KITE_HI = [232, 196, 112];
const TAIL = [230, 237, 243]; // #e6edf3 text

// Shapes in unit coordinates (0..1).
const R = 0.2; // corner radius of the rounded square
const inRoundedSquare = (x, y, inset) => {
  const lo = inset + R;
  const hi = 1 - inset - R;
  const dx = Math.max(lo - x, 0, x - hi);
  const dy = Math.max(lo - y, 0, y - hi);
  return dx * dx + dy * dy <= R * R && x >= inset && x <= 1 - inset && y >= inset && y <= 1 - inset;
};

// Kite: a diamond, top point at (0.5, 0.17), wide point at y = 0.36, bottom at 0.72.
const K = { top: 0.17, mid: 0.36, bot: 0.72, half: 0.2, cx: 0.5 };
const inKite = (x, y) => {
  if (y < K.top || y > K.bot) return 0;
  const w =
    y < K.mid ? ((y - K.top) / (K.mid - K.top)) * K.half : ((K.bot - y) / (K.bot - K.mid)) * K.half;
  if (Math.abs(x - K.cx) > w) return 0;
  // Two-tone: the left half is lit.
  return x < K.cx ? 2 : 1;
};

const nearSegment = (x, y, ax, ay, bx, by, r) => {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  const dx = x - (ax + t * vx);
  const dy = y - (ay + t * vy);
  return dx * dx + dy * dy <= r * r;
};

// Tail: a gentle zigzag from the kite's bottom point.
const TAIL_PTS = [
  [0.5, 0.72],
  [0.44, 0.78],
  [0.54, 0.84],
  [0.46, 0.9],
];
const inTail = (x, y) =>
  TAIL_PTS.slice(1).some(([bx, by], i) => nearSegment(x, y, ...TAIL_PTS[i], bx, by, 0.012));

const RING_C = [0.5, 0.47];
const inRing = (x, y) => {
  const d = Math.hypot(x - RING_C[0], y - RING_C[1]);
  return Math.abs(d - 0.36) <= 0.008;
};

function sample(x, y) {
  if (!inRoundedSquare(x, y, 0.02)) return null;
  const k = inKite(x, y);
  if (k === 2) return KITE_HI;
  if (k === 1) return KITE;
  if (inTail(x, y)) return TAIL;
  if (inRing(x, y)) return mix(BG, RING, 0.45);
  if (!inRoundedSquare(x, y, 0.035)) return EDGE;
  return BG;
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const rgba = Buffer.alloc(SIZE * SIZE * 4);
for (let py = 0; py < SIZE; py++) {
  for (let px = 0; px < SIZE; px++) {
    let r = 0,
      g = 0,
      b = 0,
      a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = sample((px + (sx + 0.5) / SS) / SIZE, (py + (sy + 0.5) / SS) / SIZE);
        if (!c) continue;
        r += c[0];
        g += c[1];
        b += c[2];
        a++;
      }
    }
    const o = (py * SIZE + px) * 4;
    if (a > 0) {
      rgba[o] = Math.round(r / a);
      rgba[o + 1] = Math.round(g / a);
      rgba[o + 2] = Math.round(b / a);
    }
    rgba[o + 3] = Math.round((a / (SS * SS)) * 255);
  }
}

// ---- minimal PNG encoder (RGBA, 8-bit, no filtering)
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  rgba.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = path.join(import.meta.dirname, '..', 'build', 'icon.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes)`);
