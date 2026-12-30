// Turns raw/dem.tif (Copernicus GLO-30) and raw/osm.json (Overpass) into public/data.
// Local frame: metres, x = east, z = south, origin = ORIGIN.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fromFile } from 'geotiff';

const ORIGIN = { lat: 42.491, lon: 44.487 };
const M_LAT = 111080, M_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toXZ = (p) => [(p.lon - ORIGIN.lon) * M_LON, -(p.lat - ORIGIN.lat) * M_LAT];
const r1 = (v) => Math.round(v * 10) / 10;

// ---------- heights
const img = await (await fromFile('raw/dem.tif')).getImage();
const W = img.getWidth(), H = img.getHeight();
const [ox, oy] = img.getOrigin(), [rx, ry] = img.getResolution();
const dem = (await img.readRasters({ interleave: true }));
const px = (i, j) => dem[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function demAt(x, z) {
  const u = (ORIGIN.lon + x / M_LON - ox) / rx - 0.5, v = (ORIGIN.lat - z / M_LAT - oy) / ry - 0.5;
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, row = [];
  for (let k = -1; k < 3; k++) row.push(cr(px(i - 1, j + k), px(i, j + k), px(i + 1, j + k), px(i + 2, j + k), fu));
  return cr(...row, fv);
}
/** The first height counts from 2000 m, each other as the difference from what its neighbours suggest, low bytes then high bytes, gzipped: a third of the size. */
function grid(n, cell, unit, file, at = (i, j) => demAt((i + 0.5 - n / 2) * cell, (j + 0.5 - n / 2) * cell)) {
  const q = new Int32Array(n * n), out = Buffer.alloc(n * n * 2); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h = at(i, j), k = j * n + i; lo = Math.min(lo, h); hi = Math.max(hi, h); q[k] = Math.round(h / unit);
    const d = q[k] - ((i ? q[k - 1] : 0) + (j ? q[k - n] : 0) - (i && j ? q[k - n - 1] : 0)) - (k ? 0 : 2000 / unit), z = ((d << 1) ^ (d >> 31)) & 65535; out[k] = z & 255; out[k + n * n] = z >> 8;
  }
  const g = gzipSync(out, { level: 9 }); writeFileSync(`public/data/${file}`, g);
  console.log(file, n, cell, 'm', lo.toFixed(0), '..', hi.toFixed(0), (g.length / 1e6).toFixed(2), 'MB');
}
grid(768, 20, 0.1, 'inner.bin');
// The far land has a height every 80 m. The site draws a smooth curve near these points, not through them, which would shave the ridges off, so they are moved until the curve meets the real heights.
{
  const n = 768, cell = 80, real = new Float64Array(n * n), c = (v) => Math.min(n - 1, Math.max(0, v)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let h = 0; for (const [u, a] of [[-1, 1], [0, 4], [1, 1]]) for (const [v, b] of [[-1, 1], [0, 4], [1, 1]]) h += (a * b * demAt((i + 0.5 - n / 2) * cell + u * 40, (j + 0.5 - n / 2) * cell + v * 40)) / 36; real[j * n + i] = h; }
  let p = real.slice(); for (let k = 0; k < 6; k++) { const q = p.slice(); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let h = 0; for (const [u, a] of [[-1, 1], [0, 4], [1, 1]]) for (const [v, b] of [[-1, 1], [0, 4], [1, 1]]) h += (a * b * p[c(j + v) * n + c(i + u)]) / 36; q[j * n + i] += real[j * n + i] - h; } p = q; }
  grid(n, cell, 0.5, 'far.bin', (i, j) => p[j * n + i]);
}

