// The rider: a figure posed joint by joint, and the paraglider above.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weather, U } from './shade.js';
import { tint, box, rod } from './objects.js';
import { lerp, clamp } from './land.js';

const UP = new THREE.Vector3(0, 1, 0), v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mat = (c) => weather(new THREE.MeshLambertMaterial({ color: c })), vc = (o = {}) => weather(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }));
const JACKET = '#e8482c', PANTS = '#1d2b45', SKIN = '#d9a27c';
export class Skier {
  constructor(scene) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); scene.add(this.root); this.bones = {};
    const bone = (n, r, l, c) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l - r, 4, 10), mat(c)); m.castShadow = true; m.userData.l = l; this.body.add(m); this.bones[n] = m; };
    for (const s of ['L', 'R']) { bone('thigh' + s, 0.095, 0.45, PANTS); bone('shin' + s, 0.08, 0.46, PANTS); bone('arm' + s, 0.066, 0.31, JACKET); bone('fore' + s, 0.058, 0.3, JACKET); }
    const add = (g) => { const m = new THREE.Mesh(g, vc()); m.castShadow = true; this.body.add(m); return m; };
    this.torso = add(mergeGeometries([tint(new THREE.CapsuleGeometry(0.185, 0.3, 5, 12).scale(1.12, 1, 0.82).translate(0, 0.27, 0), JACKET), tint(new THREE.CapsuleGeometry(0.17, 0.08, 4, 12).scale(1.1, 1, 0.9), PANTS), box(0.3, 0.38, 0.14, 0, 0.32, 0.2, '#f0b429'), box(0.32, 0.06, 0.16, 0, 0.4, 0.2, '#1d2b45')]));
    this.head = add(mergeGeometries([tint(new THREE.SphereGeometry(0.13, 14, 12).translate(0, 0.1, 0), SKIN), tint(new THREE.SphereGeometry(0.158, 16, 12, 0, 7, 0, 1.75).translate(0, 0.13, 0.012), '#f4f6f8'), box(0.25, 0.09, 0.09, 0, 0.115, -0.105, '#141b26'), box(0.21, 0.06, 0.02, 0, 0.117, -0.153, '#ff9a3c'), tint(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 10).translate(0, -0.03, 0), '#f0b429')]));
    const ski = () => { const g = new THREE.BoxGeometry(0.1, 0.025, 1.72, 1, 1, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = clamp((-z - 0.6) / 0.26, 0, 1), b = clamp((z - 0.76) / 0.1, 0, 1); p.setY(i, p.getY(i) + t * t * 0.13 + b * 0.03); p.setX(i, p.getX(i) * (1 + 0.25 * Math.abs(z)) * (1 - 0.35 * t)); } g.computeVertexNormals(); return mergeGeometries([tint(g, '#1fa3c9'), box(0.05, 0.03, 0.9, 0, 0.015, -0.1, '#f4f6f8'), box(0.115, 0.17, 0.3, 0, 0.12, 0, '#20262e'), box(0.1, 0.13, 0.13, 0, 0.25, 0.05, '#20262e')]); };
    this.skiL = add(ski()); this.skiR = add(ski());
    const pole = () => mergeGeometries([rod(0.011, v(0, 0.05, 0), v(0, -1.08, 0), '#cfd6de', 5), tint(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 8).translate(0, -1, 0), '#20262e'), rod(0.022, v(0, 0.07, 0), v(0, -0.08, 0), '#20262e', 6), tint(new THREE.SphereGeometry(0.065, 8, 6), '#20262e')]);
    this.poleL = add(pole()); this.poleR = add(pole());
    const bg = new THREE.BoxGeometry(0.29, 0.03, 1.56, 2, 1, 16), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const z = Math.abs(bp.getZ(i)), t = clamp((z - 0.55) / 0.23, 0, 1); bp.setY(i, bp.getY(i) + t * t * 0.1); bp.setX(i, bp.getX(i) * (0.86 + 0.25 * z) * Math.sqrt(1 - t * t * 0.75)); } bg.computeVertexNormals();
    this.board = add(mergeGeometries([tint(bg, '#7a3ff2'), box(0.3, 0.16, 0.13, 0, 0.1, 0.24, '#20262e'), box(0.3, 0.16, 0.13, 0, 0.1, -0.24, '#20262e'), box(0.1, 0.034, 0.7, 0, 0.002, 0, '#ffd23f')])); this.snowboard = false;
    this.wing = this.makeWing(); this.root.add(this.wing); this.wing.visible = false;
    this.pose = { crouch: 0.3, lean: 0, tuck: 0, air: 0, brake: 0, grab: 0, sit: 0, hang: 0, push: 0, wreck: 0 }; this.t = 0;
  }
  makeWing() { // white with the five red crosses
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fafafa'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#e3132b'; g.fillRect(0, 105, 1024, 46); g.fillRect(488, 0, 48, 256);
    const cross = (x, y) => { g.fillRect(x - 24, y - 7, 48, 14); g.fillRect(x - 7, y - 24, 14, 48); }; for (const x of [250, 774]) for (const y of [52, 204]) cross(x, y); g.strokeStyle = 'rgba(20,30,50,.22)'; g.lineWidth = 2; for (let i = 1; i < 32; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 256); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const grp = new THREE.Group(), n = 32, m = 8, pos = [], uv = [], idx = [];
    const at = (i, j) => { const s = i / n - 0.5, a = s * 1.75, chord = 2.5 * Math.sqrt(1 - (2 * s) ** 2 * 0.72), q = j / m; return v(Math.sin(a) * 5.4, 2 + Math.cos(a) * 4.6 + Math.sin(Math.PI * Math.sqrt(q)) * 0.32 + (i % 2) * 0.05, (q - 0.38) * chord); };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const p = at(i, j); pos.push(p.x, p.y, p.z); uv.push(i / n, 1 - j / m); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals(); const w = new THREE.Mesh(G, weather(new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: 0x332f2f }))); w.castShadow = true; grp.add(w);
    const l = []; for (let i = 0; i <= n; i += 4) for (const j of [1, 5]) { const p = at(i, j); l.push(p.x, p.y, p.z, i < n / 2 ? -0.25 : 0.25, 1.3, 0); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); grp.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x39424c, transparent: true, opacity: 0.6 }))); return grp;
  }
  put(n, a, b) { const m = this.bones[n]; m.position.copy(a).add(b).multiplyScalar(0.5); const d = b.clone().sub(a), l = d.length(); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.scale.set(1, l / m.userData.l, 1); }
  joint(a, b, l1, l2, pole) { const d = b.clone().sub(a), l = clamp(d.length(), 0.05, l1 + l2 - 0.002); d.normalize(); const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, x).addScaledVector(p, h); }
  /** `want` holds the pose aimed at; x is to the right, -z ahead, the origin is the snow between the feet. */
  update(dt, want, speed) {
    this.t += dt; const P = this.pose; for (const k in P) P[k] += ((want[k] || 0) - P[k]) * Math.min(1, dt * (k === 'crouch' ? 14 : 9)); const sb = this.snowboard, sit = P.sit, hang = P.hang, low = clamp(P.crouch + P.tuck * 0.55 + P.air * 0.25 + P.grab * 0.35, 0, 1.15), shake = Math.min(1, speed / 25) * 0.012 * Math.sin(this.t * 47) * (1 - P.air) * (1 - sit);
    this.skiL.visible = this.skiR.visible = this.poleL.visible = this.poleR.visible = !sb; this.board.visible = sb;
    const lean = P.lean, wide = sb ? 0 : lerp(0.15, 0.24, P.brake), hip = v(-lean * 0.34, lerp(lerp(0.98, 0.56, low), 0.52, sit), lerp(0.05 + low * 0.2, 0.42, sit)); hip.y += shake; if (hang) hip.lerp(v(0, 0.62, 0.35), hang);
    const legs = [['L', -1], ['R', 1]], foot = {}, fwd = v(0, 0, -1);
    for (const [s, k] of legs) { const ski = this['ski' + s], f = sb ? v(0, 0.1, k * 0.24) : v(k * wide, 0.12, -lean * k * 0.13); if (hang) f.lerp(v(k * 0.14, 0.32, -0.28), hang); if (P.grab && !sb) f.y += P.grab * 0.06 * (k + 1); foot[s] = f; ski.position.set(f.x, f.y - 0.12, f.z); ski.rotation.set(P.air * 0.12 * (1 - hang), P.brake * -k * 0.42 + P.grab * k * 0.32, -lean * 0.75, 'YXZ'); }
    this.board.rotation.set(0, 0, -lean * 0.75); this.board.position.set(0, hang * 0.2, 0);
    const side = sb ? 1 : 0, right = sb ? v(0, 0, -1) : v(1, 0, 0), front = sb ? v(1, 0, 0) : fwd; if (sb) hip.set(-lean * 0.38 - 0.1 * low, hip.y, 0);
    const bend = lerp(lerp(0.3 + low * 0.55 + P.tuck * 0.55, 0.12, sit), 0.05, hang), up = v(-lean * 0.12, Math.cos(bend), 0).addScaledVector(front, Math.sin(bend)).normalize(), neck = hip.clone().addScaledVector(up, 0.56);
    const basis = new THREE.Matrix4(), X = right.clone().addScaledVector(up, -right.dot(up)).normalize(), Z = new THREE.Vector3().crossVectors(X, up); basis.makeBasis(X, up, Z); this.torso.position.copy(hip); this.torso.quaternion.setFromRotationMatrix(basis);
    this.head.position.copy(neck).addScaledVector(up, 0.03); this.head.rotation.set(sb ? 0 : -bend * 0.12, sb ? 0 : lean * -0.25, -lean * 0.2, 'YXZ');
    const pump = Math.sin(this.t * 7) * P.push, wob = Math.sin(this.t * 13) * P.wreck;
    for (const [s, k] of legs) {
      const h = hip.clone().addScaledVector(right, sb ? k * 0.1 * -1 : k * 0.1), kd = sb ? front.clone().addScaledVector(v(0, 0, k), 0.35) : v(k * 0.12, 0.1, -1), ft = foot[s].clone(); const knee = this.joint(h, ft, 0.45, 0.46, kd); this.put('thigh' + s, h, knee); this.put('shin' + s, knee, ft);
      const sh = hip.clone().addScaledVector(up, 0.48).addScaledVector(X, k * 0.21); let hand = hip.clone().addScaledVector(right, k * lerp(0.36, 0.13, P.tuck)).addScaledVector(front, lerp(0.42, 0.5, P.tuck) + pump * 0.3).add(v(0, lerp(0.24, 0.3, P.tuck) + lean * k * 0.1 + pump * 0.12, 0));
      if (sb) hand.addScaledVector(right, k * 0.2).y += 0.1; if (P.air > 0.01) hand.lerp(hip.clone().addScaledVector(right, k * 0.62).add(v(0, 0.5 + 0.08 * Math.sin(this.t * 9 + k), -0.1)), P.air * 0.75 * (1 - P.grab)); if (P.grab > 0.01 && k > 0) hand.lerp(foot.R.clone().add(v(0.07, 0.03, sb ? -0.2 : 0.2)), P.grab);
      if (sit > 0.01) hand.lerp(hip.clone().add(v(k * 0.17, 0.2, -0.35)), sit); if (hang > 0.01) hand.lerp(hip.clone().add(v(k * 0.24, 0.98 - lean * k * 0.25, -0.06)), hang); if (P.wreck > 0.01) hand.lerp(hip.clone().add(v(k * 0.6, 0.6 + wob * k * 0.4, wob * 0.4)), P.wreck);
      const d = hand.clone().sub(sh); if (d.length() > 0.6) hand = sh.clone().addScaledVector(d.normalize(), 0.6); const el = this.joint(sh, hand, 0.31, 0.3, v(k * 0.6, -0.6, 0.5)); this.put('arm' + s, sh, el); this.put('fore' + s, el, hand);
      const po = this['pole' + s]; po.position.copy(hand); po.rotation.set(lerp(0.55, 1.35, Math.max(P.tuck, sit)) + P.air * 0.35 - pump * 0.5, 0, k * 0.12); po.visible = !sb && hang < 0.5;
    }
  }
}
/** A simple skier in one piece for the crowd and the ghost. */
export function smallSkier() { return mergeGeometries([box(0.09, 0.03, 1.65, -0.13, 0.02, 0, '#c8d0d8'), box(0.09, 0.03, 1.65, 0.13, 0.02, 0, '#c8d0d8'), rod(0.085, v(-0.13, 0.08, 0), v(-0.11, 0.5, -0.17), '#2a3342', 5), rod(0.085, v(0.13, 0.08, 0), v(0.11, 0.5, -0.17), '#2a3342', 5), rod(0.1, v(-0.11, 0.5, -0.17), v(-0.08, 0.78, 0.13), '#2a3342', 5), rod(0.1, v(0.11, 0.5, -0.17), v(0.08, 0.78, 0.13), '#2a3342', 5), tint(new THREE.CapsuleGeometry(0.19, 0.32, 3, 8).rotateX(-0.5).translate(0, 1.05, -0.02), '#ffffff'), rod(0.06, v(-0.2, 1.22, -0.12), v(-0.36, 0.95, -0.42), '#ffffff', 5), rod(0.06, v(0.2, 1.22, -0.12), v(0.36, 0.95, -0.42), '#ffffff', 5), rod(0.012, v(-0.36, 0.98, -0.42), v(-0.46, 0.1, 0.2), '#20262e', 4), rod(0.012, v(0.36, 0.98, -0.42), v(0.46, 0.1, 0.2), '#20262e', 4), tint(new THREE.SphereGeometry(0.15, 8, 7).translate(0, 1.52, -0.2), '#28303c')]); }
