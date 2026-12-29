// Houses in the mountain style: outline and place from the map, the look is made up here.
import * as THREE from 'three';
import { heightAt, hash, lerp } from './land.js';
import { weather } from './shade.js';

const C = (h) => new THREE.Color(h);
export const SNOW = C('#f3f6fb'), WOOD = C('#7b4a2a'), DARK = C('#4a2e1e'), HONEY = C('#b87b45'), STONE = C('#8b837a');
const PLASTER = ['#efe3cc', '#e6d3b3', '#f1ece2', '#d9b98d', '#e9d9c4', '#cfa77c', '#c9c2b6', '#dcc7a6'].map(C), TIMBER = [C('#7b4a2a'), C('#94602f'), C('#5d3a26')];
const TIN = ['#8e2f25', '#35543f', '#2f4a6b', '#6d3b22', '#5a5f66'].map(C);

/** Loose triangles with a colour and windows. */
export class Soup {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; }
  tri(a, b, c, k, uv) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2], n = [y * w - z * v, z * u - x * w, x * v - y * u], l = Math.hypot(...n) || 1; [a, b, c].forEach((q, i) => { this.p.push(q[0], q[1], q[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(k.r, k.g, k.b); this.w.push(...(uv ? uv[i] : [-1, -1, 0])); }); }
  quad(a, b, c, d, k, uv) { this.tri(a, b, c, k, uv && [uv[0], uv[1], uv[2]]); this.tri(a, c, d, k, uv && [uv[0], uv[2], uv[3]]); }
  /** A box standing on (x, y, z), `w` along (ux, uz), `d` across. */
  box(x, y, z, ux, uz, w, h, d, k) { const q = (s, t, e) => [x + (ux * s * w) / 2 - (uz * t * d) / 2, y + e * h, z + (uz * s * w) / 2 + (ux * t * d) / 2], a = q(-1, -1, 0), b = q(1, -1, 0), c = q(1, 1, 0), e = q(-1, 1, 0), A = q(-1, -1, 1), B = q(1, -1, 1), D = q(1, 1, 1), E = q(-1, 1, 1); this.quad(A, E, D, B, k); this.quad(a, A, B, b, k); this.quad(b, B, D, c, k); this.quad(c, D, E, e, k); this.quad(e, E, A, a, k); this.quad(a, b, c, e, k); }
  mesh(m) { const g = new THREE.BufferGeometry(), w = new Uint8Array(this.c.length), n = new Int8Array(this.n.length); this.c.forEach((v, i) => (w[i] = Math.round(Math.min(1, v) * 255))); this.n.forEach((v, i) => (n[i] = Math.round(v * 127))); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(w, 3, true)); g.setAttribute('aWin', new THREE.Float32BufferAttribute(this.w, 3)); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }
}

