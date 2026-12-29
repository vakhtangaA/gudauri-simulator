// People. Parts painted in a marker colour are dyed for each person; aLimb = swing, pivot height, knee, walking.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weather } from './shade.js';
import { tint, box, rod } from './objects.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), JACKET = '#ffffff', PANTS = '#ff00ff', HAT = '#00ffff', SKIN = '#ffff00', BOOT = '#23272e', GLOVE = '#2b2f38';
const limb = (g, x = 0, y = 0, z = 0, w = 0) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([x, y, z, w], i * 4); g.setAttribute('aLimb', new THREE.BufferAttribute(a, 4)); return g; };
/** A limb that gets thinner from `a` to `b`. */
const bone = (a, b, r1, r2, c, seg = 5) => { const d = V(0, 0, 0).subVectors(b, a), l = d.length(); return tint(new THREE.CylinderGeometry(r2, r1, l, seg, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z), c); };
const ball = (r, x, y, z, c, w = 6, h = 5) => tint(new THREE.SphereGeometry(r, w, h).translate(x, y, z), c);
const lathe = (pts, c, y = 0) => tint(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h + y)), 7).scale(1.06, 1, 0.76), c);

function head(y, z, helmet) { // turns from side to side
  const p = [ball(0.108, 0, y, z, SKIN, 7, 6), ball(0.022, 0, y - 0.012, z - 0.112, SKIN, 4, 2)];
  if (helmet) p.push(tint(new THREE.SphereGeometry(0.138, 8, 4, 0, 7, 0, 1.75).translate(0, y + 0.024, z + 0.014), HAT), tint(new THREE.CylinderGeometry(0.15, 0.142, 0.075, 6, 1, true, 2.2, 1.88).translate(0, y + 0.008, z + 0.012), '#18202c'), tint(new THREE.CylinderGeometry(0.142, 0.142, 0.026, 9, 1, true).translate(0, y + 0.024, z + 0.012), '#2a303a'));
  else p.push(tint(new THREE.SphereGeometry(0.125, 8, 4, 0, 7, 0, 1.5).scale(1, 1.12, 1).translate(0, y + 0.02, z + 0.014), HAT), tint(new THREE.CylinderGeometry(0.13, 0.13, 0.045, 9).translate(0, y + 0.036, z + 0.012), HAT), ball(0.038, 0, y + 0.178, z + 0.014, '#eef0f3', 5, 3), box(0.03, 0.012, 0.01, -0.04, y + 0.008, z - 0.104, '#20242b'), box(0.03, 0.012, 0.01, 0.04, y + 0.008, z - 0.104, '#20242b'));
  return p.map((g) => limb(g, 0.55, 9));
}
/** kind: walk, haul (skis on the shoulder), stand, talk, queue (skis in hand), board, sit */
export function person(kind) {
  const sit = kind === 'sit', go = kind === 'walk' || kind === 'haul', d = sit ? -0.38 : 0, out = [], arm = (k, e, h, x = 0) => [bone(V(k * 0.19, 1.34 + d, 0.01), V(k * e[0], e[1] + d, e[2]), 0.068, 0.056, JACKET), bone(V(k * e[0], e[1] + d, e[2]), V(k * h[0], h[1] + d, h[2]), 0.056, 0.045, JACKET), ball(0.056, k * h[0], h[1] + d, h[2], GLOVE, 5, 3)].map((g) => limb(g, x, 1.34 + d, 0, go ? 1 : 0));
  out.push(limb(lathe([[0.13, 0.76], [0.195, 0.8], [0.2, 0.93], [0.178, 0.97], [0.205, 1.03], [0.215, 1.18], [0.198, 1.32], [0.11, 1.42], [0.1, 1.49]], JACKET, d)), limb(tint(new THREE.TorusGeometry(0.092, 0.034, 3, 7).rotateX(Math.PI / 2).translate(0, 1.465 + d, 0), HAT)), ...head(1.6 + d, -0.012, /haul|queue|board/.test(kind)));
  for (const k of [-1, 1]) {
    if (sit) out.push(limb(bone(V(k * 0.1, 0.48, 0), V(k * 0.12, 0.5, -0.4), 0.095, 0.075, PANTS)), limb(bone(V(k * 0.12, 0.5, -0.4), V(k * 0.12, 0.1, -0.38), 0.075, 0.065, PANTS)), limb(box(0.12, 0.13, 0.27, k * 0.12, 0.065, -0.42, BOOT)));
    else { const x = go ? k * 0.42 : 0, z = !go && k > 0 ? -0.07 : 0; out.push(limb(bone(V(k * 0.09, 0.88, 0), V(k * 0.105, 0.47, z), 0.1, 0.075, PANTS), x, 0.88, 0, 1), ball(0.076, k * 0.105, 0.47, z, PANTS, 5, 3), bone(V(k * 0.105, 0.47, z), V(k * 0.11, 0.1, z * 0.4), 0.074, 0.07, PANTS), box(0.125, 0.14, 0.29, k * 0.112, 0.07, z * 0.4 - 0.045, BOOT)); for (const [i, g] of out.slice(-3).entries()) limb(g, x, 0.88, go && i ? 1 : 0, 1); }
  }
  if (sit) out.push(...arm(-1, [0.27, 1.09, -0.08], [0.13, 1.2, -0.36]), ...arm(1, [0.27, 1.12, -0.12], [0.1, 1.36, -0.24], 0.1), limb(tint(new THREE.CylinderGeometry(0.035, 0.028, 0.1, 6).translate(0.09, 1.02, -0.29), '#f4efe6'), 0.1, 0.96));
  else if (kind === 'walk') { for (const k of [-1, 1]) out.push(...arm(k, [0.27, 1.08, 0.03], [0.25, 0.86, -0.1], -k * 0.45)); out.push(limb(box(0.29, 0.4, 0.15, 0, 1.17, 0.215, HAT)), limb(box(0.2, 0.16, 0.05, 0, 1.08, 0.31, GLOVE))); }
  else if (kind === 'haul') { out.push(...arm(-1, [0.27, 1.08, 0.03], [0.25, 0.86, -0.1], 0.45), ...arm(1, [0.27, 1.13, -0.15], [0.17, 1.3, -0.4])); for (const s of [0, 0.035]) out.push(limb(tint(new THREE.BoxGeometry(0.075, 0.02, 1.68).rotateX(-0.2).translate(0.16, 1.46 + s, 0.05), s ? '#e6483a' : '#dfe4ea'))); }
  else if (kind === 'queue') { out.push(...arm(-1, [0.28, 1.09, 0.02], [0.2, 0.93, -0.14], 0.08), ...arm(1, [0.29, 1.12, -0.09], [0.31, 1.16, -0.3])); for (const s of [0, 0.032]) out.push(limb(box(0.075, 1.68, 0.018, 0.32, 0.85, -0.31 - s, s ? '#2f7fc2' : '#f0a92e')), limb(tint(new THREE.BoxGeometry(0.075, 0.13, 0.016).rotateX(s ? -0.5 : 0.5).translate(0.32, 1.74, -0.31 - s + (s ? -0.03 : 0.03)), s ? '#2f7fc2' : '#f0a92e'))); }
  else if (kind === 'board') out.push(...arm(-1, [0.28, 1.09, 0.02], [0.2, 0.93, -0.14], 0.08), ...arm(1, [0.33, 1.1, 0.03], [0.4, 0.88, -0.08]), limb(tint(new THREE.CapsuleGeometry(0.14, 1.22, 3, 8).scale(1, 1, 0.12).rotateY(Math.PI / 2).rotateX(0.12).translate(0.345, 0.93, -0.04), '#8a4fc7')));
  else if (kind === 'talk') out.push(...arm(-1, [0.3, 1.09, 0.05], [0.19, 0.95, -0.11]), ...arm(1, [0.29, 1.12, -0.08], [0.2, 1.22, -0.32], 0.3), limb(tint(new THREE.CylinderGeometry(0.036, 0.028, 0.11, 6).translate(0.2, 1.29, -0.34), '#f4efe6'), 0.3, 1.34));
  else for (const k of [-1, 1]) out.push(...arm(k, [0.3, 1.09, 0.05], [0.19, 0.93, -0.1], 0.05 * k));
  return mergeGeometries(out);
}
/** Someone on skis, seen from a little way off. */
export function smallSkier() {
  const p = []; for (const k of [-1, 1]) p.push(box(0.085, 0.025, 1.6, k * 0.13, 0.02, 0.03, HAT), tint(new THREE.BoxGeometry(0.085, 0.022, 0.2).rotateX(0.5).translate(k * 0.13, 0.065, -0.84), HAT), box(0.12, 0.2, 0.3, k * 0.13, 0.13, -0.02, BOOT), bone(V(k * 0.13, 0.16, 0), V(k * 0.12, 0.5, -0.2), 0.072, 0.078, PANTS), bone(V(k * 0.12, 0.5, -0.2), V(k * 0.09, 0.8, 0.12), 0.08, 0.105, PANTS), bone(V(k * 0.18, 1.27, -0.15), V(k * 0.33, 1.08, -0.2), 0.07, 0.058, JACKET), bone(V(k * 0.33, 1.08, -0.2), V(k * 0.36, 0.98, -0.44), 0.056, 0.046, JACKET), ball(0.058, k * 0.36, 0.98, -0.45, GLOVE, 5, 3), rod(0.011, V(k * 0.36, 1.06, -0.47), V(k * 0.47, 0.06, 0.24), '#20262e', 4), tint(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 6).translate(k * 0.46, 0.13, 0.19), '#20262e'));
  p.push(lathe([[0.12, 0], [0.19, 0.05], [0.195, 0.16], [0.212, 0.34], [0.196, 0.5], [0.11, 0.6], [0.1, 0.66]], JACKET).rotateX(-0.42).translate(0, 0.76, 0.12)); return mergeGeometries([...p.map((g) => limb(g)), ...head(1.5, -0.21, true)]);
}
/** The material for people: dyes jacket, trousers, hat and skin, and moves arms, legs and heads. */
export const dressed = (o = {}) => weather(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), (s) => {
  s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 aLimb; uniform float uTime;
    #ifdef USE_INSTANCING_COLOR
    float who(float k){ return fract(sin(dot(instanceColor.rgb,vec3(127.1,311.7,74.7))*k)*43758.5); } // the same person whatever the place in the list
    #endif
    vec3 turnX(vec3 p, float y, float a){ float c=cos(a), n=sin(a); p.y-=y; return vec3(p.x, p.y*c-p.z*n+y, p.y*n+p.z*c); }
    vec3 pose(vec3 p, float at){
    #ifdef USE_INSTANCING_COLOR
      float me=who(1.)*40., t=uTime*mix(1.7,6.4,aLimb.w)+me; if(aLimb.x==0.) return p;
      if(aLimb.y>2.){ float a=aLimb.x*sin(uTime*.45+me)*(.6+.4*sin(uTime*.17+me*3.)), c=cos(a), n=sin(a); return vec3(p.x*c+p.z*n,p.y,p.z*c-p.x*n); }
      if(aLimb.z>0.) p=turnX(p,.47*at,-.95*max(0.,sign(aLimb.x)*cos(t))); p=turnX(p,aLimb.y*at,aLimb.x*sin(t));
    #endif
      return p; }
    void main() {`)
    .replace('#include <color_vertex>', `#include <color_vertex>
    #ifdef USE_INSTANCING_COLOR
    { vec3 k=color.rgb; float r=who(2.3), q=who(3.7); bvec3 one=greaterThan(k,vec3(.99)), no=lessThan(k,vec3(.01)); vec3 c=k;
      if(all(one)) c=instanceColor.rgb; else if(one.x&&no.y&&one.z) c=r<.35?vec3(.018,.026,.055):r<.55?vec3(.02):r<.7?vec3(.16,.17,.19):r<.85?vec3(.23,.17,.1):instanceColor.rgb*.3;
      else if(no.x&&one.y&&one.z) c=q<.22?vec3(.8):q<.42?vec3(.03,.035,.045):q<.58?vec3(.7,.06,.04):q<.74?vec3(.85,.42,.03):q<.87?vec3(.03,.2,.5):instanceColor.rgb.brg; else if(one.x&&one.y&&no.z) c=mix(vec3(.74,.42,.29),vec3(.4,.2,.12),q*q); vColor.rgb=c; }
    #endif`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=pose(objectNormal,0.);').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed=pose(transformed,1.);');
});
