// Everything that stands on the mountain.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { land, heightAt, slopeAt, maskAt, hash, clamp, lerp, INNER_SIZE } from './land.js';
import { weather, U } from './shade.js';

const M = new THREE.Matrix4(), V = new THREE.Vector3(), Qt = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Col = new THREE.Color();
/** Gives a geometry one colour, so that parts of many colours can be one mesh. */
export function tint(g, color) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
export const box = (w, h, d, x, y, z, c, ry = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), c);
export const rod = (r, a, b, c, seg = 6) => { const d = new THREE.Vector3().subVectors(b, a), l = d.length(); return tint(new THREE.CylinderGeometry(r, r, l, seg).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(a.x, a.y, a.z), c); };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const paint = () => weather(new THREE.MeshLambertMaterial({ vertexColors: true }));

/** Finds things by place. */
export class Hash { constructor(s) { this.s = s; this.m = new Map(); } key(x, z) { return Math.floor(x / this.s) * 100003 + Math.floor(z / this.s); } add(x, z, o) { const k = this.key(x, z); (this.m.get(k) || this.m.set(k, []).get(k)).push(o); } near(x, z, f) { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = this.m.get(this.key(x + i * this.s, z + j * this.s)); if (l) for (const o of l) f(o); } } }

export function label(text, { size = 0.034, color = '#fff', back = '#12203a', sub = '' } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = '800 44px FiraGO, sans-serif'; g.font = f; const w = Math.ceil(g.measureText(text + (sub ? '  ' + sub : '')).width) + 48; c.width = w; c.height = 84;
  g.fillStyle = back; g.beginPath(); g.roundRect(0, 0, w, 70, 10); g.fill(); g.beginPath(); g.moveTo(w / 2 - 12, 69); g.lineTo(w / 2, 84); g.lineTo(w / 2 + 12, 69); g.fill();
  g.font = f; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 24, 37); if (sub) { g.globalAlpha = 0.65; g.fillText('  ' + sub, 24 + g.measureText(text).width, 37); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false })); s.center.set(0.5, 0); s.scale.set((size * w) / 84, size, 1); return s;
}

