// The first picture: the word Gudauri standing in the sky behind the real ridge, so the peaks cut into it.
import * as THREE from 'three';
import { heightAt } from './land.js';

export class Word {
  constructor(scene) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#e8482c', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -5; scene.add(this.mesh); this.ratio = 0; this.shown = 0; this.draw();
  }
  async draw() {
    const text = 'გუდაური', size = 420, font = `800 ${size}px FiraGO`; try { await document.fonts.load(font, text); } catch { /* the fallback font will do */ }
    const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = font; g.letterSpacing = '-14px'; const m = g.measureText(text), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent, left = m.actualBoundingBoxLeft, w = left + m.actualBoundingBoxRight; c.width = Math.ceil(w + 16); c.height = Math.ceil(up + down + 16);
    g.font = font; g.letterSpacing = '-14px'; g.fillStyle = '#fff'; g.fillText(text, left + 8, up + 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.mesh.material.map = t; this.mesh.material.needsUpdate = true; this.ratio = c.height / c.width; this.key = '';
  }
  /** Sets the word on the skyline as the camera sees it from `eye` looking along `yaw`. */
  place(eye, yaw, cam, pitch) {
    if (!this.ratio) return; const key = `${cam.aspect.toFixed(3)},${cam.fov}`; if (key === this.key) return; this.key = key;
    const half = Math.tan((cam.fov * Math.PI) / 360), R = 42000, tall = cam.aspect < 0.8, wide = Math.min(2 * half * cam.aspect * (tall ? 0.88 : 0.66), (2 * half * 0.36) / this.ratio), fx = -Math.sin(yaw), fz = -Math.cos(yaw), sky = [];
    for (let i = -8; i <= 8; i++) { const s = (i / 16) * wide, dx = fx - fz * s, dz = fz + fx * s; let top = -1; for (let d = 300; d < 26000; d *= 1.035) top = Math.max(top, (heightAt(eye.x + dx * d, eye.z + dz * d) - eye.y) / d); sky.push(top); }
    sky.sort((a, b) => a - b); const room = Math.tan(Math.atan(half) - pitch) - 0.03 * half - sky[8]; let h = Math.min(wide * this.ratio, room / 0.9); const low = sky[8] - h * 0.1; this.mesh.scale.set((h / this.ratio) * R, h * R, 1); this.mesh.position.set(eye.x + fx * R, eye.y + (low + h / 2) * R, eye.z + fz * R); this.mesh.rotation.set(0, yaw, 0);
  }
  update(dt, on) { this.shown += ((on && this.ratio ? 1 : 0) - this.shown) * Math.min(1, dt * (on ? 1.6 : 5)); this.mesh.material.opacity = this.shown; this.mesh.visible = this.shown > 0.01; }
}
