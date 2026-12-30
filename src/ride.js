// How it moves: skiing, flying through the air, falling, gliding.
import * as THREE from 'three';
import { heightAt, maskAt, snowAt, clamp, lerp, smooth } from './land.js';

const G = 11.8, V = () => new THREE.Vector3(), n = V(), f = V(), r = V(), t = V();
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Ride {
  constructor(world) { Object.assign(this, { world, pos: V(), vel: V(), yaw: 0, mode: 'ski', n: new THREE.Vector3(0, 1, 0), steer: 0, slip: 0, charge: 0, spin: 0, flip: 0, spinV: 0, flipV: 0, airT: 0, grabT: 0, bank: 0, wreckT: 0, switch: 0, powder: 0, ice: 0, on: () => {}, fresh: {}, load: 1, airBase: 0 }); }
  ground(x, z, y = 1e9) { let h = heightAt(x, z) + this.world.kickers.at(x, z); const b = this.world.village.hit(x, z); if (b && y > b.top - 1.2) h = Math.max(h, b.top); const m = this.world.monument, d = Math.hypot(x - m.x, z - m.z); if (d < m.R + 2.6 && y > m.y - 2) h = Math.max(h, m.y + 0.3); return h; }
  normal(x, z, y, out) { const e = 0.45; return out.set(this.ground(x - e, z, y) - this.ground(x + e, z, y), 2 * e, this.ground(x, z - e, y) - this.ground(x, z + e, y)).normalize(); }
  place(x, z, yaw, speed = 0) { this.pos.set(x, this.ground(x, z), z); this.yaw = yaw; this.vel.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed); this.mode = 'ski'; this.spin = this.flip = this.spinV = this.flipV = this.airT = this.bank = this.switch = this.charge = 0; this.normal(x, z, this.pos.y, this.n); const S = snowAt(x, z); this.powder = S.powder; this.ice = S.ice; }
  takeoff(jump = 0) { this.mode = 'air'; this.airT = 0; this.grabT = 0; this.spin = this.flip = 0; this.spinV = this.flipV = 0; this.fresh = {}; this.jumped = jump > 0; this.top = this.pos.y; this.airBase = this.pos.y; this.on('takeoff', jump); }
  crash(why) { if (this.mode === 'crash') return; this.mode = 'crash'; this.wreckT = 0; this.tumble = 6 + this.vel.length() * 0.25; this.vel.multiplyScalar(0.62); this.vel.y += 2.5; this.on('crash', why); }
  step(dt, I) {
    const s = I.steer; this.steer += (s - this.steer) * Math.min(1, dt * 9); if (this.mode === 'ski') this.ski(dt, I); else if (this.mode === 'air') this.air(dt, I); else if (this.mode === 'glide') this.glide(dt, I); else if (this.mode === 'crash') this.wreck(dt);
    const lim = 7560; if (Math.abs(this.pos.x) > lim || Math.abs(this.pos.z) > lim) { this.pos.x = clamp(this.pos.x, -lim, lim); this.pos.z = clamp(this.pos.z, -lim, lim); this.on('edge'); }
  }
  ski(dt, I) {
    const p = this.pos, v = this.vel; this.normal(p.x, p.z, p.y, n); this.n.lerp(n, Math.min(1, dt * 16)).normalize(); f.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); f.addScaledVector(n, -f.dot(n)).normalize(); r.crossVectors(f, n).normalize();
    const speed = v.length(), S = snowAt(p.x, p.z), piste = Math.max(maskAt(p.x, p.z, 0), S.groomed), road = maskAt(p.x, p.z, 1), ease = Math.min(1, dt * 7); this.powder += (S.powder - this.powder) * ease; this.ice += (S.ice - this.ice) * ease; const { powder, ice } = this; let vf = v.dot(f), vs = v.dot(r);
    this.yaw -= this.steer * lerp(2.5, 1.15, clamp(speed / 32, 0, 1)) * (I.brake ? 1.35 : 1) * (I.tuck ? 0.72 : 1) * dt;
    v.y -= G * dt; v.addScaledVector(n, -v.dot(n)); vf = v.dot(f); vs = v.dot(r);
    const grip = Math.min(1, dt * lerp(piste > 0.3 ? 4.6 : 3.6 - 1.1 * powder, 1.15, ice) * (I.brake ? 0.55 : 1)), hold = lerp(24, 8.5, ice) * dt, lost = clamp(vs * grip, -hold, hold); // edges carve a groomed piste, float in powder and skid on ice
     v.addScaledVector(r, -lost).addScaledVector(f, Math.abs(lost) * 0.42 * Math.sign(vf || 1)); this.slip = vs; this.load = 1 + (Math.abs(lost) / dt) * 0.04;
    const mu = lerp(piste > 0.3 ? 0.028 : 0.042 + 0.045 * powder, 0.014, ice) + (road > 0.5 ? 0.12 : 0) + (I.brake ? lerp(0.62, 0.4, ice) : 0), drag = (I.tuck ? 0.0017 : 0.0042) + powder * 0.003 + Math.min(0.012, Math.abs(vs) * 0.0008), sp = v.length(); if (sp > 1e-3) v.multiplyScalar(Math.max(0, 1 - ((mu * G + drag * sp * sp) * dt) / sp));
    this.push = I.tuck && sp < 9 && !I.brake ? 1 : 0; if (this.push) v.addScaledVector(f, (6.5 + (sp < 6 ? Math.max(0, f.y) * G : 0)) * dt); if (vf < -0.6 && !I.brake) this.yaw += Math.sign(vs || 1) * dt * 1.6;
    if (I.jump) this.charge = Math.min(1, this.charge + dt * 1.9); else if (this.charge > 0) { v.addScaledVector(n, 3.6 + this.charge * 3.6); this.charge = 0; p.addScaledVector(v, dt); p.y += 0.03; return this.takeoff(1); }
    const ox = p.x, oz = p.z; p.addScaledVector(v, dt); const g = this.ground(p.x, p.z, p.y);
    if (g > p.y + 1.1) { p.x = ox; p.z = oz; if (sp > 9) return this.crash('wall'); v.multiplyScalar(-0.3); return; }
    const T = 0.14, ahead = this.ground(p.x + v.x * T, p.z + v.z * T, p.y), fall = p.y + v.y * T - 0.5 * G * T * T; if (sp > 5 && (fall > ahead + 0.13 || p.y > g + 0.5)) { if (p.y < g) p.y = g + 0.01; return this.takeoff(0); } p.y = g; this.hits(sp);
  }
  hits(sp) {
    const p = this.pos, b = this.world.village.hit(p.x, p.z); if (b && p.y < b.top - 1.2) { const x = p.x - b.x, z = p.z - b.z, l = Math.hypot(x, z) || 1; for (let i = 0; i < 40 && this.world.village.hit(p.x, p.z) === b; i++) { p.x -= this.vel.x * 0.02 - (x / l) * 0.12; p.z -= this.vel.z * 0.02 - (z / l) * 0.12; } p.y = Math.max(p.y, this.ground(p.x, p.z, p.y)); if (sp > 9) this.crash('house'); else this.vel.multiplyScalar(-0.2); return; }
    let o = this.world.wild.hit(p.x, p.y, p.z); if (!o) this.world.lifts.posts.near(p.x, p.z, (q) => { if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < q.r * q.r && p.y < heightAt(q.x, q.z) + 9) o = q; });
    if (o) { const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1; p.x = o.x + (dx / l) * (o.r + 0.15); p.z = o.z + (dz / l) * (o.r + 0.15); if (sp > 7) this.crash(o.t !== undefined ? 'tree' : 'rock'); else this.vel.multiplyScalar(0.2); }
  }
  air(dt, I) {
    const p = this.pos, v = this.vel; this.airT += dt; v.y -= G * dt; v.multiplyScalar(1 - 0.0011 * v.length() * dt); p.addScaledVector(v, dt); this.top = Math.max(this.top, p.y); if (I.jump && this.airT > 0.05) this.charge = 0;
    // only keys pressed after leaving the ground turn into tricks, so nobody flips by holding the tuck
    const F = this.fresh; if (Math.abs(I.steer) < 0.2) F.s = 1; if (!I.tuck) F.u = 1; if (!I.brake) F.d = 1; if (this.airT > 0.45) F.s = 1;
    const ws = F.s ? -I.steer * 6.6 : 0, wf = (I.tuck && F.u ? -6 : 0) + (I.brake && F.d ? 6 : 0); this.spinV += (ws - this.spinV) * Math.min(1, dt * 7); this.flipV += (wf - this.flipV) * Math.min(1, dt * 7);
    if (!ws) this.spin += (Math.round(this.spin / Math.PI) * Math.PI - this.spin) * Math.min(1, dt * 5); if (!wf) this.flip += (Math.round(this.flip / 6.2832) * 6.2832 - this.flip) * Math.min(1, dt * 4.5); this.spin += this.spinV * dt; this.flip += this.flipV * dt; if (I.grab) this.grabT += dt;
    this.n.lerp(t.set(0, 1, 0), dt * 1.6).normalize(); const g = this.ground(p.x, p.z, p.y); if (p.y > g) { if (this.airT > 0.12) this.hits(v.length()); return; }
    p.y = g; this.normal(p.x, p.z, p.y, n); const soft = snowAt(p.x, p.z), hit = -v.dot(n) * (1 - 0.3 * soft.powder), wrong = Math.abs(wrap(this.flip)); if ((wrong > 1.15 && this.airT > 0.3) || hit > 19) return this.crash(wrong > 1.15 ? 'flip' : 'hard');
    v.addScaledVector(n, Math.max(0, -v.dot(n))); this.n.copy(n); const turns = this.spin / Math.PI, off = Math.abs(wrap(this.spin * 2)) / Math.PI, sloppy = off > 0.55; if (sloppy) v.multiplyScalar(0.72); const travel = Math.atan2(-v.x, -v.z); if (Math.hypot(v.x, v.z) > 3) this.yaw += clamp(wrap(travel - this.yaw), -0.5, 0.5);
    this.switch = Math.abs(Math.round(turns)) % 2 ? 1 - this.switch : this.switch; this.mode = 'ski'; const T = { time: this.airT, spins: Math.abs(Math.round(turns)), flips: Math.round(this.flip / 6.2832), grab: this.grabT, hit, sloppy, drop: this.top - p.y }; this.spin = this.flip = 0; this.on('land', T);
  }
  open() { if (this.mode === 'ski' ? this.vel.length() < 5 : this.mode !== 'air') return false; this.mode = 'glide'; this.spin = this.flip = 0; this.sink = this.vel.y; this.air_ = Math.hypot(this.vel.x, this.vel.z); this.bank = 0; this.pos.y += 0.6; this.kick = 2.2; this.on('glide'); return true; }
  /** Lift: the west wind climbs the slopes, and the sun lets warm air rise here and there. */
  updraft(x, z, above) { const e = 60, sx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), sz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), ridge = clamp(sx * 6.5 + sz * -3.2, -1.2, 5.5), warm = Math.max(0, Math.sin(x / 310) * Math.sin(z / 270 + 1.3) - 0.35) * 5.5; return ridge * Math.exp(-above / 170) + warm * smooth(0, 60, above) * smooth(900, 400, above); }
  glide(dt, I) {
    const p = this.pos; this.kick = Math.max(0, this.kick - dt); this.bank += (I.steer * 0.85 - this.bank) * Math.min(1, dt * 2.6); this.yaw -= this.bank * 1.05 * dt; const g = this.ground(p.x, p.z, p.y), above = p.y - g, want = I.tuck ? 21 : I.brake ? 9 : 14; this.air_ += (want - this.air_) * dt * 0.9; const up = this.updraft(p.x, p.z, above); this.lift = up;
    const sink = -(I.tuck ? 3 : I.brake ? 0.95 : 1.35) - Math.abs(this.bank) * 1.3 + up + this.kick * 3.4; this.sink += (sink - this.sink) * Math.min(1, dt * 1.7); this.vel.set(-Math.sin(this.yaw) * this.air_, this.sink, -Math.cos(this.yaw) * this.air_); p.addScaledVector(this.vel, dt); this.n.lerp(t.set(0, 1, 0), dt * 3).normalize();
    const h = this.ground(p.x, p.z, p.y); if (p.y < h) { p.y = h; this.normal(p.x, p.z, p.y, n); const hit = -this.vel.dot(n); if (hit > 13) return this.crash('hard'); this.vel.addScaledVector(n, hit); this.mode = 'ski'; this.on('touch'); } else this.hits(this.vel.length());
  }
  close() { this.takeoff(0); }
  wreck(dt) {
    const p = this.pos, v = this.vel; this.wreckT += dt; v.y -= G * dt; p.addScaledVector(v, dt); const g = this.ground(p.x, p.z, p.y); this.normal(p.x, p.z, p.y, n);
    if (g > p.y + 1.6) { p.x -= v.x * dt; p.z -= v.z * dt; v.x *= -0.3; v.z *= -0.3; } else if (p.y <= g) { p.y = g; const h = v.dot(n); if (h < 0) v.addScaledVector(n, -h * 1.32); const s = v.length(); v.multiplyScalar(Math.max(0, 1 - (6.5 * dt) / Math.max(s, 0.1) - 0.5 * dt)); }
    this.flip -= this.tumble * dt; this.spin += this.tumble * 0.45 * dt; this.tumble *= 1 - dt * 0.9; if (this.wreckT > 1.1 && (v.length() < 2 || this.wreckT > 3.2)) { this.mode = 'ski'; this.spin = this.flip = 0; p.y = this.ground(p.x, p.z, p.y); this.normal(p.x, p.z, p.y, n); if (Math.hypot(n.x, n.z) > 0.05) this.yaw = Math.atan2(-n.x, -n.z); v.multiplyScalar(0.4); this.on('up'); }
  }
}
