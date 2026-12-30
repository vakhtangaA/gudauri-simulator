// Heights of the ground. The GPU (shade.js) and the physics evaluate the very same spline.
export const INNER = { n: 1536, cell: 10 }, OUTER = { n: 768, cell: 80 };
export const INNER_SIZE = INNER.n * INNER.cell, WORLD_SIZE = OUTER.n * OUTER.cell;
export const EDGE0 = 7100, EDGE1 = 7500;
export const land = { inner: null, outer: null, map: null, mask: null, maskN: 1536, maskCanvas: null, dirCanvas: null, photo: {}, bare: null, snow: null, fresh: 0, force: { x: 0, y: 0, z: 0 } };

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function hash(x, y = 0) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function rng(seed) { let i = 0; return () => hash(seed, ++i); }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
}

const w = new Float64Array(8);
function spline(a, n, cell, x, z) {
  const gx = x / cell + n * 0.5 - 0.5, gz = z / cell + n * 0.5 - 0.5, i = Math.floor(gx), j = Math.floor(gz);
  for (let k = 0; k < 2; k++) {
    const t = k ? gz - j : gx - i, s = 1 - t, o = k * 4;
    w[o] = (s * s * s) / 6; w[o + 1] = (3 * t * t * t - 6 * t * t + 4) / 6; w[o + 2] = (3 * s * s * s - 6 * s * s + 4) / 6; w[o + 3] = (t * t * t) / 6;
  }
  let h = 0;
  for (let q = 0; q < 4; q++) {
    const r = clamp(j + q - 1, 0, n - 1) * n; let s = 0;
    for (let p = 0; p < 4; p++) s += w[p] * a[r + clamp(i + p - 1, 0, n - 1)];
    h += w[4 + q] * s;
  }
  return h;
}
export function heightAt(x, z) {
  const t = smooth(EDGE0, EDGE1, Math.max(Math.abs(x), Math.abs(z)));
  if (t <= 0) return spline(land.inner, INNER.n, INNER.cell, x, z);
  const o = spline(land.outer, OUTER.n, OUTER.cell, x, z);
  return t >= 1 ? o : lerp(spline(land.inner, INNER.n, INNER.cell, x, z), o, t);
}
/** [d height / dx, d height / dz] */
export function slopeAt(x, z, e = 1.5) { return [(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)]; }
/** channel 0 piste, 1 road or house, 2 wood; 0..1 */
export function maskAt(x, z, c) {
  const n = land.maskN, i = Math.floor((x / INNER_SIZE + 0.5) * n), j = Math.floor((z / INNER_SIZE + 0.5) * n);
  return i < 0 || j < 0 || i >= n || j >= n ? 0 : land.mask[(j * n + i) * 4 + c] / 255;
}

/** How much rock or grass showed through the snow in the satellite pictures, 0..1 */
export function bareAt(x, z) { const n = INNER.n, i = Math.floor(x / 10 + n / 2), j = Math.floor(z / 10 + n / 2); return i < 0 || j < 0 || i >= n || j >= n ? 0 : land.bare[j * n + i] / 255; }