// ---------- lifts
export class Lifts {
  constructor(scene) {
    this.all = []; this.posts = new Hash(20); const solid = [], cable = [];
    for (const l of land.map.lifts) {
      if (l.kind === 'magic_carpet') continue;
      const gondola = l.kind === 'gondola', tall = gondola ? 13 : l.kind === 'platter' ? 5.5 : 9.5, half = gondola ? 3 : 2.4, hang = gondola ? 5.2 : l.kind === 'platter' ? 3.4 : 4.6;
      const pts = []; let D = 0; // a point every 5 m
      for (let i = 1; i < l.p.length; i++) { const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i], len = Math.hypot(bx - ax, bz - az); for (let d = 0; d < len; d += 5) pts.push([ax + ((bx - ax) * d) / len, az + ((bz - az) * d) / len, D + d]); D += len; }
      const last = l.p.at(-1); pts.push([last[0], last[1], D]);
      const posts = [0], every = gondola ? 130 : 105, n = Math.max(1, Math.round(D / every)); for (let i = 1; i <= n; i++) posts.push(Math.round(((pts.length - 1) * i) / n));
      const ground = pts.map((p) => heightAt(p[0], p[1])), y = new Array(pts.length), top = posts.map((i, k) => ground[i] + (k === 0 || k === n ? 4.4 + hang * 0.35 : tall));
      for (let pass = 0; pass < 6; pass++) for (let k = 0; k < n; k++) { let need = 0; const a = posts[k], b = posts[k + 1]; for (let i = a; i <= b; i++) { const t = (i - a) / (b - a || 1); y[i] = lerp(top[k], top[k + 1], t) - 4 * t * (1 - t) * (b - a) * 5 * 0.012; if (i > a + 3 && i < b - 3) need = Math.max(need, ground[i] + hang + 1.6 - y[i]); } if (need > 0) { if (k > 0) top[k] += need * 0.7; if (k + 1 < n) top[k + 1] += need * 0.7; } }
      const L = { name: l.name, kind: l.kind, D, pts, y, half, hang, gondola, offset: 0, speed: 5, base: v3(l.p[0][0], ground[0], l.p[0][1]), end: v3(last[0], ground.at(-1), last[1]), gap: gondola ? 42 : l.kind === 'platter' ? 14 : 21 };
      L.dir = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / q, (b[1] - a[1]) / q]; };
      this.all.push(L);
      posts.forEach((i, k) => {
        const [x, z] = pts[i], [dx, dz] = L.dir(i), ry = Math.atan2(dx, dz), g = ground[i];
        if (k && k < n) { const h = y[i] - g; solid.push(tint(new THREE.CylinderGeometry(0.28, 0.5, h + 1.4, 8).translate(x, g + h / 2 - 0.4, z), '#8d99a6'), box(half * 2 + 0.7, 0.4, 0.5, x, y[i] + 0.35, z, '#5d6a78', ry), box(0.35, 0.25, 2.6, x + dz * half, y[i] + 0.1, z - dx * half, '#e9a51f', ry), box(0.35, 0.25, 2.6, x - dz * half, y[i] + 0.1, z + dx * half, '#e9a51f', ry)); this.posts.add(x, z, { x, z, r: 0.75 }); }
        else if (l.name === 'Goodaura' && !k) this.posts.add(x + 5.6, z + 9, { x: x + 5.6, z: z + 9, r: 0.8 }); // its hall stands in quarter.js
        else { // stations
          const s = k ? 1 : -1, cx = x + dx * s * 1.5, cz = z + dz * s * 1.5, w = half * 2 + (gondola ? 5 : 2.4), len = gondola ? 17 : 9, c = gondola ? '#d8322b' : '#22508f';
          solid.push(box(w, gondola ? 2.6 : 1.9, len, cx, y[i] + 1, cz, c, ry), box(w + 0.6, 0.35, len + 0.6, cx, y[i] + (gondola ? 2.5 : 2.1), cz, '#f3f6fa', ry), box(w + 0.05, 0.5, len + 0.05, cx, y[i] + 0.15, cz, '#f2f4f6', ry), box(1.1, y[i] - g + 2, 1.6, cx, g + (y[i] - g) / 2 - 1, cz, '#77818c', ry), box(1.1, y[i] - g + 2, 1.2, cx + dx * s * len * 0.36, g + (y[i] - g) / 2 - 1, cz + dz * s * len * 0.36, '#77818c', ry));
          const hx = x + dz * (half + 5.5), hz = z - dx * (half + 5.5), hg = heightAt(hx, hz); solid.push(box(3, 3.4, 3.6, hx, hg + 1.1, hz, '#7a4b2c', ry), box(3.6, 0.45, 4.2, hx, hg + 2.95, hz, '#f1f5fa', ry), box(3.04, 0.9, 2.2, hx, hg + 1.7, hz, '#23303d', ry)); this.posts.add(hx, hz, { x: hx, z: hz, r: 2.2 }); this.posts.add(cx, cz, { x: cx, z: cz, r: 0.9 });
        }
      });
      for (let i = 1; i < pts.length; i++) for (const s of [1, -1]) { const [ax, az] = L.dir(i - 1), [bx, bz] = L.dir(i); cable.push(pts[i - 1][0] - az * half * s, y[i - 1] + 0.3, pts[i - 1][1] + ax * half * s, pts[i][0] - bz * half * s, y[i] + 0.3, pts[i][1] + bx * half * s); }
    }
    const m = new THREE.Mesh(mergeGeometries(solid), paint()); m.castShadow = m.receiveShadow = true; scene.add(m);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cable, 3)); scene.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x2a323c })));
    const chair = mergeGeometries([rod(0.05, v3(0, 0.3, 0), v3(0, -2.2, 0), '#59636e'), rod(0.05, v3(-1.3, -2.2, 0), v3(1.3, -2.2, 0), '#59636e'), rod(0.05, v3(-1.3, -2.2, 0), v3(-1.3, -4, 0.1), '#59636e'), rod(0.05, v3(1.3, -2.2, 0), v3(1.3, -4, 0.1), '#59636e'), box(2.6, 0.14, 0.62, 0, -4, 0.05, '#1f4f9b'), box(2.6, 0.75, 0.1, 0, -3.55, -0.27, '#2a62b8'), box(2.6, 0.06, 0.06, 0, -3.5, 0.55, '#c9d0d8')]);
    const cabin = mergeGeometries([rod(0.07, v3(0, 0.3, 0), v3(0, -2.4, 0), '#59636e'), tint(new RoundedBoxGeometry(2, 1.95, 2.25, 1, 0.3).translate(0, -3.82, 0), '#d8322b'), tint(new RoundedBoxGeometry(2.05, 0.86, 1.72, 1, 0.16).translate(0, -3.52, 0), '#1b2a38'), tint(new RoundedBoxGeometry(1.5, 0.86, 2.3, 1, 0.16).translate(0, -3.52, 0), '#1b2a38'), box(1.2, 0.12, 1.4, 0, -2.84, 0, '#f2f4f6'), box(0.08, 0.86, 0.06, 1.01, -3.52, 0, '#d8322b'), box(0.08, 0.86, 0.06, -1.01, -3.52, 0, '#d8322b'), box(0.24, 0.6, 1.3, 1.1, -4.25, 0, '#e9edf1')]);
    const tbar = mergeGeometries([rod(0.03, v3(0, 0.3, 0), v3(0, -3, 0), '#59636e'), tint(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 10).translate(0, -3, 0), '#e9a51f')]);
    const inst = (g, n) => { const o = new THREE.InstancedMesh(g, paint(), n); o.frustumCulled = false; o.castShadow = true; scene.add(o); return o; };
    this.mesh = { chair_lift: inst(chair, 900), gondola: inst(cabin, 420), platter: inst(tbar, 60) };
  }
  /** Place of a chair `s` metres along; side 1 goes up, -1 comes down. */
  at(L, s, side, out) {
    s = clamp(s, 0, L.D - 0.01); let i = Math.min(L.pts.length - 2, Math.floor((s / L.D) * (L.pts.length - 1))); while (i < L.pts.length - 2 && L.pts[i + 1][2] < s) i++; while (i > 0 && L.pts[i][2] > s) i--;
    const a = L.pts[i], b = L.pts[i + 1], t = clamp((s - a[2]) / (b[2] - a[2] || 1), 0, 1), q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / q, dz = (b[1] - a[1]) / q;
    out.set(lerp(a[0], b[0], t) - dz * L.half * side, lerp(L.y[i], L.y[i + 1], t), lerp(a[1], b[1], t) + dx * L.half * side); return Math.atan2(dx * side, dz * side);
  }
  update(dt, eye) {
    const n = { chair_lift: 0, gondola: 0, platter: 0 };
    for (const L of this.all) {
      L.offset = (L.offset + L.speed * dt) % (L.gap * 1e4); const mx = (L.base.x + L.end.x) / 2, mz = (L.base.z + L.end.z) / 2; if (Math.hypot(eye.x - mx, eye.z - mz) > L.D / 2 + 1300) continue;
      const mesh = this.mesh[L.kind], count = Math.floor(L.D / L.gap), shift = L.offset % L.gap;
      for (let i = 0; i <= count; i++) for (const side of [1, -1]) { const s = i * L.gap + (side > 0 ? shift : L.gap - shift); if (s > L.D || n[L.kind] >= mesh.instanceMatrix.count) continue; const r = this.at(L, s, side, V); if (V.distanceToSquared(eye) > 1300 * 1300) continue; mesh.setMatrixAt(n[L.kind]++, M.compose(V, Qt.setFromAxisAngle(UP, r), S.set(1, 1, 1))); }
    }
    for (const k in n) { this.mesh[k].count = n[k]; this.mesh[k].instanceMatrix.needsUpdate = true; }
  }
}

