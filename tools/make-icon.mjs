// Draws the app icon (a small schedule grid) and writes launcher/icon.png and launcher/icon.ico.
//   node tools/make-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAVY = [0, 48, 87]; const GOLD = [179, 163, 105]; const WHITE = [244, 242, 236]; const DIM = [40, 86, 124];

// shapes on a 256 x 256 canvas: [x, y, w, h, radius, colour]
const SHAPES = [[0, 0, 256, 256, 54, NAVY], [44, 40, 168, 10, 5, GOLD]];
const COLOURS = [GOLD, WHITE, GOLD, WHITE, GOLD, DIM, GOLD, DIM, WHITE];
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) SHAPES.push([44 + c * 60, 68 + r * 50, 48, 38, 9, COLOURS[r * 3 + c]]);

function inside(x, y, [x0, y0, w, h, rad]) {
  if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
  const cx = Math.max(x0 + rad, Math.min(x, x0 + w - rad));
  const cy = Math.max(y0 + rad, Math.min(y, y0 + h - rad));
  return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
}

function render(size) {
  const SS = 4; // supersampling for smooth edges
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0; let g = 0; let b = 0; let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const ux = ((x + (sx + 0.5) / SS) / size) * 256;
          const uy = ((y + (sy + 0.5) / SS) / size) * 256;
          let col = null;
          for (const s of SHAPES) if (inside(ux, uy, s)) col = s[5];
          if (col) { r += col[0]; g += col[1]; b += col[2]; a++; }
        }
      }
      const i = (y * size + x) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; px[i + 3] = (a / (SS * SS)) * 255; }
    }
  }
  return px;
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size) {
  const px = render(size);
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const sizes = [16, 32, 48, 256];
const images = sizes.map(png);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  header[e] = s === 256 ? 0 : s; header[e + 1] = s === 256 ? 0 : s;
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
fs.mkdirSync(path.join(ROOT, 'launcher'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'launcher', 'icon.ico'), Buffer.concat([header, ...images]));
fs.writeFileSync(path.join(ROOT, 'launcher', 'icon.png'), images[3]);
console.log('wrote launcher/icon.ico and launcher/icon.png');

// The Rust (Tauri) build compiles the icon into the exe as a Windows resource, which wants the
// classic uncompressed layout for the small sizes: BGRA rows bottom-up plus an (empty) mask.
function dib(size) {
  const px = render(size);
  const maskRow = ((size + 31) >> 5) * 4;
  const out = Buffer.alloc(40 + size * size * 4 + maskRow * size);
  out.writeUInt32LE(40, 0); out.writeInt32LE(size, 4); out.writeInt32LE(size * 2, 8);
  out.writeUInt16LE(1, 12); out.writeUInt16LE(32, 14); out.writeUInt32LE(size * size * 4 + maskRow * size, 20);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = ((size - 1 - y) * size + x) * 4; const d = 40 + (y * size + x) * 4;
      out[d] = px[s + 2]; out[d + 1] = px[s + 1]; out[d + 2] = px[s]; out[d + 3] = px[s + 3];
    }
  }
  return out;
}
{
  const sz = [16, 24, 32, 48, 64, 256];
  const imgs = sz.map((s) => (s === 256 ? png(s) : dib(s)));
  const head = Buffer.alloc(6 + 16 * sz.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(sz.length, 4);
  let off = head.length;
  sz.forEach((s, i) => {
    const e = 6 + i * 16;
    head[e] = s === 256 ? 0 : s; head[e + 1] = s === 256 ? 0 : s;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
    off += imgs[i].length;
  });
  fs.mkdirSync(path.join(ROOT, 'src-tauri', 'icons'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src-tauri', 'icons', 'icon.ico'), Buffer.concat([head, ...imgs]));
  console.log('wrote src-tauri/icons/icon.ico');
}
