import { deflateSync } from 'node:zlib';
import type { CategoryId } from '@vichitra/shared';

/**
 * Generates original placeholder artwork (no stock or copyrighted images) for the
 * DEMO seed: a themed gradient with a simple category motif. Dev/e2e only.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Encode raw RGB pixels as a PNG. */
export function encodePng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const raw = new Uint8Array((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', new Uint8Array()),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const png = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    png.set(p, o);
    o += p.length;
  }
  return png;
}

type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as Rgb;

const PALETTE: Record<CategoryId, { top: Rgb; bottom: Rgb; ink: Rgb }> = {
  agni: { top: hex('#2A0E05'), bottom: hex('#0F0805'), ink: hex('#F7941D') },
  chandra: { top: hex('#1D2547'), bottom: hex('#0A0E1C'), ink: hex('#D9E0F0') },
  kaal: { top: hex('#1F1A1A'), bottom: hex('#060505'), ink: hex('#C21A36') },
};

/** Draw a placeholder for a category; `seed` varies the motif between designs. */
export function placeholderPng(
  category: CategoryId,
  width: number,
  height: number,
  seed = 0,
): Uint8Array {
  const { top, bottom, ink } = PALETTE[category];
  const rgb = new Uint8Array(width * height * 3);
  const cx = 0.5 + 0.08 * Math.sin(seed * 1.7);
  const cy = 0.48 + 0.06 * Math.cos(seed * 1.3);
  const s = Math.min(width, height);
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      let c = mix(top, bottom, ny);
      // Motif coordinates relative to the shorter edge.
      const dx = ((nx - cx) * width) / s;
      const dy = ((ny - cy) * height) / s;
      const r = Math.hypot(dx, dy);
      let a = 0;
      if (category === 'agni') {
        // Flame petals around a sun disc.
        const ang = Math.atan2(dy, dx);
        const petal = 0.26 + 0.07 * Math.sin(ang * (7 + (seed % 4)) + seed);
        a = Math.max(a, r < 0.12 ? 1 : 0, Math.abs(r - petal) < 0.012 ? 0.9 : 0);
        a = Math.max(a, Math.abs(r - 0.36) < 0.006 ? 0.6 : 0);
      } else if (category === 'chandra') {
        // Crescent moon + thin orbit.
        const inMoon = r < 0.22;
        const shadow = Math.hypot(dx - 0.09 - 0.02 * (seed % 3), dy - 0.04) < 0.2;
        a = Math.max(a, inMoon && !shadow ? 1 : 0, Math.abs(r - 0.34) < 0.004 ? 0.5 : 0);
      } else {
        // Time ring with tick marks.
        const ang = Math.atan2(dy, dx);
        const ticks =
          Math.abs(Math.sin(ang * (12 + (seed % 3) * 6))) > 0.97 && r > 0.26 && r < 0.32;
        a = Math.max(a, Math.abs(r - 0.24) < 0.01 ? 1 : 0, ticks ? 0.9 : 0, r < 0.04 ? 1 : 0);
      }
      // Diagonal "placeholder" hatch band near the bottom.
      if (ny > 0.86 && ny < 0.9 && Math.floor((x + y) / Math.max(4, s / 80)) % 2 === 0)
        a = Math.max(a, 0.25);
      if (a > 0) c = mix(c, ink, a);
      const i = (y * width + x) * 3;
      rgb[i] = c[0];
      rgb[i + 1] = c[1];
      rgb[i + 2] = c[2];
    }
  }
  return encodePng(width, height, rgb);
}
