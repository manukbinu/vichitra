/**
 * One-off generator for the bundled raster brand fallbacks (committed in public/):
 *   og-default.png        1200×630 link-preview image (SVG is not accepted by unfurlers)
 *   apple-touch-icon.png  180×180 home-screen icon
 * Pure Node (zlib PNG encoder, 3×3 supersampling). Re-run: npx tsx apps/web/scripts/make-icons.ts
 * The owner's uploaded seo.ogImage / brand.logoMark replace these at runtime.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

type RGB = [number, number, number];
type Shader = (x: number, y: number) => RGB;

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB =>
  a.map((v, i) => v + ((b[i] as number) - v) * t) as RGB;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

const BG = hex('#0F0805');
const RED = hex('#E8402A');
const AMBER = hex('#F7941D');
const BONE = hex('#FFF1E4');
const MUTED = hex('#C9B8A6');

/** 5×7 bitmap glyphs for the few letters we need. */
const FONT: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  '·': ['00000', '00000', '00000', '00100', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

/** Returns a hit-test for text drawn with square "pixels" of size `px` at (x0, y0). */
function textMask(
  text: string,
  x0: number,
  y0: number,
  px: number,
  tracking = 1,
): (x: number, y: number) => boolean {
  const advance = (5 + tracking) * px;
  return (x, y) => {
    const gx = Math.floor((x - x0) / px);
    const gy = Math.floor((y - y0) / px);
    if (gy < 0 || gy > 6 || x < x0) return false;
    const ci = Math.floor((x - x0) / advance);
    const col = gx - ci * (5 + tracking);
    const glyph = FONT[text[ci] ?? ' '];
    return !!glyph && col >= 0 && col < 5 && glyph[gy]?.[col] === '1';
  };
}

const textWidth = (text: string, px: number, tracking = 1) =>
  text.length * (5 + tracking) * px - tracking * px;

/** Ring + inner trident-like mark, gradient red → amber. */
function mark(cx: number, cy: number, r: number): (x: number, y: number) => RGB | null {
  const w = r * 0.09;
  return (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const t = clamp((dy / r + 1) / 2);
    const ink = mix(AMBER, RED, t);
    if (Math.abs(d - r) < w) return ink;
    if (Math.abs(d - r * 0.78) < w * 0.35) return mix(ink, BG, 0.45);
    // Shaft and three prongs.
    if (Math.abs(dx) < w * 0.55 && dy > -r * 0.62 && dy < r * 0.62) return ink;
    const prongY = -r * 0.1;
    for (const px of [-r * 0.36, r * 0.36]) {
      if (Math.abs(dx - px) < w * 0.5 && dy > -r * 0.48 && dy < prongY) return ink;
    }
    if (Math.abs(dy - prongY) < w * 0.5 && Math.abs(dx) < r * 0.36 + w * 0.5) return ink;
    return null;
  };
}

function render(width: number, height: number, shade: Shader, ss = 3): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const c = shade(x + (sx + 0.5) / ss, y + (sy + 0.5) / ss);
          acc[0]! += c[0];
          acc[1]! += c[1];
          acc[2]! += c[2];
        }
      const o = row + 1 + x * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round((acc[i] as number) / (ss * ss));
    }
  }
  return encodePng(width, height, raw);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width: number, height: number, raw: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Warm radial glow over the Agni background. */
const glow = (cx: number, cy: number, r: number, strength: number) => (x: number, y: number) =>
  mix(BG, RED, strength * clamp(1 - Math.hypot(x - cx, y - cy) / r) ** 2);

function og(): Buffer {
  const W = 1200;
  const H = 630;
  const bg = glow(960, 315, 520, 0.35);
  const logo = mark(965, 315, 150);
  const title = 'VICHITRA INK';
  const sub = 'TEMPORARY TATTOOS · BENGALURU';
  const tPx = 8;
  const sPx = 3;
  const titleMask = textMask(title, 80, 250, tPx);
  const subMask = textMask(sub, 82, 330, sPx, 2);
  const rule = { x0: 82, x1: 82 + textWidth(title, tPx) * 0.35, y: 225 };
  return render(W, H, (x, y) => {
    const m = logo(x, y);
    if (m) return m;
    if (titleMask(x, y)) return BONE;
    if (subMask(x, y)) return MUTED;
    if (x >= rule.x0 && x <= rule.x1 && Math.abs(y - rule.y) < 2)
      return mix(RED, AMBER, (x - rule.x0) / (rule.x1 - rule.x0));
    return bg(x, y);
  });
}

function touchIcon(): Buffer {
  const S = 180;
  const bg = glow(90, 90, 140, 0.3);
  const logo = mark(90, 90, 62);
  return render(S, S, (x, y) => logo(x, y) ?? bg(x, y), 4);
}

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
writeFileSync(join(pub, 'og-default.png'), og());
writeFileSync(join(pub, 'apple-touch-icon.png'), touchIcon());
console.log('make-icons: wrote public/og-default.png and public/apple-touch-icon.png');
