// Shared by build-photo.mjs: heights, satellite bands and the light that fell on them, all in the local frame.
import { readFileSync } from 'node:fs';
import { fromFile } from 'geotiff';
const LAT = 42.491, LON = 44.487, M_LAT = 111080, R = Math.PI / 180, M_LON = 111320 * Math.cos(LAT * R), CX = 457880, CY = 4704660;
export const SUN = { jan: [23.46, 164.62], mar: [40.55, 155.3] };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function utm(la, lo) {
  const a = 6378137, e2 = 0.00669438, k = 0.9996, p = la * R, N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = 0.00673949674 * Math.cos(p) ** 2, A = (lo - 45) * R * Math.cos(p);
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32) * Math.sin(2 * p) + ((15 * e2 ** 2) / 256) * Math.sin(4 * p));
  return [500000 + k * N * (A + ((1 - T + C) * A ** 3) / 6), k * (M + N * Math.tan(p) * ((A * A) / 2 + ((5 - T + 9 * C) * A ** 4) / 24))];
}
const tif = await (await fromFile('raw/dem.tif')).getImage(), W = tif.getWidth(), H = tif.getHeight(), [ox, oy] = tif.getOrigin(), [rx, ry] = tif.getResolution(), dem = await tif.readRasters({ interleave: true });
const px = (i, j) => dem[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)], cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function demAt(x, z) { const u = (LON + x / M_LON - ox) / rx - 0.5, v = (LAT - z / M_LAT - oy) / ry - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, r = []; for (let k = -1; k < 3; k++) r.push(cr(px(i - 1, j + k), px(i, j + k), px(i + 1, j + k), px(i + 2, j + k), f)); return cr(...r, v - j); }
/** n x n cells of `cell` metres round the origin */
export function grid(n, cell, f) { const o = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o[j * n + i] = f((i + 0.5 - n / 2) * cell, (j + 0.5 - n / 2) * cell); return o; }
export const heights = (n, cell) => grid(n, cell, demAt);
/** One band on the local grid, as reflectance; 0 where there is no picture. `dx`, `dz` shift the picture. */
export function band(day, name, part, n, cell, dx = 0, dz = 0) {
  const half = part === 'in' ? 8200 : 32000, src = (part === 'in' ? ['MN'] : ['MN', 'MM']).map((t) => { const b = readFileSync(`raw/s2-${day}-${t}-${name}-${part}.bin`); return new Uint16Array(b.buffer, b.byteOffset, b.length / 2); }), m = Math.sqrt(src[0].length), res = (2 * half) / m;
  return grid(n, cell, (x, z) => {
    const [e, q] = utm(LAT - (z - dz) / M_LAT, LON + (x - dx) / M_LON), u = (e - CX + half) / res - 0.5, v = (CY + half - q) / res - 0.5, i = clamp(Math.floor(u), 0, m - 2), j = clamp(Math.floor(v), 0, m - 2), f = clamp(u - i, 0, 1), g = clamp(v - j, 0, 1);
    for (const s of src) { const a = s[j * m + i], b = s[j * m + i + 1], c = s[(j + 1) * m + i], d = s[(j + 1) * m + i + 1]; if (a && b && c && d) return ((a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g) / 10000; }
    return 0;
  });
}
/** What the sun gives each cell: cosine of the angle, 0 in cast shadow */
export function light(h, n, cell, day) {
  const [el, az] = SUN[day], cx = Math.sin(az * R) * Math.cos(el * R), cz = -Math.cos(az * R) * Math.cos(el * R), cy = Math.sin(el * R), o = new Float32Array(n * n), t = Math.tan(el * R), ax = Math.sin(az * R), az_ = -Math.cos(az * R);
  const at = (u, v) => { const i = clamp(Math.floor(u), 0, n - 2), j = clamp(Math.floor(v), 0, n - 2), f = clamp(u - i, 0, 1), g = clamp(v - j, 0, 1), k = j * n + i; return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + n] * (1 - f) + h[k + n + 1] * f) * g; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const l = Math.max(0, i - 1), r = Math.min(n - 1, i + 1), u = Math.max(0, j - 1), d = Math.min(n - 1, j + 1), sx = (h[j * n + r] - h[j * n + l]) / ((r - l) * cell), sz = (h[d * n + i] - h[u * n + i]) / ((d - u) * cell);
    let c = (cy - sx * cx - sz * cz) / Math.hypot(1, sx, sz), s = 1; if (c > 0) for (let q = 1.5; q * cell < 6000; q *= 1.1) { const x = i + ax * q, y = j + az_ * q; if (x < 0 || y < 0 || x > n - 1 || y > n - 1) break; s = Math.min(s, (h[j * n + i] + t * q * cell - at(x, y)) / (q * cell * 0.03) + 0.6); if (s <= 0) break; }
    o[j * n + i] = Math.max(0, c) * clamp(s, 0, 1);
  }
  return o;
}
export function blur(a, n, r) { // three box passes, close to a gaussian
  let s = Float32Array.from(a), t = new Float32Array(n * n); const w = 2 * r + 1;
  for (let k = 0; k < 6; k++) { const di = k % 2 ? n : 1, dj = k % 2 ? 1 : n; for (let j = 0; j < n; j++) { const o = j * dj; let v = 0; for (let i = -r; i <= r; i++) v += s[o + clamp(i, 0, n - 1) * di]; for (let i = 0; i < n; i++) { t[o + i * di] = v / w; v += s[o + Math.min(n - 1, i + r + 1) * di] - s[o + Math.max(0, i - r) * di]; } } [s, t] = [t, s]; }
  return s;
}
export function fft(re, im, n, inv) { // rows, then columns, in place
  const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos((2 * Math.PI * i) / n); s[i] = (inv ? 1 : -1) * Math.sin((2 * Math.PI * i) / n); }
  const a = new Float64Array(n), b = new Float64Array(n), bits = Math.log2(n), rev = Array.from({ length: n }, (_, i) => { let r = 0; for (let k = 0; k < bits; k++) r |= ((i >> k) & 1) << (bits - 1 - k); return r; });
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < n; j++) {
    const o = pass ? j : j * n, d = pass ? n : 1; for (let i = 0; i < n; i++) { a[rev[i]] = re[o + i * d]; b[rev[i]] = im[o + i * d]; }
    for (let m = 1; m < n; m *= 2) for (let k = 0; k < n; k += 2 * m) for (let q = 0; q < m; q++) { const w = (q * n) / (2 * m), x = k + q, y = x + m, u = a[y] * c[w] - b[y] * s[w], v = a[y] * s[w] + b[y] * c[w]; a[y] = a[x] - u; b[y] = b[x] - v; a[x] += u; b[x] += v; }
    const f = inv ? 1 / n : 1; for (let i = 0; i < n; i++) { re[o + i * d] = a[i] * f; im[o + i * d] = b[i] * f; }
  }
}
/** Bare ground 0..1 (rock, grass, road) from the snow index, which hardly cares about light, sharpened with the 10 m brightness. */
export function bareness(day, part, n, cell) {
  const g = band(day, 'B03', part, n, cell), s = band(day, 'B11', part, n, cell), r = band(day, 'B04', part, n, cell), o = new Float32Array(n * n), top = blur(r, n, Math.round(150 / cell));
  for (let k = 0; k < o.length; k++) { const i = (g[k] - s[k]) / (g[k] + s[k] + 1e-4), bright = r[k] / (top[k] + 0.02); o[k] = clamp(smooth(0.72, 0.3, i), 0, 1) * smooth(1.25, 0.7, bright * (0.55 + 0.6 * smooth(0.35, 0.75, r[k]))); }
  return o;
}
/** Bumps the 30 m survey missed, read from how bright the snow is: brighter faces the sun. Metres. */
export function relief(day, n, cell, h, L, bare) {
  const b = band(day, 'B08', 'in', n, cell), [el, az] = SUN[day], ax = Math.sin(az * R), ay = -Math.cos(az * R), near = blur(b, n, Math.round(70 / cell)), N = 2048, re = new Float32Array(N * N), im = new Float32Array(N * N), pad = (N - n) >> 1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let x = Math.abs(i - pad), y = Math.abs(j - pad); if (x >= n) x = 2 * n - 2 - x; if (y >= n) y = 2 * n - 2 - y; const k = y * n + x;
    re[j * N + i] = clamp(b[k] / (near[k] + 0.03) - 1, -0.45, 0.45) * -1.25 * Math.max(0.2, L[k]) / Math.cos(el * R) * smooth(0.03, 0.2, L[k]) * (1 - bare[k]);
  }
  fft(re, im, N, false);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const f = (2 * Math.PI) / (N * cell), kx = (i < N / 2 ? i : i - N) * f, ky = (j < N / 2 ? j : j - N) * f, k2 = kx * kx + ky * ky, d = kx * ax + ky * ay, wave = (2 * Math.PI) / Math.sqrt(k2 + 1e-12), q = (d / (d * d + 0.12 * k2 + 1e-9)) * smooth(18, 34, wave) * smooth(330, 150, wave), o = j * N + i, a = re[o], c = im[o];
    re[o] = c * q; im[o] = -a * q;
  }
  fft(re, im, N, true); const out = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = re[(j + pad) * N + i + pad]; return out;
}
