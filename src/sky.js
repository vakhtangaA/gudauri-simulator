// Sun, moon, sky, and what the time of day does to the light.
import * as THREE from 'three';
import { U, FOG } from './shade.js';
import { clamp, lerp, smooth } from './land.js';

const C = (h) => new THREE.Color(h), mix = (out, stops, v) => { let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const [a, x] = stops[i], [b, y] = stops[i + 1]; return out.copy(x).lerp(y, clamp((v - a) / (b - a), 0, 1)); };
// by the height of the sun in degrees
const ZENITH = [[-14, C('#0a1430')], [-6, C('#12244f')], [0, C('#2a4a84')], [8, C('#2f66b4')], [30, C('#1f5fbd')]];
const HAZE = [[-14, C('#16244a')], [-7, C('#27304f')], [-1, C('#c58a86')], [4, C('#dfb79d')], [12, C('#b6cee6')], [30, C('#a9cbec')]];
const SUN = [[-3, C('#ff5a2a')], [2, C('#ff8648')], [9, C('#ffd0a0')], [25, C('#ffeccb')]];
export class Sky {
  constructor(scene) {
    this.hour = 10.2; this.snowing = 0; this.wantSnow = 0; this.el = 0;
    this.light = new THREE.DirectionalLight(0xffffff, 3); this.light.castShadow = true; const s = this.light.shadow; s.mapSize.set(1024, 1024); s.bias = -0.0006; s.normalBias = 0.05; Object.assign(s.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 420 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.light, this.light.target, this.hemi);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...U, uMoon: { value: new THREE.Vector3() }, uStorm: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 uSun,uSunCol,uHaze,uGlow,uZenith,uMoon; uniform float uTime,uNight,uCloud,uStorm; uniform sampler2D uNoise; ${FOG}
      float h(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.), s=max(dot(v,uSun),0.);
        vec3 c=mix(uHaze,uZenith,1.-pow(1.-y,3.2))+uGlow*pow(s,6.)*(1.-y*.6);
        if(uNight>.01){ vec3 q=floor(v*190.); float r=h(q); vec3 f=fract(v*190.)-.5; c+=step(.9965,r)*smoothstep(.32,.0,length(f))*(.6+.4*sin(uTime*3.+r*900.))*uNight*smoothstep(0.,.2,y)*1.1;
          float m=dot(v,uMoon); c+=vec3(.9,.93,1.)*(smoothstep(.99965,.9998,m)*1.4+pow(max(m,0.),900.)*.22)*uNight; }
        if(y>.015){ vec2 p=v.xz/(y+.12); vec2 w=vec2(uTime*.0012,uTime*.0005); float a=texture2D(uNoise,p*.09+w).r, b=texture2D(uNoise,p*.31+w*2.2).g; float n=a*.7+b*.38; float k=smoothstep(.74-uCloud*.5,.98-uCloud*.35,n)*smoothstep(.015,.16,y);
          vec3 lit=mix(uHaze*1.05,uSunCol*.34+uHaze*.62,smoothstep(.1,.6,1.-n+.3))+uGlow*pow(s,4.)*.9; c=mix(c,lit,k*.82); }
        c+=uSunCol*(smoothstep(.99985,.99993,s)*9.+pow(s,500.)*.7)*(1.-uStorm)*step(-.02,v.y);
        if(uFog>0. && cameraPosition.y<1965.) c=mix(c,uFogCol+uGlow*.35*pow(s,6.),fogged(cameraPosition.y,cameraPosition.y+v.y*30000.,30000.,fogTop(cameraPosition.xz,uTime)));
        c=mix(c,uHaze,uStorm*.92); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.toward = new THREE.Vector3(); this.cover = 0.32; this.thin = 1;
  }
  update(dt, focus) {
    this.hour = (this.hour + dt / 100) % 24; this.snowing += (this.wantSnow - this.snowing) * Math.min(1, dt * 0.5);
    const dec = -0.33, lat = 0.7416, H = ((this.hour - 12.2) / 12) * Math.PI;
    const sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), east = -Math.cos(dec) * Math.sin(H), north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H);
    U.uSun.value.set(east, sy, -north).normalize(); const el = (Math.asin(sy) * 180) / Math.PI, night = smooth(-3, -11, el), storm = this.snowing; this.el = el; this.night = night;
    const moon = this.dome.material.uniforms.uMoon.value.set(-0.45, 0.62, 0.55).normalize(), day = smooth(-2.5, 6, el);
    mix(U.uZenith.value, ZENITH, el); mix(U.uHaze.value, HAZE, el); mix(U.uSunCol.value, SUN, el).multiplyScalar(day);
    const grey = lerp(0.035, 0.62, smooth(-8, 12, el)); U.uHaze.value.lerp(new THREE.Color(grey * 0.95, grey, grey * 1.06), storm * 0.9);
    U.uGlow.value.copy(U.uSunCol.value).multiplyScalar(lerp(0.75, 0.22, smooth(0, 20, el)) * smooth(-9, 0, el) * (1 - storm * 0.9)); if (el < 0) U.uGlow.value.setRGB(1, 0.42, 0.2).multiplyScalar(0.7 * smooth(-10, -1, el) * (1 - storm));
    U.uNight.value = night; U.uDensity.value = lerp(1 / 62000, 1 / 900, storm ** 1.6); U.uCloud.value = lerp(this.cover, 1, storm); this.dome.material.uniforms.uStorm.value = storm;
    // valley fog: thick from the evening until late morning, thin in the afternoon, gone in a snowstorm
    U.uFog.value = (lerp(0.15, 1, Math.max(1 - smooth(11, 14, this.hour), smooth(17, 20.5, this.hour))) * (1 - storm) * this.thin) / 45000;
    U.uFogCol.value.copy(U.uHaze.value).multiplyScalar(0.6).add(new THREE.Color().copy(U.uSunCol.value).multiplyScalar(0.4)).add(new THREE.Color(0.07, 0.1, 0.19).multiplyScalar(night));
    const useMoon = el < -4; this.toward.copy(useMoon ? moon : U.uSun.value); if (!useMoon && this.toward.y < 0.02) this.toward.setY(0.02).normalize();
    if (useMoon) { this.light.color.set('#9db8ea'); this.light.intensity = 0.55 * night * (1 - storm * 0.7); } else { this.light.color.copy(mix(new THREE.Color(), SUN, el)); this.light.intensity = 4 * day * (1 - storm * 0.85); }
    this.hemi.color.copy(U.uZenith.value).lerp(U.uHaze.value, 0.5 + storm * 0.4); this.hemi.color.lerp(new THREE.Color(0.42, 0.6, 1), 0.55 * day * (1 - storm)); this.hemi.groundColor.copy(this.hemi.color).lerp(new THREE.Color(0.62, 0.72, 1), 0.5 * day * (1 - storm)); this.hemi.intensity = lerp(2.1, 1.65, day) + night * 3.2 + storm * 0.5;
    this.hemi.color.lerp(new THREE.Color(0.055, 0.075, 0.13), 0.55 * night); this.light.target.position.copy(focus); this.light.position.copy(focus).addScaledVector(this.toward, 200);
  }
}