/** An alpine house on any outline: stone foot, plaster, timber under the eaves, balconies, a steep snowy roof with gables. */
export function house(s, B, id, { shop = false, lite = false } = {}) {
  let p = B.p, A = 0, L = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); }); if (A > 0) p = [...p].reverse(); A = Math.abs(A) / 2; if (A < 9) return [];
  const { lo, top, floors } = houseSize(B, A), n = p.length, r = hash(id, 11), wall = PLASTER[Math.floor(r * PLASTER.length)], timber = TIMBER[Math.floor(hash(id, 12) * 3)], F = 3.1, seed = Math.floor(r * 900);
  const N = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, l]; });
  const off = (d) => p.map((q, i) => { const a = N[(i + n - 1) % n], b = N[i], k = d / Math.max(0.45, 1 + a[0] * b[0] + a[1] * b[1]); return [q[0] + (a[0] + b[0]) * k, q[1] + (a[1] + b[1]) * k]; });
  const at = (q, y) => [q[0], y, q[1]], ring = (a, ya, b, yb, k) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.quad(at(a[i], ya), at(a[j], ya), at(b[j], yb), at(b[i], yb), k); } };
  const levels = [[lo, top - F * (floors - 1), STONE], [top - F * (floors - 1), top - (floors > 2 ? F : 0), wall], [top - F, top, timber]].filter((l, i) => l[1] > l[0] + 0.1 && (i < 2 || floors > 2));
  p.forEach((a, i) => { const b = p[(i + 1) % n], w = N[i][2], c = Math.max(1, Math.round(w / 3)); levels.forEach(([y0, y1, k], e) => s.quad(at(a, y0), at(b, y0), at(b, y1), at(a, y1), k, w > 2.4 ? [[0, y0], [c, y0], [c, y1], [0, y1]].map(([u, y]) => [u, (y - top) / F - 0.0001, (shop && e === 0 ? 1000 : 0) + seed + i]) : null));
    if (lite || w < 6.5) return; const ux = (b[0] - a[0]) / w, uz = (b[1] - a[1]) / w, ox = N[i][0], oz = N[i][1], cw = w / c; // balconies, three windows long
    for (let f = 1; f < floors - (floors > 4 ? 0 : 1) && floors > 2; f++) for (let k = hash(id, i) > 0.5 ? 0 : 1; k + 2 <= c; k += 4) { const m = Math.min(3, c - k), bw = m * cw - 0.5, t = (k + m / 2) * cw, y = top - F * (floors - f), x = a[0] + ux * t + ox * 0.6, z = a[1] + uz * t + oz * 0.6; if (y < heightAt(x, z) + 1.8) continue; s.box(x, y, z, ux, uz, bw, 0.14, 1.2, SNOW); const rx = x + ox * 0.56, rz = z + oz * 0.56; s.box(rx, y + 0.2, rz, ux, uz, bw, 0.72, 0.07, timber); s.box(rx, y + 0.92, rz, ux, uz, bw + 0.1, 0.09, 0.14, SNOW); for (const e of [-1, 1]) s.box(x + ux * e * (bw / 2 - 0.04), y + 0.2, z + uz * e * (bw / 2 - 0.04), ox, oz, 1.15, 0.72, 0.07, timber); }
  });
  if (n === 4 && A < 330) { // a simple gable along the longer side, tin edge showing under the snow
    const s0 = N[0][2] >= N[1][2] ? 0 : 1, e = off(0.95), [a, b2, c, d] = [0, 1, 2, 3].map((i) => e[(i + s0) % 4]), H = Math.min(5.5, N[(s0 + 1) % 4][2] * 0.42), mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], m1 = mid(b2, c), m2 = mid(d, a), w4 = [0, 1, 2, 3].map((i) => p[(i + s0) % 4]), w1 = mid(w4[1], w4[2]), w2 = mid(w4[3], w4[0]), y = top - 0.12, t = 0.42, tin = TIN[Math.floor(hash(id, 14) * TIN.length)];
    s.tri(at(w4[1], top), at(w4[2], top), at(w1, top + H * 0.9), timber); s.tri(at(w4[3], top), at(w4[0], top), at(w2, top + H * 0.9), timber);
    for (const [u, v, g1, g2] of [[a, b2, m1, m2], [c, d, m2, m1]]) { s.quad(at(u, y + t), at(v, y + t), at(g1, y + H + t), at(g2, y + H + t), SNOW); s.quad(at(u, y), at(v, y), at(v, y + t * 0.35), at(u, y + t * 0.35), tin); s.quad(at(u, y + t * 0.35), at(v, y + t * 0.35), at(v, y + t), at(u, y + t), SNOW); s.quad(at(v, y), at(g1, y + H), at(g1, y + H + t), at(v, y + t), tin); s.quad(at(g2, y + H), at(u, y), at(u, y + t), at(g2, y + H + t), tin); s.quad(at(v, y), at(u, y), at(g2, y + H), at(g1, y + H), DARK); }
    if (A > 45) { const f = 0.25 + hash(id, 30) * 0.5, x = lerp(m1[0], m2[0], f), z = lerp(m1[1], m2[1], f), h = y + H - 0.7; if (!lite) { s.box(x, h, z, 1, 0, 0.75, 1.9, 0.75, STONE); s.box(x, h + 1.9, z, 1, 0, 0.95, 0.24, 0.95, SNOW); } return [[x, h + 2.2, z]]; } return [];
  }
  const inset = Math.min(3.4, (A / L) * 0.85), rise = inset * 1.02, eave = off(1), lip = off(1.05), ridge = off(-inset); ring(off(0), top - 0.02, eave, top - 0.35, DARK); ring(eave, top - 0.35, lip, top + 0.05, DARK); ring(lip, top + 0.05, lip, top + 0.5, SNOW); ring(lip, top + 0.5, ridge, top + rise + 0.5, SNOW);
  for (const f of THREE.ShapeUtils.triangulateShape(ridge.map((q) => new THREE.Vector2(q[0], q[1])), [])) { const [a, b, c] = f.map((i) => at(ridge[i], top + rise + 0.5)); (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) > 0 ? s.tri(a, c, b, SNOW) : s.tri(a, b, c, SNOW); }
  if (A > 200 && !lite) p.forEach((a, i) => { // gables
    const b = p[(i + 1) % n], w = N[i][2]; if (w < 9) return; const c = Math.max(1, Math.floor(w / 10)), ux = (b[0] - a[0]) / w, uz = (b[1] - a[1]) / w, ox = N[i][0], oz = N[i][1];
    for (let k = 0; k < c; k++) { const t = ((k + 0.5) / c) * w, W = 2.3, q = (u, d, y) => [a[0] + ux * (t + u) + ox * d, top + y, a[1] + uz * (t + u) + oz * d], h = 1.7, g = h + 2.1, back = -inset - 0.4; s.quad(q(-W, 0.12, -0.6), q(W, 0.12, -0.6), q(W, 0.12, h), q(-W, 0.12, h), timber, [[0, -0.95, seed + k], [2, -0.95, seed + k], [2, -0.02, seed + k], [0, -0.02, seed + k]]); s.tri(q(-W, 0.12, h), q(W, 0.12, h), q(0, 0.12, g), timber); s.quad(q(W, 0.12, -0.6), q(W, back, -0.6), q(W, back, h), q(W, 0.12, h), wall); s.quad(q(-W, back, -0.6), q(-W, 0.12, -0.6), q(-W, 0.12, h), q(-W, back, h), wall);
      for (const e of [1, -1]) { const lo1 = q(e * (W + 0.6), 0.9, h - 0.5), hi1 = q(0, 0.9, g + 0.08), lo2 = q(e * (W + 0.6), back, h - 0.5), hi2 = q(0, back, g + 0.08), U1 = (v) => [v[0], v[1] + 0.42, v[2]]; s.quad(U1(lo1), U1(lo2), U1(hi2), U1(hi1), SNOW); s.quad(lo1, U1(lo1), U1(hi1), hi1, SNOW); s.quad(lo1, lo2, hi2, hi1, DARK); s.quad(lo1, lo2, U1(lo2), U1(lo1), SNOW); } }
  });
  const chimneys = []; if (A > 60) for (let k = 0; k < (A > 900 ? 3 : 1); k++) { const i = Math.floor(hash(id, 30 + k) * n), q = ridge[i], e = N[i], x = q[0] - e[0] * 0.8, z = q[1] - e[1] * 0.8, y = top + rise; if (!lite) { s.box(x, y - 0.6, z, 1, 0, 1, 2.6, 1, STONE); s.box(x, y + 2, z, 1, 0, 1.25, 0.28, 1.25, SNOW); } chimneys.push([x, y + 2.4, z]); }
  return chimneys;
}

