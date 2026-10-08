// Generates the admin's "Add to Home screen" icons (public/icons/*.png) from simple shapes:
// a logo-gradient disc (#E8402A → #F7941D) with a dark trident-like mark on a bone background.
// No image libraries: raw RGBA → PNG via node:zlib. Run: node apps/admin/scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const BONE = [251, 248, 245];
const FROM = [232, 64, 42];
const TO = [247, 148, 29];
const INK = [26, 14, 8];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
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
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel((x + 0.5) / size, (y + 0.5) / size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Simple trident: a vertical shaft and three prongs, in unit coordinates centred on 0.5. */
function inMark(x, y) {
  const cx = 0.5;
  const shaft = Math.abs(x - cx) < 0.035 && y > 0.3 && y < 0.78;
  const bar = Math.abs(y - 0.52) < 0.03 && Math.abs(x - cx) < 0.17;
  const side = (px) => Math.abs(x - px) < 0.03 && y > 0.36 && y < 0.54;
  const tip = Math.abs(x - cx) < 0.06 - (0.3 - y) * 0.6 && y > 0.22 && y <= 0.3;
  return shaft || bar || side(cx - 0.17) || side(cx + 0.17) || tip;
}

/** `pad` = disc radius as a fraction of the icon (maskable icons keep a safe zone). */
function icon(pad) {
  return (x, y) => {
    const d = Math.hypot(x - 0.5, y - 0.5);
    if (d > pad) return [...BONE, 255];
    if (inMark(0.5 + (x - 0.5) / (pad * 2), 0.5 + (y - 0.5) / (pad * 2))) return [...INK, 255];
    return [...mix(FROM, TO, Math.min(1, Math.max(0, (x + y) / 2))), 255];
  };
}

mkdirSync(OUT, { recursive: true });
const files = {
  'icon-192.png': png(192, icon(0.47)),
  'icon-512.png': png(512, icon(0.47)),
  'maskable-512.png': png(512, icon(0.36)),
  'apple-touch-icon.png': png(180, icon(0.47)),
  'favicon-48.png': png(48, icon(0.5)),
};
for (const [name, data] of Object.entries(files)) writeFileSync(join(OUT, name), data);
console.log(`Wrote ${Object.keys(files).length} icons to ${OUT}`);
