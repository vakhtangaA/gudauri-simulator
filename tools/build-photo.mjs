// Turns the satellite pictures into three small pictures for the site: where the ground is bare, what colour it is,
// and the bumps the height survey missed. `node tools/build-photo.mjs jan|mar` prepares a day, without a day it finishes.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { heights, band, light, bareness, relief, blur, clamp, smooth } from './photo-lib.mjs';

const N = 1536, day = process.argv[2], load = (f) => { const b = readFileSync(`raw/${f}.bin`); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
const picture = (file, n, data, ch, quality) => {
  writeFileSync('raw/tmp.pnm', Buffer.concat([Buffer.from(`P${ch === 3 ? 6 : 5} ${n} ${n} 255\n`), Buffer.from(Uint8Array.from(data, (v) => clamp(Math.round(v * 255), 0, 255)))]));
  execFileSync('python3', ['-c', `from PIL import Image; Image.open('raw/tmp.pnm').save('public/data/${file}.webp', quality=${quality}, method=6)`]);
  console.log(file, (readFileSync(`public/data/${file}.webp`).length / 1e3).toFixed(0), 'kB');
};
if (day) {
  const h = heights(N, 10), L = light(h, N, 10, day), b = bareness(day, 'in', N, 10); writeFileSync(`raw/bare-${day}.bin`, b); writeFileSync(`raw/fine-${day}.bin`, relief(day, N, 10, h, L, b));
} else {
  const map = JSON.parse(readFileSync('public/data/map.json')), a = load('fine-jan'), b = load('fine-mar'), bare = load('bare-jan'), mar = load('bare-mar');
  // roads and houses look bare from above, but the site draws those itself
  const made = new Float32Array(N * N), dot = (x, z, r) => { const i = Math.round(x / 10 + N / 2 - 0.5), j = Math.round(z / 10 + N / 2 - 0.5); for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (i + u >= 0 && j + v >= 0 && i + u < N && j + v < N) made[(j + v) * N + i + u] = 1; };
  for (const r of map.roads) for (let i = 1; i < r.p.length; i++) { const [x, z] = r.p[i - 1], [u, v] = r.p[i], l = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 6)); for (let q = 0; q <= l; q++) dot(x + ((u - x) * q) / l, z + ((v - z) * q) / l, 2); }
  for (const q of map.buildings) dot(q.p[0][0], q.p[0][1], 4);
  let aa = 0, bb = 0, ab = 0; for (let k = 0; k < a.length; k++) if (!made[k]) { aa += a[k] ** 2; bb += b[k] ** 2; ab += a[k] * b[k]; }
  console.log('bumps: jan', Math.sqrt(aa / a.length).toFixed(2), 'm, mar', Math.sqrt(bb / a.length).toFixed(2), 'm, agreement', (ab / Math.sqrt(aa * bb)).toFixed(2));
  for (let k = 0; k < bare.length; k++) bare[k] = bare[k] * 0.45 + mar[k] * 0.55;
  const w = blur(made.map((v) => 1 - v), N, 4), fill = blur(bare.map((v, k) => v * (1 - made[k])), N, 4), soft = blur(made, N, 2);
  for (let k = 0; k < bare.length; k++) if (made[k]) bare[k] = fill[k] / (w[k] + 0.05);
  picture('bare-in', N, bare, 1, 82);
  picture('fine', N, a.map((v, k) => 0.5 + ((v + b[k]) / 2) * (1 - clamp(soft[k] * 1.6, 0, 1)) / 16), 1, 92); // half is level, 16 m from black to white
  const far = bareness('jan', 'out', N, 40); picture('bare-out', N, far, 1, 80);
  const m = 512, rgb = ['B04', 'B03', 'B02'].map((q) => band('jan', q, 'out', m, 120)), snow = bareness('jan', 'out', m, 120), wt = blur(snow, m, 6), mean = [0, 0, 0]; let sum = 0;
  for (let k = 0; k < snow.length; k++) { sum += snow[k]; for (let c = 0; c < 3; c++) mean[c] += rgb[c][k] * snow[k]; } for (let c = 0; c < 3; c++) mean[c] /= sum; console.log('ground', mean.map((v) => v.toFixed(3)).join(' '), 'bare', (sum / snow.length).toFixed(3));
  const col = rgb.map((q) => blur(q.map((v, k) => v * snow[k]), m, 6)), out = new Float32Array(m * m * 3); for (let k = 0; k < snow.length; k++) for (let c = 0; c < 3; c++) out[k * 3 + c] = Math.sqrt((col[c][k] + mean[c] * 0.03) / (wt[k] + 0.03)); // square root keeps the dark tones
  picture('ground', m, out, 3, 85);
}