// ---------- houses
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
    .replace('#include <opaque_fragment>', 'outgoingLight+=lamp*(uNight+.12*step(999.,vWin.z))*vec3(1.6,.86,.36);\n#include <opaque_fragment>');
});
export const isNew = (b) => Math.hypot(b.p[0][0] - land.base.x, b.p[0][1] - land.base.z) < 450;
/** Foot, eaves and number of floors of a building from the map. */
export function houseSize(B, A) { const hs = B.p.map((q) => heightAt(q[0], q[1])), lo = Math.min(...hs) - 1, hi = Math.max(...hs), hotel = /hotel|apart/.test(B.k + B.t), floors = B.l || (hotel ? (A > 500 ? 5 : 4) : A > 700 ? 5 : A > 300 ? 3 : A > 60 ? 2 : 1); return { lo, hi, floors, top: Math.max(hi + 2.4, (lo + 1 + hi) / 2 + floors * 3.1) }; }
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export class Village {
  constructor(scene) {
    this.cells = new Hash(60); const pos = [], nor = [], col = [], win = [];
    const WALL = ['#b98d62', '#8a5a37', '#d9cdb8', '#a69d92', '#6f4a33', '#c9b79a', '#e3ddd2', '#97503a', '#5f6770'].map((c) => new THREE.Color(c)), SNOW = new THREE.Color('#eef3f9'), EAVE = new THREE.Color('#4a3326');
    const tri = (a, b, c, k, uv) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2], n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], l = Math.hypot(...n) || 1; [a, b, c].forEach((q, i) => { pos.push(...q); nor.push(n[0] / l, n[1] / l, n[2] / l); col.push(k.r, k.g, k.b); win.push(...(uv ? uv[i] : [-1, -1, 0])); }); };
    const quad = (a, b, c, d, k, uv) => { tri(a, b, c, k, uv && [uv[0], uv[1], uv[2]]); tri(a, c, d, k, uv && [uv[0], uv[2], uv[3]]); };
    land.map.buildings.forEach((B, id) => {
      let p = B.p; if (p.length < 3) return; let A = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; }); if (A > 0) p = [...p].reverse(); A = Math.abs(A) / 2; if (A < 9) return;
      const { lo, top } = houseSize(B, A), old = !isNew(B), seed = hash(id, 5), k = WALL[Math.floor(seed * WALL.length)];
      if (old) p.forEach((a, i) => { const b = p[(i + 1) % p.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(w / 3)), h = top - lo, s = seed * 99 + i; quad([a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], k, w > 2.4 ? [[0, -h / 3.1, s], [n, -h / 3.1, s], [n, 0, s], [0, 0, s]] : null); });
      const e = p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; let x = 0, z = 0; for (const [m, n] of [[a, q], [q, b]]) { const l = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1; x += -(n[1] - m[1]) / l; z += (n[0] - m[0]) / l; } return [q[0] + x * 0.5, q[1] + z * 0.5]; });
      const up = (q, y) => [q[0], y, q[1]];
      if (!old); else if (p.length === 4 && A < 900) { // gable roof along the longer side
        const L = (i) => Math.hypot(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]), s = L(0) >= L(1) ? 0 : 1, [a, b, c, d] = [0, 1, 2, 3].map((i) => e[(i + s) % 4]), H = Math.min(6, L(s + 1 & 3) * 0.36), m1 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], m2 = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2], t = top - 0.1;
        for (const [o, k2] of [[0, EAVE], [0.38, SNOW]]) { const y = t + o; quad(up(a, y), up(b, y), up(m1, y + H), up(m2, y + H), k2); quad(up(c, y), up(d, y), up(m2, y + H), up(m1, y + H), k2); tri(up(b, y - 0), up(c, y), up(m1, y + H), o ? k : k); tri(up(d, y), up(a, y), up(m2, y + H), k); }
        quad(up(a, t), up(b, t), up(b, t + 0.38), up(a, t + 0.38), SNOW); quad(up(c, t), up(d, t), up(d, t + 0.38), up(c, t + 0.38), SNOW);
      } else {
        const y = top + 0.55; e.forEach((a, i) => { const b = e[(i + 1) % e.length]; quad(up(a, top - 0.25), up(b, top - 0.25), up(b, y), up(a, y), SNOW); });
        for (const f of THREE.ShapeUtils.triangulateShape(e.map((q) => new THREE.Vector2(q[0], q[1])), [])) { const [a, b, c] = f.map((i) => up(e[i], y)); (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) > 0 ? tri(a, c, b, SNOW) : tri(a, b, c, SNOW); }
      }
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, r = Math.max(...p.map((q) => Math.hypot(q[0] - cx, q[1] - cz))), o = { p, top: top + 0.5, r, x: cx, z: cz }; for (let x = cx - r; x < cx + r + 60; x += 60) for (let z = cz - r; z < cz + r + 60; z += 60) this.cells.add(Math.min(x, cx + r), Math.min(z, cz + r), o);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aWin', new THREE.Float32BufferAttribute(win, 3));
    const m = new THREE.Mesh(g, houseMaterial()); m.castShadow = m.receiveShadow = true; scene.add(m); this.count = land.map.buildings.length;
  }
  hit(x, z) { let r = null; const l = this.cells.m.get(this.cells.key(x, z)); if (l) for (const b of l) if (Math.abs(x - b.x) < b.r && Math.abs(z - b.z) < b.r && inside(b.p, x, z)) r = b; return r; }
}