/** `land.force` is the snow the player chose: x powder, y ice, z groomed; all 0 is the real mountain. */
/** What lies underfoot: powder and ice, 0..1 each. Neither means groomed on a piste and wind-packed beside it. Falling snow (land.fresh) buries the ice. */
const kind = { powder: 0, ice: 0, groomed: 0 };
export function snowAt(x, z) {
  const n = INNER.n, u = clamp(x / 10 + n / 2 - 0.5, 0, n - 1.001), v = clamp(z / 10 + n / 2 - 0.5, 0, n - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = (j * n + i) * 2, s = land.snow, at = (c) => lerp(lerp(s[k + c], s[k + 2 + c], f), lerp(s[k + n * 2 + c], s[k + n * 2 + 2 + c], f), g) / 255;
  kind.powder = at(0); kind.ice = smooth(0.35, 0.65, at(1)) * (1 - 0.85 * land.fresh); kind.groomed = 0;
  const F = land.force; if (F.x + F.y + F.z > 0.001) { const open = (1 - maskAt(x, z, 1)) * (1 - bareAt(x, z)); kind.powder = Math.max(kind.powder * (1 - F.y - F.z), F.x * 0.9 * (1 - maskAt(x, z, 0)) * open); kind.ice = Math.max(kind.ice * (1 - F.x - F.z), F.y * 0.85 * open); kind.groomed = F.z * open; } // the same sums as in terrain.js
  return kind;
}
/** The west wind strips the ridges and west faces down to ice and drops the snow in hollows and behind the crests, north faces keep it dry, and steep pistes get scraped. */
function layers() {
  const n = INNER.n, h = land.inner, o = new Uint8Array(n * n * 2);
  for (let j = 9; j < n - 9; j++) for (let i = 9; i < n - 9; i++) {
    const k = j * n + i, x = i * 10, z = j * 10, sx = (h[k + 1] - h[k - 1]) / 20, sz = (h[k + n] - h[k - n]) / 20, steep = Math.hypot(sx, sz), hump = clamp(((h[k] - (h[k - 3] + h[k + 3] + h[k - 3 * n] + h[k + 3 * n]) / 4) / 60 + (h[k] - (h[k - 9] + h[k + 9] + h[k - 9 * n] + h[k + 9 * n]) / 4) / 180) * 5, -1, 1);
    const piste = smooth(0.25, 0.75, land.mask[k * 4] / 255), road = land.mask[k * 4 + 1] / 255, wild = (1 - piste) * (1 - road) * (1 - land.bare[k] / 255), high = smooth(1900, 2900, h[k]), patch = noise(x / 47, z / 47) * 0.6 + noise(x / 19 + 5, z / 19) * 0.4;
    const powder = clamp(0.38 + 0.25 * high - 0.55 * sx + 0.4 * sz - 0.75 * hump + 0.3 * noise(x / 160, z / 160), 0, 1), swept = clamp(1.5 * hump + 0.8 * Math.max(0, sx) - 0.35 * sz + 0.55 * patch - 0.45, 0, 1) * smooth(0.25, 0.7, high);
    o[k * 2] = 255 * powder * wild * (1 - swept); o[k * 2 + 1] = 255 * Math.max(swept * wild, piste * (1 - road) * smooth(0.3, 0.5, steep) * smooth(0.05, 0.45, patch));
  }
  land.snow = o;
}

// Rough sizes in bytes, only for the loading bar.
const SIZE = { 'inner.bin': 450e3, 'far.bin': 500e3, 'map.json': 549e3, 'bare-in.webp': 128e3, 'bare-out.webp': 345e3, 'ground.webp': 6e3, 'fine.webp': 291e3 }, got = {};
let onBytes = () => {};
/** Downloads one file, reports every piece of it, and gives up when nothing arrives for 25 seconds. */
async function load(file) {
  const stop = new AbortController(); let timer; const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error('stalled: ' + file)), 25e3); };
  try {
    wait(); const r = await fetch(`./data/${file}?${__DATA__}`, { signal: stop.signal }); if (!r.ok) throw new Error(`${r.status} ${file}`); const parts = [], from = r.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await from.read(); if (done) break; wait(); parts.push(value); n += value.length; got[file] = Math.min(n, SIZE[file]); onBytes(); }
    got[file] = SIZE[file]; onBytes(); return new Blob(parts, { type: file.endsWith('.webp') ? 'image/webp' : '' });
  } finally { clearTimeout(timer); }
}

/** Undoes grid() in tools/build-data.mjs */
async function survey(file, n, unit) {
  let b = await (await load(file)).arrayBuffer(); const m = new Uint8Array(b, 0, 2);
  if (m[0] === 31 && m[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const d = new Uint8Array(b), q = new Int32Array(n * n), o = new Float32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const z = d[k] | (d[k + n * n] << 8); q[k] = ((z >> 1) ^ -(z & 1)) + (i ? q[k - 1] : 0) + (j ? q[k - n] : 0) - (i && j ? q[k - n - 1] : 0) + (k ? 0 : 2000 / unit); o[k] = q[k] * unit; }
  return o;
}
async function picture(file) { const i = new Image(), url = URL.createObjectURL(await load(file + '.webp')); i.src = url; try { await i.decode(); } finally { URL.revokeObjectURL(url); } return i; }
function gray(img) { const n = img.width, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, n, n).data, o = new Uint8Array(n * n); for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; return o; }

