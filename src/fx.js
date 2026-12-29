// Powder, falling snow, tracks.
import * as THREE from 'three';
import { U } from './shade.js';
export const glow = { value: new THREE.Color(1, 1, 1) };
export class Puffs {
  constructor(scene, n, soft = 0.55) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.a = new Float32Array(n * 3); // a: life left 0..1, size, fade speed
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage)); this.g = g; this.live = 0; this.h = { value: 800 };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uLight: glow, uH: this.h, uSoft: { value: soft } }, vertexShader: 'attribute vec3 a; varying float k; varying float t; uniform float uH; void main(){ k=a.x; t=fract(a.y*7.31); vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=a.x<=0.?0.:min(900.,a.y*(1.7-a.x)*uH/max(.4,-q.z)); if(a.x<=0.) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: 'varying float k; varying float t; uniform vec3 uLight; uniform float uSoft; void main(){ vec2 q=gl_PointCoord-.5; float d=1.-smoothstep(.12,.5,length(q)); gl_FragColor=vec4(uLight*mix(vec3(1.06),vec3(.5,.6,.76),smoothstep(.2,.9,gl_PointCoord.y+.25*q.x)*uSoft)*mix(1.,.62+.45*t,uSoft),d*(uSoft>.7?.62:uSoft)*min(1.,k*1.6));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.m.frustumCulled = false; this.m.renderOrder = 5; scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, size, life) { const i = this.i++ % this.n, o = i * 3; this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; this.v[o] = vx; this.v[o + 1] = vy; this.v[o + 2] = vz; this.a[o] = 1; this.a[o + 1] = size; this.a[o + 2] = 1 / life; this.live = Math.max(this.live, life); }
  update(dt, height) { this.h.value = height; this.live -= dt; this.m.visible = this.live > 0; if (!this.m.visible) return; const { p, v, a } = this, d = 1 - 1.7 * dt; for (let o = 0; o < p.length; o += 3) { if (a[o] <= 0) continue; a[o] -= a[o + 2] * dt; v[o] *= d; v[o + 1] = v[o + 1] * d - 3.2 * dt; v[o + 2] *= d; p[o] += v[o] * dt; p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt; } this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true; }
}
export class Snowfall {
  constructor(scene, n) { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.u = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uA: { value: 0 }, uLight: glow, uH: { value: 800 } }; this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'uniform float uT,uH; uniform vec3 uC; varying float f; void main(){ vec3 s=vec3(46.,34.,46.); vec3 p=position*s+vec3(uT*3.+sin(uT+position.y*40.)*.6,-uT*3.4*(.7+position.x*.6),uT*1.2); p=mod(p-uC,s)-s*.5+uC; vec4 q=modelViewMatrix*vec4(p,1.); f=smoothstep(23.,14.,length(p-uC))*smoothstep(.4,2.,-q.z); gl_Position=projectionMatrix*q; gl_PointSize=clamp(.045*uH/max(.5,-q.z),1.,16.); }', fragmentShader: 'varying float f; uniform float uA; uniform vec3 uLight; void main(){ float d=1.-smoothstep(.15,.5,length(gl_PointCoord-.5)); gl_FragColor=vec4(uLight*1.1,d*f*uA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m); }
  update(dt, cam, a, h) { this.m.visible = a > 0.02; this.u.uT.value += dt; this.u.uC.value.copy(cam); this.u.uA.value = a; this.u.uH.value = h; }
}
/** Two grooves pressed into the snow: the wall that faces the sun is bright, the other one lies in blue shade. They stay for the last two kilometres. */
export class Tracks {
  constructor(scene, n = 3600) {
    this.n = n; this.i = 0; this.last = null; this.p = new Float32Array(n * 2 * 12); this.s = new Float32Array(n * 2 * 12); const idx = []; for (let k = 0; k < n * 2; k++) { const o = k * 4; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('side', new THREE.BufferAttribute(this.s, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx); this.g = g;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uSun: U.uSun, uLight: glow },
      vertexShader: 'attribute vec3 side; varying vec3 s; varying float d; void main(){ s=side; vec4 q=modelViewMatrix*vec4(position,1.); d=-q.z; gl_Position=projectionMatrix*q; }',
      fragmentShader: `varying vec3 s; varying float d; uniform vec3 uSun, uLight; void main(){ float u=s.x, wall=smoothstep(.15,.75,abs(u))*(1.-smoothstep(.8,1.,abs(u))), lit=-sign(u)*dot(normalize(s.yz+1e-5),uSun.xz)*1.4, rim=smoothstep(.72,.86,abs(u))*(1.-smoothstep(.9,1.,abs(u)));
        float shade=(.34*(1.-smoothstep(.7,.95,abs(u)))+wall*clamp(-lit,0.,1.)*.6), deep=min(1.4,length(s.yz)), light=max(wall*clamp(lit,0.,1.)*.5,rim*.35), a=max(shade,light)*(1.-smoothstep(120.,900.,d)*.6)*deep; gl_FragColor=vec4(mix(uLight*vec3(.3,.42,.62),uLight*1.1,light/(light+shade+1e-3)),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 2; scene.add(this.m);
  }
  update(on, x, z, yaw, wide, single, ground, y, deep = 1) {
    if (!on) { this.last = null; return; } if (this.last && Math.hypot(x - this.last.x, z - this.last.z) < 0.55) return;
    const c = Math.cos(yaw), s = -Math.sin(yaw), C = c * deep, D = s * deep, make = (k) => [-1, 1].map((e) => { const a = (single ? 0 : k * 0.15) + e * wide * 1.25, X = x + c * a, Z = z + s * a; return [X, ground(X, Z, y) + 0.025, Z]; }), now = { x, z, c: C, s: D, a: make(-1), b: make(1) }; if (!this.last) { this.last = now; return; } const L = this.last;
    for (const q of ['a', 'b']) { const o = (this.i++ % (this.n * 2)) * 12; this.p.set([...L[q][0], ...L[q][1], ...now[q][0], ...now[q][1]], o); this.s.set([-1, L.c, L.s, 1, L.c, L.s, -1, C, D, 1, C, D], o); this.g.attributes.position.addUpdateRange(o, 12); this.g.attributes.side.addUpdateRange(o, 12); } this.g.attributes.position.needsUpdate = this.g.attributes.side.needsUpdate = true; this.last = now;
  }
}