// ---------- trees and rocks, only around the eye
const CELL = 160;
export class Wild {
  constructor(scene, phone) {
    this.R = phone ? 480 : 800; this.cells = new Map(); this.at = ''; const cone = (r, h, y, s, c) => tint(new THREE.ConeGeometry(r, h, s, 1, true).translate(0, y, 0), c);
    const near = mergeGeometries([tint(new THREE.CylinderGeometry(0.14, 0.24, 2, 5).translate(0, 0.8, 0), '#3d2b20'), cone(1.9, 2.9, 2.9, 8, '#1d3a2c'), cone(1.55, 2.7, 4.5, 8, '#24463a'), cone(1.1, 2.4, 6.1, 7, '#2a5043'), cone(0.62, 1.9, 7.6, 6, '#315a4c'), cone(1.42, 1.0, 3.95, 8, '#e6edf4'), cone(1.12, 0.95, 5.5, 8, '#eaf0f6'), cone(0.72, 0.9, 6.9, 7, '#edf2f7'), cone(0.4, 0.9, 8.15, 6, '#f1f5f9')]);
    const far = mergeGeometries([cone(1.8, 4.2, 3.2, 5, '#264539'), cone(1.15, 3.8, 6.1, 5, '#48655c'), cone(0.6, 1.6, 7.7, 4, '#dbe4ec')]);
    const rg = new THREE.IcosahedronGeometry(1, 1), p = rg.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = 0.72 + 0.5 * hash(Math.round(V.x * 50), Math.round(V.y * 50 + V.z * 990)); p.setXYZ(i, V.x * k, V.y * k * 0.8, V.z * k); } rg.computeVertexNormals(); const rock = tint(rg, '#4c4744'), c = rock.attributes.color; for (let i = 0; i < c.count; i++) if (rock.attributes.normal.getY(i) > 0.62) c.setXYZ(i, 0.86, 0.9, 0.95);
    const inst = (g, n, sh) => { const o = new THREE.InstancedMesh(g, paint(), n); o.setColorAt(0, Col.set('#fff')); o.frustumCulled = false; o.castShadow = sh; o.receiveShadow = sh; scene.add(o); return o; };
    this.near = inst(near, 1600, true); this.far = inst(far, phone ? 6000 : 15000, false); this.rock = inst(rock, 2500, false);
  }
  cell(i, j) {
    const key = i + ',' + j; let c = this.cells.get(key); if (c) return c; c = { trees: [], rocks: [] };
    const step = 11, n = Math.floor(CELL / step);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const id = (i * 5000 + a) * 7 + 1, jd = (j * 5000 + b) * 7 + 3, x = i * CELL + (a + hash(id, jd)) * step, z = j * CELL + (b + hash(id + 1, jd)) * step, q = hash(id + 2, jd); if (Math.max(Math.abs(x), Math.abs(z)) > INNER_SIZE / 2 - 20) continue;
      const wood = maskAt(x, z, 2), clear = maskAt(x, z, 0) + maskAt(x, z, 1); if (clear > 0.12) continue;
      if (q < wood * 0.8) { const y = heightAt(x, z); if (y < 2550) c.trees.push({ x, y: y - 0.2, z, s: 0.65 + hash(id + 3, jd) * 0.75, r: q * 40, t: hash(id + 4, jd) }); }
      else if (q > 0.965) { const [sx, sz] = slopeAt(x, z, 6), k = Math.hypot(sx, sz); if (k > 0.42 && hash(id + 5, jd) < k * 0.9) { const s = 0.6 + hash(id + 6, jd) ** 3 * 3.4; c.rocks.push({ x, y: heightAt(x, z) - s * 0.12, z, s, r: q * 900 }); } }
    }
    if (this.cells.size > 900) this.cells.clear(); this.cells.set(key, c); return c;
  }
  update(eye) {
    const key = Math.round(eye.x / 25) + ',' + Math.round(eye.z / 25); if (key === this.at) return; this.at = key; const R = this.R, i0 = Math.floor((eye.x - R) / CELL), i1 = Math.floor((eye.x + R) / CELL), j0 = Math.floor((eye.z - R) / CELL), j1 = Math.floor((eye.z + R) / CELL); let a = 0, b = 0, r = 0;
    const put = (m, i, o, y) => { m.setMatrixAt(i, M.compose(V.set(o.x, o.y, o.z), Qt.setFromAxisAngle(UP, o.r), S.set(o.s, y, o.s))); };
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.cell(i, j);
      for (const o of c.trees) { const d = Math.hypot(o.x - eye.x, o.z - eye.z); if (d > R) continue; const k = o.s * clamp((R - d) / 90, 0.05, 1); Col.setRGB(0.8 + o.t * 0.4, 0.82 + o.t * 0.3, 0.8 + o.t * 0.25); if (d < 130 && a < 1600) { put(this.near, a, o, k); this.near.setColorAt(a++, Col); } else if (b < this.far.instanceMatrix.count) { put(this.far, b, o, k); this.far.setColorAt(b++, Col); } }
      for (const o of c.rocks) if (r < 2500 && Math.hypot(o.x - eye.x, o.z - eye.z) < 140 + o.s * 160) { put(this.rock, r, o, o.s); this.rock.setColorAt(r++, Col.set('#fff')); } }
    for (const [m, n] of [[this.near, a], [this.far, b], [this.rock, r]]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  /** The tree or rock somebody at this place would run into. */
  hit(x, y, z) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = this.cells.get(i + a + ',' + (j + b)); if (!c) continue; for (const o of c.trees) if ((o.x - x) ** 2 + (o.z - z) ** 2 < 0.36 && y < o.y + 7 * o.s) return { ...o, r: 0.6 }; for (const o of c.rocks) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.s * 0.75) ** 2 && y < o.y + o.s * 0.6) return { ...o, r: o.s * 0.75 }; } return null; }
}

