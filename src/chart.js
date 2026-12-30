// The piste map.
import { land, INNER, clamp, smooth } from './land.js';
import { name, lang } from './i18n.js';
export const LEVEL = { novice: '#1f9d55', easy: '#1f6fd6', intermediate: '#dc2f2f', advanced: '#15181f' };
const X0 = -4300, X1 = 3900, Z0 = -7500, Z1 = 4300;
export class Chart {
  /** `ask(x, z)` hears about a tap on the map, in metres. The ground is painted once; pistes, lifts and names are drawn fresh, so names keep their size at any zoom. */
  constructor(canvas, ask) {
    this.c = canvas; this.w = 900; this.h = Math.round((this.w * (Z1 - Z0)) / (X1 - X0)); this.k = this.w / (X1 - X0); this.base = null; this.s = 0; this.me = null; this.pin = null; const P = new Map(); let moved = 0, two = false;
    const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if (P.size === 1) { moved = 0; two = false; } else two = true; });
    canvas.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId); if (!p) return; const n = at(e); if (P.size === 1) { moved += Math.hypot(n.x - p.x, n.y - p.y); if (moved > 7 || two) { this.x -= (n.x - p.x) / this.s; this.z -= (n.y - p.y) / this.s; } }
      else { const o = [...P].find(([id]) => id !== e.pointerId)[1], k = Math.hypot(n.x - o.x, n.y - o.y) / Math.max(20, Math.hypot(p.x - o.x, p.y - o.y)); this.x -= (n.x - p.x) / 2 / this.s; this.z -= (n.y - p.y) / 2 / this.s; this.zoom(k, (n.x + o.x) / 2, (n.y + o.y) / 2); }
      P.set(e.pointerId, n); this.soon();
    });
    canvas.addEventListener('pointerup', (e) => { if (P.delete(e.pointerId) && !P.size && moved <= 7 && !two) { const a = at(e); ask(...this.from(a.x, a.y)); } }); canvas.addEventListener('pointercancel', (e) => P.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const a = at(e); this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0018), a.x, a.y); this.soon(); }, { passive: false });
  }
  xy(x, z) { return [(x - X0) * this.k, (z - Z0) * this.k]; }
  /** Metres to the canvas and back, in CSS pixels. */
  to(x, z) { return [(x - this.x) * this.s + this.W / 2, (z - this.z) * this.s + this.H / 2]; }
  from(px, py) { return [(px - this.W / 2) / this.s + this.x, (py - this.H / 2) / this.s + this.z]; }
  size() { const W = this.c.clientWidth, H = this.c.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (W !== this.W || H !== this.H || d !== this.d) { this.W = W; this.H = H; this.d = d; this.c.width = W * d; this.c.height = H * d; } this.least = Math.min(W / (X1 - X0), H / (Z1 - Z0)); }
  zoom(k, px = this.W / 2, py = this.H / 2) { const [x, z] = this.from(px, py); this.s = clamp(this.s * k, this.least, 0.7); this.x = x - (px - this.W / 2) / this.s; this.z = z - (py - this.H / 2) / this.s; }
  /** Shows `wide` metres round a place, or everything. */
  look(x, z, wide) { this.size(); this.x = x ?? (X0 + X1) / 2; this.z = z ?? (Z0 + Z1) / 2; this.s = wide ? clamp(Math.min(this.W, this.H) / wide, this.least, 0.7) : this.least; }
  fit(p) { const x = p.map((q) => q[0]), z = p.map((q) => q[1]), a = Math.min(...x), b = Math.max(...x), c = Math.min(...z), d = Math.max(...z); this.size(); this.x = (a + b) / 2; this.z = (c + d) / 2; this.s = clamp(Math.min(this.W / (b - a + 500), this.H / (d - c + 500)), this.least, 0.7); }
  soon() { if (!this.wait) this.wait = requestAnimationFrame(() => { this.wait = 0; this.draw(); }); }
  draw(me = this.me, chosen = this.chosen) {
    this.me = me; this.chosen = chosen; this.size(); if (!this.W || !me) return; if (!this.base) this.base = this.ground(); if (!this.s) this.look();
    const hx = this.W / 2 / this.s, hz = this.H / 2 / this.s; this.x = hx * 2 >= X1 - X0 ? (X0 + X1) / 2 : clamp(this.x, X0 + hx, X1 - hx); this.z = hz * 2 >= Z1 - Z0 ? (Z0 + Z1) / 2 : clamp(this.z, Z0 + hz, Z1 - hz);
    const g = this.c.getContext('2d'), m = land.map, big = clamp(this.s / 0.16, 0.75, 1.5), line = (p, c, w) => { g.beginPath(); p.forEach((q, i) => { const [a, b] = this.to(q[0], q[1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.fillStyle = '#dfe7f0'; g.fillRect(0, 0, this.W, this.H); g.imageSmoothingQuality = 'high';
    const [ox, oy] = this.to(X0, Z0); g.drawImage(this.base, ox, oy, (X1 - X0) * this.s, (Z1 - Z0) * this.s); g.lineCap = g.lineJoin = 'round';
    for (const p of m.pistes) if (!p.area) { line(p.p, 'rgba(255,255,255,.9)', 4.5 * big); line(p.p, LEVEL[p.level] || '#15181f', 2.6 * big); }
    if (chosen) { line(chosen.p, '#ffb21a', 10); line(chosen.p, LEVEL[chosen.level], 4.5); }
    const took = [], tag = (t, x, y, col, side = 0, font = '800 14px') => { g.font = `${font} FiraGO, sans-serif`; const w = g.measureText(t).width; for (const s of side ? [side, -side] : [0]) { const a = s > 0 ? x + 9 : s < 0 ? x - 9 - w : x - w / 2, r = [a - 3, y - 10, a + w + 3, y + 9]; if (r[0] < 2 || r[2] > this.W - 2 || r[1] < 2 || r[3] > this.H - 2 || took.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue; took.push(r); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 4.5; g.strokeStyle = 'rgba(255,255,255,.94)'; g.strokeText(t, a, y); g.fillStyle = col; g.fillText(t, a, y); return; } };
    const L = m.lifts.filter((l) => l.kind !== 'magic_carpet'); for (const l of L) { line(l.p, '#12203a', 1.8); for (const q of [l.p[0], l.p.at(-1)]) { const [a, b] = this.to(q[0], q[1]); g.fillStyle = '#fff'; g.strokeStyle = '#12203a'; g.lineWidth = 1.8; g.beginPath(); g.rect(a - 3.5, b - 3.5, 7, 7); g.fill(); g.stroke(); } }
    if (chosen) { const q = chosen.p[chosen.p.length >> 1]; tag(name(chosen.name), ...this.to(q[0], q[1]), LEVEL[chosen.level], 1); }
    for (const l of L) { const q = l.p[0], [a, b] = this.to(q[0], q[1]); tag(name(l.name), a, b, '#12203a', /Shino|Pirveli|Soliko|^Goodaura/.test(l.name) ? -1 : 1); }
    if (this.s > 0.15) for (const r of m.runs) { const q = r.p[r.p.length >> 1]; tag(name(r.name), ...this.to(q[0], q[1]), LEVEL[r.level], 1, '800 13px'); }
    for (const p of m.peaks) { if (!p.n || p.p[0] < X0 || p.p[0] > X1 || p.p[1] < Z0 || p.p[1] > Z1) continue; const [a, b] = this.to(p.p[0], p.p[1]); g.fillStyle = '#5a4636'; g.beginPath(); g.moveTo(a, b - 6); g.lineTo(a + 5, b + 3); g.lineTo(a - 5, b + 3); g.fill(); tag(`${(lang === 'ka' && p.ka) || (lang === 'ru' && p.ru) || p.n} ${p.e ? Math.round(p.e) : ''}`.trim(), a, b + 14, '#5a4636', 0, '500 12px'); }
    const [a, b] = this.to(me.x, me.z); g.save(); g.translate(a, b); g.rotate(-me.yaw); g.fillStyle = '#e8482c'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.stroke(); g.fill(); g.restore();
    if (this.gps) { const [x, y] = this.to(...this.gps); g.beginPath(); g.arc(x, y, 8, 0, 7); g.fillStyle = '#1a73e8'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    if (this.pin) { const [x, y] = this.to(...this.pin); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#ffb21a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#12203a'; g.stroke(); }
  }
  ground() {
    const { w, h } = this, o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d'), im = g.createImageData(w, h), n = INNER.n, a = land.inner;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x / this.k + X0, Z = y / this.k + Z0, i = clamp(Math.round(X / 10 + n / 2), 1, n - 2), j = clamp(Math.round(Z / 10 + n / 2), 1, n - 2), H = a[j * n + i], sx = (a[j * n + i + 1] - a[j * n + i - 1]) / 20, sz = (a[(j + 1) * n + i] - a[(j - 1) * n + i]) / 20, l = Math.hypot(sx, sz, 1), s = clamp((0.62 + (sx * 0.55 + sz * 0.55) * 0.9) / l + 0.2, 0.18, 1), rock = smooth(0.75, 1.1, Math.hypot(sx, sz)), low = smooth(2000, 1450, H), wood = land.mask[(j * n + i) * 4 + 2] / 255, k = (y * w + x) * 4, c = Math.abs(((H % 100) + 100) % 100) < 3.2 * Math.max(0.5, Math.hypot(sx, sz) * 3) ? 0.93 : 1; let r = 246, G = 249, b = 253; r += (178 - r) * low * 0.6; G += (184 - G) * low * 0.6; b += (160 - b) * low * 0.6; r += (120 - r) * rock * 0.6; G += (122 - G) * rock * 0.6; b += (134 - b) * rock * 0.6; r += (88 - r) * wood * 0.6; G += (128 - G) * wood * 0.6; b += (112 - b) * wood * 0.6; im.data[k] = r * (0.42 + 0.58 * s) * c; im.data[k + 1] = G * (0.5 + 0.5 * s) * c; im.data[k + 2] = b * (0.64 + 0.36 * s) * c; im.data[k + 3] = 255; }
    g.putImageData(im, 0, 0); g.lineCap = g.lineJoin = 'round'; const m = land.map, line = (p, c, wd) => { g.beginPath(); p.forEach((q, i) => { const [A, B] = this.xy(q[0], q[1]); i ? g.lineTo(A, B) : g.moveTo(A, B); }); g.strokeStyle = c; g.lineWidth = wd; g.stroke(); };
    for (const r of m.roads) if (/trunk|secondary|residential|service|unclassified/.test(r.k)) line(r.p, r.k === 'trunk' ? '#c98a2b' : 'rgba(120,110,95,.6)', r.k === 'trunk' ? 3.5 : 1.3);
    g.fillStyle = '#4b3a30'; for (const b of m.buildings) { g.beginPath(); b.p.forEach((q, i) => { const [A, B] = this.xy(q[0], q[1]); i ? g.lineTo(A, B) : g.moveTo(A, B); }); g.fill(); }
    return o;
  }
}