// ---------- map
const els = JSON.parse(readFileSync('raw/osm.json')).elements;
const line = (g) => g.filter(Boolean).map((p) => toXZ(p).map(r1));
const title = (t) => (t['name:en'] || t.int_name || t.name || '').replace('Frini', 'Firni');
/** Georgian and Russian names, where the map has them. */
const local = (t) => { const ka = t['name:ka'] || (/[ა-ჰ]/.test(t.name || '') ? t.name : ''), ru = t['name:ru'] || ''; return { ...(ka && { ka }), ...(ru && { ru }) }; };
const len = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const map = { lifts: [], pistes: [], runs: [], buildings: [], roads: [], woods: [], scrub: [], water: [], streams: [], peaks: [], places: [] };
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3;
const rings = (e) => {
  if (e.type === 'way') return e.geometry ? [line(e.geometry)] : [];
  const parts = (e.members || []).filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry).map((m) => line(m.geometry)), out = [];
  while (parts.length) {
    let r = parts.shift(), go = true;
    while (go && !same(r[0], r.at(-1))) {
      go = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (same(p[0], r.at(-1))) r = r.concat(p.slice(1)); else if (same(p.at(-1), r.at(-1))) r = r.concat([...p].reverse().slice(1)); else continue;
        parts.splice(i, 1); go = true; break;
      }
    }
    if (r.length > 3) out.push(r);
  }
  return out;
};
const segs = [];
for (const e of els) {
  const t = e.tags || {};
  if (e.type === 'way' && /chair_lift|gondola|platter|magic_carpet/.test(t.aerialway || '')) {
    let p = line(e.geometry); if (demAt(...p[0]) > demAt(...p.at(-1))) p.reverse();
    map.lifts.push({ name: title(t) || 'Magic carpet', kind: t.aerialway, p });
  } else if (t['piste:type'] === 'downhill' && e.geometry) {
    let p = line(e.geometry); const name = t['piste:name'] || title(t), level = t['piste:difficulty'] || 'advanced';
    if (t.area === 'yes' || same(p[0], p.at(-1))) { map.pistes.push({ name, level, area: 1, p }); continue; }
    if (demAt(...p[0]) < demAt(...p.at(-1))) p.reverse();
    map.pistes.push({ name, level, p }); segs.push({ name, level, p });
  } else if (t.building) {
    for (const p of rings(e)) map.buildings.push({ p: p.slice(0, -1), l: parseFloat(t['building:levels']) || 0, n: title(t), k: t.building, t: t.tourism || t.amenity || '' });
  } else if (t.highway && e.geometry) map.roads.push({ k: t.highway, tunnel: t.tunnel ? 1 : 0, bridge: t.bridge ? 1 : 0, p: line(e.geometry) });
  else if (t.natural === 'wood' || t.landuse === 'forest') map.woods.push(...rings(e));
  else if (t.natural === 'scrub') map.scrub.push(...rings(e));
  else if (t.natural === 'water') map.water.push(...rings(e));
  else if (t.waterway && e.geometry) map.streams.push({ k: t.waterway, p: line(e.geometry) });
  else if (t.natural === 'peak') map.peaks.push({ n: title(t), e: parseFloat(t.ele) || 0, p: toXZ(e).map(r1), ...local(t) });
  else if (title(t) && (t.tourism || t.amenity || t.historic)) {
    const g = e.lat ? e : e.geometry?.[0] || e.members?.find((m) => m.geometry)?.geometry[0];
    if (g) map.places.push({ n: title(t), k: t.tourism || t.amenity || t.historic, p: toXZ(g).map(r1), ...local(t) });
  }
}
// Runs for the races: named pieces joined end to end, always downhill.
for (const name of new Set(segs.map((s) => s.name).filter(Boolean))) {
  const mine = segs.filter((s) => s.name === name).map((s) => ({ ...s }));
  for (let again = true; again;) {
    again = false;
    for (const a of mine) for (const b of mine) if (!again && a !== b && Math.hypot(a.p.at(-1)[0] - b.p[0][0], a.p.at(-1)[1] - b.p[0][1]) < 40) {
      a.p = a.p.concat(b.p.slice(1)); mine.splice(mine.indexOf(b), 1); again = true;
    }
  }
  const best = mine.sort((a, b) => len(b.p) - len(a.p))[0], drop = demAt(...best.p[0]) - demAt(...best.p.at(-1));
  if (len(best.p) > 500 && drop > 60) map.runs.push({ name, level: best.level, len: Math.round(len(best.p)), drop: Math.round(drop), p: best.p });
}
map.runs.sort((a, b) => b.drop - a.drop);
writeFileSync('public/data/map.json', JSON.stringify(map));
for (const k in map) console.log(k, map[k].length);
console.table(map.runs.map(({ p, ...r }) => ({ ...r, slope: Math.round((100 * r.drop) / r.len) + '%', top: demAt(...p[0]).toFixed(0) })));
console.table(map.lifts.map((l) => ({ name: l.name, kind: l.kind, len: Math.round(len(l.p)), from: demAt(...l.p[0]).toFixed(0), to: demAt(...l.p.at(-1)).toFixed(0) })));
console.log('places', map.places.map((p) => p.n + ':' + p.k).join(' | '));
console.log('Kazbek (5054 real):', Math.max(...[-60, -30, 0, 30, 60].flatMap((a) => [-60, -30, 0, 30, 60].map((b) => demAt(...((q) => [q[0] + a, q[1] + b])(toXZ({ lat: 42.6966, lon: 44.5186 })))))).toFixed(0), 'Sadzele (3307 real):', demAt(...toXZ({ lat: 42.5124653, lon: 44.512545 })).toFixed(0));
