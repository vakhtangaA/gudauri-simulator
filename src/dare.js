// A whole race in a link: one point a second, each written as the change of speed since the last one, two letters a second.
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', UNIT = 0.5, FAR = 8000, fit = (v) => Math.max(-32, Math.min(31, v));
/** `rec` is the ghost of a race: [x, y, z, yaw] five times a second. */
export function pack(rec) {
  const n = Math.max(2, Math.ceil((rec.length - 1) / 5) + 1), at = (k) => rec[Math.min(rec.length - 1, k * 5)], u = (v) => Math.round((v + FAR) / UNIT), three = (v) => AB[(v >> 12) & 63] + AB[(v >> 6) & 63] + AB[v & 63]; let p = [u(at(0)[0]), u(at(0)[2])], v = [0, 0], s = three(p[0]) + three(p[1]);
  for (let k = 1; k < n; k++) for (const i of [0, 1]) { const d = fit(u(at(k)[i * 2]) - p[i] - v[i]); v[i] += d; p[i] += v[i]; s += AB[d + 32]; } return s;
}
/** Back to five points a second; `ground(x, z)` gives the height. Null if the text is not a race. */
export function unpack(s, ground) {
  if (!/^[\w-]{10,4000}$/.test(s) || s.length % 2) return null; const c = [...s].map((q) => AB.indexOf(q)), num = (i) => (c[i] << 12) | (c[i + 1] << 6) | c[i + 2], p = [num(0), num(3)], v = [0, 0], pts = [[...p]]; for (let i = 6; i < c.length; i += 2) { for (const k of [0, 1]) { v[k] += c[i + k] - 32; p[k] += v[k]; } pts.push([...p]); }
  const m = pts.map((q) => q.map((w) => w * UNIT - FAR)), rec = []; if (m.some((q) => Math.abs(q[0]) > 7600 || Math.abs(q[1]) > 7600)) return null;
  const g = (i) => m[Math.max(0, Math.min(m.length - 1, i))], curve = (i, t, k) => { const [a, b, d, e] = [g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k]]; return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }; let yaw = 0;
  for (let j = 0; j <= (m.length - 1) * 5; j++) { const i = Math.floor(j / 5), t = j / 5 - i, x = curve(i, t, 0), z = curve(i, t, 1), dx = curve(i, t + 0.1, 0) - x, dz = curve(i, t + 0.1, 1) - z; if (Math.hypot(dx, dz) > 0.05) yaw = Math.atan2(-dx, -dz); rec.push([x, ground(x, z), z, yaw]); } return rec;
}
