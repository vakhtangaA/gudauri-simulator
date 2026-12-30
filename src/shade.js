// Light, haze and shadow of the mountains, shared by every material.
import * as THREE from 'three';
import { land, INNER, OUTER, INNER_SIZE, WORLD_SIZE, EDGE0, EDGE1, hash } from './land.js';

export const U = {
  uInner: { value: null }, uOuter: { value: null }, uSlopeIn: { value: null }, uSlopeOut: { value: null }, uShIn: { value: null }, uShOut: { value: null }, uNoise: { value: null },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() },
  uSnow: { value: null }, uFresh: { value: 0 }, uForce: { value: (land.force = new THREE.Vector3()) },
  uDensity: { value: 1 / 60000 }, uTime: { value: 0 }, uNight: { value: 0 }, uCloud: { value: 0.3 }, uGround: { value: 2000 },
  uFog: { value: 0 }, uFogCol: { value: new THREE.Color() },
};
export const HEIGHT = /* glsl */ `
uniform highp sampler2D uInner, uOuter;
vec4 bsp(float t){ float s=1.-t; return vec4(s*s*s, 3.*t*t*t-6.*t*t+4., 3.*s*s*s-6.*s*s+4., t*t*t)/6.; }
float cub(highp sampler2D t, int n, float cell, vec2 p){
  vec2 g=p/cell+float(n)*.5-.5, f=fract(g); ivec2 i=ivec2(floor(g)); vec4 wx=bsp(f.x), wy=bsp(f.y); float h=0.;
  for(int q=0;q<4;q++) for(int k=0;k<4;k++) h+=wx[k]*wy[q]*texelFetch(t, clamp(i+ivec2(k-1,q-1), ivec2(0), ivec2(n-1)), 0).r;
  return h; }
float lin(highp sampler2D t, int n, float cell, vec2 p){
  vec2 g=p/cell+float(n)*.5-.5, f=fract(g); ivec2 i=ivec2(floor(g)), m=ivec2(n-1);
  #define T(a,b) texelFetch(t, clamp(i+ivec2(a,b), ivec2(0), m), 0).r
  return mix(mix(T(0,0),T(1,0),f.x), mix(T(0,1),T(1,1),f.x), f.y); }
float edge(vec2 p){ return smoothstep(${EDGE0}., ${EDGE1}., max(abs(p.x),abs(p.y))); }
float landH(vec2 p){ float e=edge(p); if(e<=0.) return cub(uInner,${INNER.n},${INNER.cell}.,p); float o=cub(uOuter,${OUTER.n},${OUTER.cell}.,p); return e>=1.?o:mix(cub(uInner,${INNER.n},${INNER.cell}.,p),o,e); }
float landL(vec2 p){ return edge(p)<.5 ? lin(uInner,${INNER.n},${INNER.cell}.,p) : lin(uOuter,${OUTER.n},${OUTER.cell}.,p); }`;
/** A sea of fog in the valleys, below the lowest lift (1976 m). It thickens evenly with depth, so the way through it has an exact answer. */
export const FOG = /* glsl */ `
uniform float uFog; uniform vec3 uFogCol;
float fogTop(vec2 p, float t){ return 1850.+(texture2D(uNoise,p/5200.+t*.0006).r-.5)*170.+(texture2D(uNoise,p/1300.-t*.0011).g-.5)*60.; }
float fogged(float y0, float y1, float l, float top){ float a=max(top-y0,0.), b=max(top-y1,0.), dy=y1-y0; return 1.-exp(-uFog*l*(abs(dy)<1. ? .5*(a+b) : (a*a-b*b)/(2.*dy))); }`;
const AIR = /* glsl */ `
uniform vec3 uSun, uSunCol, uHaze, uGlow; uniform float uDensity, uTime, uNight; uniform sampler2D uShIn, uShOut, uNoise; varying vec3 vW; ${FOG}
float landShade(vec2 p){ float e=smoothstep(7000.,7400.,max(abs(p.x),abs(p.y))); return mix(texture2D(uShIn,p/${INNER_SIZE}.+.5).r, texture2D(uShOut,p/${WORLD_SIZE}.+.5).r, e); }
vec3 hazed(vec3 c, vec3 w){ vec3 d=w-cameraPosition; float l=length(d); d/=l; float low=clamp(1.5-(w.y-1500.)/1800.,.35,1.5);
  if(uFog>0. && min(w.y,cameraPosition.y)<1965.) c=mix(c, uFogCol+uGlow*.35*pow(max(dot(d,uSun),0.),6.), fogged(cameraPosition.y,w.y,l,fogTop(w.xz,uTime)));
  float a=1.-exp(-l*uDensity*low); return mix(c, uHaze+uGlow*pow(max(dot(d,uSun),0.),6.), a); }`;