const ROAD = { trunk: 10, secondary: 8, residential: 5, unclassified: 5, service: 4, pedestrian: 5, construction: 8 };
function paint(size) {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: false }); g.fillStyle = '#000'; g.fillRect(0, 0, size, size); g.scale(size / INNER_SIZE, size / INNER_SIZE); g.translate(INNER_SIZE / 2, INNER_SIZE / 2); g.lineCap = g.lineJoin = 'round'; return [c, g]; };
  const [mask, g] = make(), [dir, d] = make(), m = land.map;
  const trace = (c, p) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); };
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = '#0000ff'; for (const p of m.woods) { trace(g, p); g.fill(); }
  g.fillStyle = '#000060'; for (const p of m.scrub) { trace(g, p); g.fill(); }
  g.strokeStyle = '#00ff00';
  for (const r of m.roads) if (ROAD[r.k] && !r.tunnel) { g.lineWidth = ROAD[r.k]; trace(g, r.p); g.stroke(); }
  g.strokeStyle = g.fillStyle = '#ff0000'; d.lineCap = 'butt';
  for (const p of m.pistes) {
    if (p.area) { trace(g, p.p); g.fill(); continue; }
    g.lineWidth = 30; trace(g, p.p); g.stroke(); d.lineWidth = 44; const lv = { novice: 40, easy: 100, intermediate: 160 }[p.level] ?? 220;
    for (let i = 1; i < p.p.length; i++) {
      const [ax, az] = p.p[i - 1], [bx, bz] = p.p[i], l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l;
      d.strokeStyle = `rgb(${Math.round(ux * 127 + 128)},${Math.round(uz * 127 + 128)},${lv})`;
      d.beginPath(); d.moveTo(ax - ux * 4, az - uz * 4); d.lineTo(bx + ux * 4, bz + uz * 4); d.stroke();
    }
  }
  return [mask, dir];
}

export async function loadLand(phone, progress) {
  const all = Object.values(SIZE).reduce((a, b) => a + b); onBytes = () => progress(0.65 * Object.values(got).reduce((a, b) => a + b, 0) / all);
  const [raw, outer, map, near, far, ground, bumps] = await Promise.all([survey('inner.bin', 768, 0.1), survey('far.bin', OUTER.n, 0.5), load('map.json').then(async (b) => JSON.parse(await b.text())), ...['bare-in', 'bare-out', 'ground', 'fine'].map(picture)]);
  land.map = map; { const g = map.lifts.find((l) => l.name === 'Goodaura').p[0]; land.base = { x: g[0], z: g[1] }; } progress(0.68);
  land.outer = outer; land.photo = { near, far, ground }; land.bare = gray(near); const fine = gray(bumps);
  [land.maskCanvas, land.dirCanvas] = paint(phone ? 2048 : 4096);
  // the same map, small, for the program itself
  const small = document.createElement('canvas'); small.width = small.height = land.maskN;
  const s = small.getContext('2d', { willReadFrequently: true }); s.drawImage(land.maskCanvas, 0, 0, land.maskN, land.maskN);
  land.mask = s.getImageData(0, 0, land.maskN, land.maskN).data;
  // where the ground should be smooth: pistes, roads and houses, with a soft edge
  const soft = document.createElement('canvas'); soft.width = soft.height = 512;
  const q = soft.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(small, 0, 0, 512, 512);
  q.setTransform(512 / INNER_SIZE, 0, 0, 512 / INNER_SIZE, 256, 256); q.fillStyle = '#0f0';
  for (const h of map.buildings) q.fillRect(h.p[0][0] - 25, h.p[0][1] - 25, 50, 50);
  const calm = q.getImageData(0, 0, 512, 512).data;
  progress(0.74); await new Promise((r) => setTimeout(r));
  // twice as fine as the survey, with the bumps the satellite pictures show and small rolls that nothing can see from up there
  const n = INNER.n, out = new Float32Array(n * n), m = 768;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * 10, z = (j + 0.5 - n / 2) * 10, u = clamp(i / 3 - 0.33, 0, 510.99), v = clamp(j / 3 - 0.33, 0, 510.99), ui = u | 0, vi = v | 0, fu = u - ui, fv = v - vi;
    const c = (p) => Math.max(calm[p], calm[p + 1]) / 255, o = (vi * 512 + ui) * 4;
    const still = Math.min(1, 1.6 * lerp(lerp(c(o), c(o + 4), fu), lerp(c(o + 2048), c(o + 2052), fu), fv));
    out[j * n + i] = spline(raw, m, 20, x, z) + ((fine[j * n + i] - 127.5) * (16 / 255) + noise(x / 85, z / 85) * 0.9 + noise(x / 34 + 9, z / 34) * 0.7) * (1 - 0.88 * still);
  }
  land.inner = out; layers(); progress(0.86);
}