// ---------- kickers
export class Kickers {
  constructor(scene, runs) {
    this.cells = new Hash(40); this.all = []; const solid = [];
    const add = (x, z, dx, dz, L, H, W) => { const k = { x, z, dx, dz, L, H, W }; this.all.push(k); this.cells.add(x, z, k); };
    for (const r of runs) { const park = r.name === 'Snow Park', step = park ? 85 : 390; for (let s = park ? 90 : 260; s < r.len - 160; s += step) { const a = along(r, s), side = hash(Math.round(s), r.len) > 0.5 ? 1 : -1, big = park || hash(r.len, Math.round(s)) > 0.6; add(a.x - a.dz * side * 7, a.z + a.dx * side * 7, a.dx, a.dz, big ? 11 : 8, big ? 2.7 : 1.6, big ? 7 : 5); } }
    const mat = weather(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    for (const k of this.all) {
      const nu = 14, nv = 6, pos = [], col = [], idx = [], P = (u, v, h) => { const x = k.x + k.dx * u - k.dz * v, z = k.z + k.dz * u + k.dx * v; pos.push(x, heightAt(x, z) + h, z); };
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = (i / nu) * k.L, v = (j / nv - 0.5) * k.W, e = j === 0 || j === nv; P(u, v, e ? -0.3 : this.rise(k, u) + 0.02); const lip = i >= nu - 1; col.push(...(lip ? [0.06, 0.3, 0.85] : [0.88, 0.93, 1])); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const o = pos.length / 3; for (let j = 0; j <= nv; j++) { const e = j === 0 || j === nv, v = (j / nv - 0.5) * k.W; P(k.L, v, e ? -0.3 : this.rise(k, k.L)); P(k.L + 0.25, v, -0.4); col.push(0.55, 0.66, 0.85, 0.5, 0.6, 0.8); } for (let j = 0; j < nv; j++) idx.push(o + j * 2, o + j * 2 + 2, o + j * 2 + 1, o + j * 2 + 1, o + j * 2 + 2, o + j * 2 + 3);
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); solid.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(solid), mat); m.receiveShadow = m.castShadow = true; scene.add(m);
  }
  rise(k, u) { const t = u / k.L; return k.H * t * t * (1.25 - 0.25 * t); }
  at(x, z) { let h = 0; this.cells.near(x, z, (k) => { const ax = x - k.x, az = z - k.z, u = ax * k.dx + az * k.dz, v = -ax * k.dz + az * k.dx; if (u > 0 && u <= k.L && Math.abs(v) < k.W / 2) h = Math.max(h, this.rise(k, u) * clamp((k.W / 2 - Math.abs(v)) / 0.8, 0, 1)); }); return h; }
}