/** Makes a built-in material stand in the shadow of the mountains and in the haze. `more(shader)` may change it further. */
export function weather(mat, more) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvW=(modelMatrix*q).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + AIR)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= landShade(vW.xz);')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = hazed(gl_FragColor.rgb, vW);\n#include <tonemapping_fragment>');
    more?.(s);
  };
  mat.customProgramCacheKey = () => (more ? more.toString() : 'w');
  return mat;
}

const float = (a, n) => { const t = new THREE.DataTexture(a, n, n, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
/** Slope in r and g; b tells hollows (below 0) from ridges (above 0), near and wide together. */
function slopes(a, n, cell) {
  const o = new Uint16Array(n * n * 4), f = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const l = i ? i - 1 : i, r = i < n - 1 ? i + 1 : i, u = j ? j - 1 : j, d = j < n - 1 ? j + 1 : j;
    const k = j * n + i; let hump = 0; for (const [q, w] of cell < 20 ? [[3, 0.5], [9, 0.5]] : [[2, 0.55], [5, 0.45]]) { const e = Math.max(0, i - q) - i, g = Math.min(n - 1, i + q) - i, t = (Math.max(0, j - q) - j) * n, b = (Math.min(n - 1, j + q) - j) * n; hump += ((a[k] - (a[k + e] + a[k + g] + a[k + t] + a[k + b] + a[k + e + t] + a[k + g + t] + a[k + e + b] + a[k + g + b]) / 8) / (q * cell)) * w; }
    o[k * 4 + 2] = f(hump); o[k * 4] = f((a[j * n + r] - a[j * n + l]) / ((r - l) * cell)); o[k * 4 + 1] = f((a[d * n + i] - a[u * n + i]) / ((d - u) * cell));
  }
  const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function noiseTexture() { // four octave blends of tiling noise in r, g, b, a
  const n = 256, o = new Uint8Array(n * n * 4);
  const at = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const h = (a, b) => hash(((a % p) + p) % p + s * 977, ((b % p) + p) % p); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) {
    let v = 0, a = 0.5; for (let k = 0, p = 4; k < 5; k++, p *= 2, a /= 2) v += a * at((i / n) * p, (j / n) * p, p, c * 7 + k);
    o[(j * n + i) * 4 + c] = Math.min(255, v * 264);
  }
  const t = new THREE.DataTexture(o, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Shadows the mountains throw, worked out a strip per frame whenever the sun has moved. */
class MountainShadow {
  constructor(uniform, n, size) {
    const rt = () => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.uniform = uniform; this.front = rt(); this.back = rt(); this.n = n; this.strip = -1; this.done = new THREE.Vector3(); this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.dir = new THREE.Vector3();
    this.mat = new THREE.ShaderMaterial({ depthTest: false, uniforms: { uInner: U.uInner, uOuter: U.uOuter, uDir: { value: this.dir } }, vertexShader: 'varying vec2 v; void main(){ v=position.xy*.5; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; varying vec2 v; uniform vec3 uDir; ${HEIGHT}
      void main(){ vec2 p=v*${size}.; float h=landL(p)+3., s=1., d=${size > 20000 ? '70.' : '14.'}; float flat_=length(uDir.xz); vec2 a=uDir.xz/max(flat_,1e-3); float t=uDir.y/max(flat_,1e-3);
        for(int i=0;i<44;i++){ float g=h+t*d-landL(p+a*d); s=min(s, g/(d*.022)+.5); if(s<0.) break; d*=1.15; }
        gl_FragColor=vec4(clamp(s,0.,1.)); }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m); uniform.value = this.front.texture;
  }
  update(r, dir, all) {
    if (this.strip < 0) { if (!all && this.done.distanceTo(dir) < 0.012) return; this.dir.copy(dir); this.done.copy(dir); this.strip = 0; }
    const N = 12, h = this.n / N, old = r.getRenderTarget();
    do { this.back.scissorTest = true; this.back.scissor.set(0, this.strip * h, this.n, h); r.setRenderTarget(this.back); r.render(this.scene, this.cam); this.strip++; } while (all && this.strip < N);
    r.setRenderTarget(old);
    if (this.strip >= N) { this.strip = -1; [this.front, this.back] = [this.back, this.front]; this.uniform.value = this.front.texture; }
  }
}
export function prepareShade() {
  U.uInner.value = float(land.inner, INNER.n); U.uOuter.value = float(land.outer, OUTER.n);
  { const t = new THREE.DataTexture(land.snow, INNER.n, INNER.n, THREE.RGFormat, THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uSnow.value = t; }
  U.uSlopeIn.value = slopes(land.inner, INNER.n, INNER.cell); U.uSlopeOut.value = slopes(land.outer, OUTER.n, OUTER.cell); U.uNoise.value = noiseTexture();
  const a = new MountainShadow(U.uShIn, 768, INNER_SIZE), b = new MountainShadow(U.uShOut, 384, WORLD_SIZE);
  return (renderer, dir, all) => { a.update(renderer, dir, all); b.update(renderer, dir, all); };
}