/** Walls with windows. aWin = column, floor (negative, from the eaves), seed; from seed 1000 on it is a shop front. */
export const houseMaterial = () => weather(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), (s) => {
  s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 aWin; varying vec3 vWin; void main() { vWin=aWin;');
  s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vWin; uniform vec3 uZenith; float lamp;
    float pane(vec2 f,vec2 a,vec2 b,vec2 w){ vec2 q=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f)); return q.x*q.y; }
    void main() { lamp=0.;`).replace('#include <color_fragment>', `#include <color_fragment>
    if(vWin.y<0. && vWin.x>=0.){ vec2 c=floor(vWin.xy), f=fract(vWin.xy), w=fwidth(vWin.xy)*.6+.004; float shop=step(999.,vWin.z), r=fract(sin(dot(c,vec2(12.9,78.2))+floor(vWin.z)*3.7)*43758.5), fine=1.-smoothstep(.06,.25,max(w.x,w.y));
      vec2 a=mix(vec2(.27,.2),vec2(.05,.1),shop), b=mix(vec2(.73,.8),vec2(.95,.84),shop); float frame=pane(f,a-vec2(.045),b+vec2(.045),w), glass=pane(f,a,b,w), bar=(1.-smoothstep(.012,.012+w.x*1.5,abs(f.x-.5)))*fine;
      vec3 sky=mix(vec3(.05,.08,.12),uZenith*.55+uHaze*.35,clamp(f.y*.75+.1*r,0.,1.)*.6); vec3 inside=mix(sky,vec3(.62,.55,.45),step(.68,r)*.45*step(f.y,.55+r*.2)*(1.-shop));
      diffuseColor.rgb*=.95+.05*step(.5,fract(vWin.y*8.))*fine; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.78,.74),frame); diffuseColor.rgb=mix(diffuseColor.rgb,inside,glass*(1.-bar)); lamp=glass*(1.-bar)*max(step(.45,r)*(.45+r*.8),shop); }`)
    .replace('#include <opaque_fragment>', 'outgoingLight+=lamp*(uNight+.12*step(999.,vWin.z))*vec3(1.25,.62,.24);\n#include <opaque_fragment>');
});
/** Foot, eaves and number of floors of a building from the map. */
export function houseSize(B, A) { const hs = B.p.map((q) => heightAt(q[0], q[1])), lo = Math.min(...hs) - 1, hi = Math.max(...hs), hotel = /hotel|apart/.test(B.k + B.t), floors = B.l || (hotel ? (A > 500 ? 5 : 4) : A > 700 ? 5 : A > 300 ? 3 : A > 60 ? 2 : 1); return { lo, hi, floors, top: Math.max(hi + 2.4, (lo + 1 + hi) / 2 + floors * 3.1) }; }
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