/** Place and direction `s` metres down a run. */
export function along(r, s) {
  if (!r.sum) { r.sum = [0]; for (let i = 1; i < r.p.length; i++) r.sum.push(r.sum[i - 1] + Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1])); }
  s = clamp(s, 0, r.sum.at(-1)); let a = 0, b = r.sum.length - 1; while (b - a > 1) { const m = (a + b) >> 1; r.sum[m] <= s ? (a = m) : (b = m); }
  const l = r.sum[b] - r.sum[a] || 1, t = (s - r.sum[a]) / l, [ax, az] = r.p[a], [bx, bz] = r.p[b]; return { x: lerp(ax, bx, t), z: lerp(az, bz, t), dx: (bx - ax) / l, dz: (bz - az) / l };
}

// ---------- landmarks and the road
export function landmarks(scene) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d'), P = ['#d8412f', '#f0a92e', '#2f7fb8', '#3a9a77', '#f3e2bd', '#6b3f8f', '#e77a3c', '#1d3f73'];
  for (let y = 0; y < 256; y += 8) for (let x = 0; x < 2048; x += 8) { const a = Math.sin(x / 90 + Math.sin(y / 40) * 2) + Math.cos(y / 28 + x / 210), q = Math.floor((a + 2) * 2 + hash(x, y) * 0.9); g.fillStyle = P[((q % 8) + 8) % 8]; g.fillRect(x, y, 7.4, 7.4); }
  for (let i = 0; i < 12; i++) { const x = 90 + i * 165; g.fillStyle = P[(i * 3) % 8]; g.beginPath(); g.arc(x, 110, 46, 0, 7); g.fill(); g.fillStyle = P[(i * 3 + 4) % 8]; g.beginPath(); g.arc(x, 110, 28, 0, 7); g.fill(); g.fillStyle = '#f3e2bd'; for (let k = 0; k < 8; k++) { g.save(); g.translate(x, 110); g.rotate((k * Math.PI) / 4); g.fillRect(-3, 30, 6, 26); g.restore(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const x = (44.45288 - 44.487) * 111320 * Math.cos((42.491 * Math.PI) / 180), z = -(42.49228 - 42.491) * 111080, R = 17, y = Math.max(...[...Array(24).keys()].map((i) => heightAt(x + Math.sin(i * 0.262) * 19, z + Math.cos(i * 0.262) * 19))) - 4, grp = new THREE.Group(); grp.position.set(x, y - 0.6, z); grp.rotation.y = 0.35;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 5.5, 60, 1, true, 0.2, Math.PI * 1.35).translate(0, 7.8, 0), weather(new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }))); wall.castShadow = true; grp.add(wall);
  const stone = [tint(new THREE.CylinderGeometry(R + 2.6, R + 5, 22, 40).translate(0, -10.1, 0), '#8f867b')], n = 13; for (let i = 0; i <= n; i++) { const a = 0.2 + (Math.PI * 1.35 * i) / n; stone.push(box(1.5, 10.6, 1.9, Math.sin(a) * (R + 0.5), 5.4, Math.cos(a) * (R + 0.5), '#a4988a', a)); } stone.push(tint(new THREE.CylinderGeometry(R + 1.5, R + 1.5, 0.9, 60, 1, true, 0.2, Math.PI * 1.35).translate(0, 10.9, 0), '#b3a798'));
  const sm = new THREE.Mesh(mergeGeometries(stone), weather(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))); sm.castShadow = sm.receiveShadow = true; grp.add(sm); scene.add(grp); return { x, y, z, R };
}
export class Traffic { // the queue of lorries on the Georgian Military Road
  constructor(scene) {
    const parts = land.map.roads.filter((r) => r.k === 'trunk' && !r.tunnel).map((r) => r.p.map((q) => [...q])); let go = true;
    while (go) { go = false; for (let i = 0; i < parts.length && !go; i++) for (let j = 0; j < parts.length && !go; j++) if (i !== j) { const a = parts[i], b = parts[j], e = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1; if (e(a.at(-1), b[0])) { parts[i] = a.concat(b.slice(1)); parts.splice(j, 1); go = true; } else if (e(a.at(-1), b.at(-1))) { parts[i] = a.concat(b.reverse().slice(1)); parts.splice(j, 1); go = true; } } }
    this.roads = parts.map((p) => { const r = { p }; along(r, 0); r.len = r.sum.at(-1); return r; }).filter((r) => r.len > 300); this.cars = []; this.roads.forEach((r, k) => { for (let s = 0, i = 0; s < r.len; i++) { const lorry = hash(i, k + 40) < 0.6; this.cars.push({ r, s, side: i % 2 ? 1 : -1, lorry, v: lorry ? 7 : 12, c: hash(i, k) }); s += 25 + hash(i, k + 9) * 130; } });
    const make = (g, n) => { const m = new THREE.InstancedMesh(g, paint(), n); m.setColorAt(0, Col.set('#fff')); m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; }, wheels = (l) => [-l, l].flatMap((q) => [-1, 1].map((s) => box(0.3, 0.8, 0.8, s, 0.4, q, '#15181c')));
    this.lorry = make(mergeGeometries([box(2.5, 2.8, 9.5, 0, 2.5, -1.6, '#ffffff'), box(2.4, 2.5, 2.2, 0, 1.9, 4.7, '#c9d2dc'), box(2.42, 0.9, 1.2, 0, 2.5, 5.3, '#1c2833'), ...wheels(4)]), 220); this.car = make(mergeGeometries([box(1.8, 0.75, 4.2, 0, 0.8, 0, '#ffffff'), box(1.6, 0.65, 2.2, 0, 1.45, -0.2, '#26323e'), ...wheels(1.3)]), 220);
  }
  update(dt, eye) {
    let a = 0, b = 0; const C = ['#d8412f', '#2f6fb8', '#e8eaed', '#e9a51f', '#39424c', '#3a8a6a'];
    for (const c of this.cars) { c.s += c.v * dt * c.side; if (c.s > c.r.len) c.s = 0; if (c.s < 0) c.s = c.r.len; const p = along(c.r, c.s); if (Math.hypot(p.x - eye.x, p.z - eye.z) > 2600 || Math.max(Math.abs(p.x), Math.abs(p.z)) > 7600) continue; const x = p.x - p.dz * 2.4 * c.side, z = p.z + p.dx * 2.4 * c.side, m = c.lorry ? this.lorry : this.car, i = c.lorry ? a++ : b++; if (i >= 220) continue; const e = 4, dx = p.dx * c.side, dz = p.dz * c.side, y0 = heightAt(x - dx * e, z - dz * e), y1 = heightAt(x + dx * e, z + dz * e); m.setMatrixAt(i, M.compose(V.set(x, (y0 + y1) / 2 + 0.1, z), Qt.setFromEuler(new THREE.Euler(-Math.atan2(y1 - y0, 2 * e), Math.atan2(dx, dz), 0, 'YXZ')), S.set(1, 1, 1))); m.setColorAt(i, Col.set(C[Math.floor(c.c * 6)])); }
    for (const [m, n] of [[this.lorry, a], [this.car, b]]) { m.count = Math.min(220, n); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
