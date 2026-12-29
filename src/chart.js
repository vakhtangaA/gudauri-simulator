// The piste map.
import { land, INNER, clamp, smooth } from './land.js';
import { U } from './shade.js';
export const LEVEL = { novice: '#1f9d55', easy: '#1f6fd6', intermediate: '#dc2f2f', advanced: '#15181f' };
const X0 = -4300, X1 = 3900, Z0 = -7500, Z1 = 4300;
export class Chart {
  constructor(canvas) { this.c = canvas; const w = 900, h = Math.round((w * (Z1 - Z0)) / (X1 - X0)); canvas.width = w; canvas.height = h; this.k = w / (X1 - X0); this.base = null; }
  xy(x, z) { return [(x - X0) * this.k, (z - Z0) * this.k]; }
  from(px, py) { return [px / this.k + X0, py / this.k + Z0]; }
  draw(me, prize, chosen) {
    const { c } = this, g = c.getContext('2d'); if (!this.base) this.base = this.ground(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.base, 0, 0); const line = (p) => { g.beginPath(); p.forEach((q, i) => { const [a, b] = this.xy(q[0], q[1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }); }; g.lineCap = g.lineJoin = 'round';
    if (chosen) { line(chosen.p); g.strokeStyle = '#ffb21a'; g.lineWidth = 15; g.stroke(); line(chosen.p); g.strokeStyle = LEVEL[chosen.level]; g.lineWidth = 6; g.stroke(); }
    for (const p of prize) { const [a, b] = this.xy(p.x, p.z); g.fillStyle = p.got ? '#8d99a8' : '#ffb21a'; g.strokeStyle = '#12203a'; g.lineWidth = 2; g.beginPath(); g.ellipse(a, b, 8, 5.5, -0.5, 0, 7); g.fill(); g.stroke(); }
    const [a, b] = this.xy(me.x, me.z); g.save(); g.translate(a, b); g.rotate(-me.yaw); g.fillStyle = '#e8482c'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  ground() {
    const { width: w, height: h } = this.c, o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d'), im = g.createImageData(w, h), n = INNER.n, a = land.inner;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [X, Z] = this.from(x, y), i = clamp(Math.round(X / 10 + n / 2), 1, n - 2), j = clamp(Math.round(Z / 10 + n / 2), 1, n - 2), H = a[j * n + i], sx = (a[j * n + i + 1] - a[j * n + i - 1]) / 20, sz = (a[(j + 1) * n + i] - a[(j - 1) * n + i]) / 20, l = Math.hypot(sx, sz, 1), s = clamp((0.62 + (sx * 0.55 + sz * 0.55) * 0.9) / l + 0.2, 0.18, 1), rock = smooth(0.75, 1.1, Math.hypot(sx, sz)), low = smooth(2000, 1450, H), wood = land.mask[(j * n + i) * 4 + 2] / 255, k = (y * w + x) * 4, c = Math.abs(((H % 100) + 100) % 100) < 3.2 * Math.max(0.5, Math.hypot(sx, sz) * 3) ? 0.93 : 1; let r = 246, G = 249, b = 253; r += (178 - r) * low * 0.6; G += (184 - G) * low * 0.6; b += (160 - b) * low * 0.6; r += (120 - r) * rock * 0.6; G += (122 - G) * rock * 0.6; b += (134 - b) * rock * 0.6; r += (88 - r) * wood * 0.6; G += (128 - G) * wood * 0.6; b += (112 - b) * wood * 0.6; im.data[k] = r * (0.42 + 0.58 * s) * c; im.data[k + 1] = G * (0.5 + 0.5 * s) * c; im.data[k + 2] = b * (0.64 + 0.36 * s) * c; im.data[k + 3] = 255; }
    g.putImageData(im, 0, 0); g.lineCap = g.lineJoin = 'round'; const m = land.map, line = (p, c, wd) => { g.beginPath(); p.forEach((q, i) => { const [A, B] = this.xy(q[0], q[1]); i ? g.lineTo(A, B) : g.moveTo(A, B); }); g.strokeStyle = c; g.lineWidth = wd; g.stroke(); };
    for (const r of m.roads) if (/trunk|secondary|residential|service|unclassified/.test(r.k)) line(r.p, r.k === 'trunk' ? '#c98a2b' : 'rgba(120,110,95,.6)', r.k === 'trunk' ? 3.5 : 1.3);
    g.fillStyle = '#4b3a30'; for (const b of m.buildings) { g.beginPath(); b.p.forEach((q, i) => { const [A, B] = this.xy(q[0], q[1]); i ? g.lineTo(A, B) : g.moveTo(A, B); }); g.fill(); }
    for (const p of m.pistes) if (!p.area) { line(p.p, 'rgba(255,255,255,.9)', 7); line(p.p, LEVEL[p.level] || '#15181f', 4); }
    g.font = '800 17px FiraGO, sans-serif'; g.textAlign = 'left'; const tag = (t, x, y, col) => { g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.92)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
    for (const l of m.lifts) { if (l.kind === 'magic_carpet') continue; line(l.p, '#12203a', 2.2); for (const q of [l.p[0], l.p.at(-1)]) { const [A, B] = this.xy(q[0], q[1]); g.fillStyle = '#fff'; g.strokeStyle = '#12203a'; g.lineWidth = 2.5; g.beginPath(); g.rect(A - 4.5, B - 4.5, 9, 9); g.fill(); g.stroke(); } }
    for (const l of m.lifts) if (!/carpet|platter/.test(l.kind)) { const [A, B] = this.xy(l.p[0][0], l.p[0][1]), left = /Shino|Pirveli|Soliko|Goodaura$/.test(l.name) && l.name !== 'New Goodaura'; g.textAlign = left ? 'right' : 'left'; tag(l.name, A + (left ? -11 : 11), B + (l.name === 'Goodaura' ? 24 : l.name === 'Soliko' ? 6 : 6), '#12203a'); }
    g.textAlign = 'center'; g.font = '500 15px FiraGO, sans-serif'; for (const p of m.peaks) { const [A, B] = this.xy(p.p[0], p.p[1]); if (!p.n || A < 40 || B < 20 || A > w - 40 || B > h - 10) continue; g.fillStyle = '#5a4636'; g.beginPath(); g.moveTo(A, B - 7); g.lineTo(A + 6, B + 4); g.lineTo(A - 6, B + 4); g.fill(); tag(`${p.n} ${p.e ? Math.round(p.e) : ''}`, A, B + 20, '#5a4636'); } return o;
  }
}
