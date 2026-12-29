// The ground: a quadtree of square patches that get coarser with distance and melt into each other (CDLOD).
import * as THREE from 'three';
import { land, heightAt, hash, INNER_SIZE, WORLD_SIZE } from './land.js';
import { U, HEIGHT, weather } from './shade.js';

/** A square of snow that repeats: slope in r and g, depth in b. `draw` paints the dents black on white. */
function dents(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { g.save(); g.translate(i * size, j * size); draw(g, size); g.restore(); }
  const p = g.getImageData(0, 0, size, size), d = p.data, h = new Float32Array(size * size), w = size - 1; for (let i = 0; i < h.length; i++) h[i] = d[i * 4]; const at = (x, y) => h[(y & w) * size + (x & w)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; d[i] = 127.5 + (at(x + 1, y) - at(x - 1, y)) * 0.5; d[i + 1] = 127.5 + (at(x, y + 1) - at(x, y - 1)) * 0.5; d[i + 2] = 255 - h[y * size + x]; d[i + 3] = 255; }
  g.putImageData(p, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const skiTracks = () => dents(1024, (g, n) => { for (let k = 0; k < 7; k++) { const x0 = hash(k, 1) * n, a = 25 + hash(k, 2) * 60, f = 1 + Math.floor(hash(k, 3) * 3), ph = hash(k, 4) * 6; g.strokeStyle = `rgba(0,0,0,${0.35 + hash(k, 5) * 0.4})`; g.lineWidth = 2.6 + hash(k, 6) * 1.6; for (const o of [0, 9 + hash(k, 7) * 4]) { g.beginPath(); for (let y = 0; y <= n; y += 8) g.lineTo(x0 + o + Math.sin((y / n) * 6.283 * f + ph) * a, y); g.stroke(); } } });
const footprints = () => dents(1024, (g, n) => { for (let k = 0; k < 15; k++) { let x = hash(k, 20) * n, y = hash(k, 21) * n, a = hash(k, 22) * 6.283; for (let i = 0; i < 16; i++) { a += (hash(k, i + 30) - 0.5) * 0.35; x += Math.cos(a) * 44; y += Math.sin(a) * 44; const e = i % 2 ? 7 : -7; g.save(); g.translate(x - Math.sin(a) * e, y + Math.cos(a) * e); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.62)'; g.beginPath(); g.ellipse(3, 0, 8, 4.6, 0, 0, 7); g.ellipse(-8, 0, 4.4, 3.8, 0, 0, 7); g.fill(); g.restore(); } } });

const Q = 32, LEAF = 60, LEVELS = 9, MAX = 700;
export class Terrain {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(), pos = [], nor = [], idx = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) { pos.push(i / Q, 0, j / Q); nor.push(0, 1, 0); }
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; (i + j) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', this.nodes); this.g = g;
    const tex = (c, near) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = !near; t.magFilter = near ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = near ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; t.anisotropy = near ? 1 : 8; return t; };
    this.eye = { value: new THREE.Vector3() };
    const own = { uTracks: { value: skiTracks() }, uFeet: { value: footprints() }, uMask: { value: tex(land.maskCanvas) }, uDirs: { value: tex(land.dirCanvas, true) }, uEye: this.eye, uBase: { value: new THREE.Vector2(land.base.x, land.base.z) } };
    const mat = weather(new THREE.MeshLambertMaterial({ color: 0xffffff }), (s) => {
      Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 aNode; uniform vec3 uEye; ${HEIGHT}
        void main() {`).replace('#include <begin_vertex>', `
        vec2 p = aNode.xy + position.xz*aNode.z; float far_ = length(vec3(p.x-uEye.x, uEye.y, p.y-uEye.z)), k = smoothstep(.72,.98, far_/aNode.w);
        p -= fract(position.xz*${Q / 2}.)*${2 / Q}*aNode.z*k; vec3 transformed = vec3(p.x, landH(p), p.y);`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D uSlopeIn, uSlopeOut, uMask, uDirs; uniform sampler2D uTracks, uFeet; uniform vec2 uBase; float gRock; 
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        vec2 slopeOf(vec2 p){ return max(abs(p.x),abs(p.y))<7300. ? textureLod(uSlopeIn,p/${INNER_SIZE}.+.5,0.).rg : textureLod(uSlopeOut,p/${WORLD_SIZE}.+.5,0.).rg; }
        vec3 facet(vec2 P,float size){ vec2 q=P/size, s=q+dot(q,vec2(.366)), i=floor(s), f=s-i, c=i+(f.x>f.y?vec2(.667,.333):vec2(.333,.667)); float r=h21(c*.37); c-=dot(c,vec2(.2113)); return vec3(slopeOf(c*size), r); }
        void main() {`)
        .replace('#include <normal_fragment_maps>', `
        vec2 P=vW.xz, uvI=P/${INNER_SIZE}.+.5; float e=smoothstep(7100.,7500.,max(abs(P.x),abs(P.y))), dist=distance(vW,cameraPosition);
        vec2 sl=mix(texture2D(uSlopeIn,uvI).rg, texture2D(uSlopeOut,P/${WORLD_SIZE}.+.5).rg, e);
        vec4 n1=texture2D(uNoise,P/900.), n2=.5*texture2D(uNoise,P/97.+.3)+.5*texture2D(uNoise,vec2(P.x*.8-P.y*.6,P.x*.6+P.y*.8)/283.), n3=mix(vec4(.5),texture2D(uNoise,P/11.),exp(-dist/420.)), n4=texture2D(uNoise,P/2.3);
        vec3 mask=e<1.?texture2D(uMask,uvI).rgb*(1.-e):vec3(0.); float steep=length(sl), piste=smoothstep(.25,.75,mask.r+(n3.r-.5)*.25), road=smoothstep(.3,.7,mask.g)*smoothstep(430.,500.,distance(P,uBase)), wood=mask.b;
        n2=(n2-.5)*1.3+.5; float near1=exp(-dist/45.), near2=exp(-dist/260.);
        float cut=(1.-piste)*(1.-road)*(1.-smoothstep(9000.,20000.,dist)), wide=smoothstep(700.,1100.,dist); vec3 fc=vec3(0.,0.,.5); if(cut>.01){ if(wide<=0.) fc=facet(P,19.); else if(wide>=1.) fc=facet(P,74.); else fc=mix(facet(P,19.),facet(P,74.),wide); } steep=mix(steep,length(fc.xy),cut);
        float rock=smoothstep(.66,.82, steep+(n1.r-.5)*.5+(fc.z-.5)*.12+(n2.g-.5)*.12)*(1.-piste)*(1.-road)*(1.-.85*smoothstep(3500.,4300.,vW.y)); // the high summits are under ice
        float bare=smoothstep(1700.,1500., vW.y+(n1.g-.5)*700.+(fc.z-.5)*200.*smoothstep(250.,1500.,dist)+((n2.g-.5)*330.+(n3.g-.5)*260.*near2)*(1.-smoothstep(600.,1800.,dist)))*(1.-piste);
        gRock=max(rock,bare); sl=mix(sl,fc.xy,cut*.8);
        sl+=.55*((n2.rg-.5)*mix(.16,.02,piste)*(1.+rock*2.5)+(texture2D(uNoise,vec2(P.x*.9+P.y*.45,P.y*.9-P.x*.45)*vec2(1./26.,1./7.)).rg-.5)*.13*near2*(1.-piste)+(n3.rg-.5)*mix(.2,.03,piste)*near2*(1.+rock*3.)+(n4.rg-.5)*.22*near1*(1.-piste*.7));
        vec2 dr=texture2D(uDirs,uvI).rg*2.-1.; float cord=0.;
        if(piste>.01 && dist<90.){ vec2 a=normalize(dr+1e-4), c=vec2(-a.y,a.x); float q=dot(P,c); cord=sin(q*19.)*piste*smoothstep(90.,15.,dist)*(1.-smoothstep(.35,1.1,fwidth(q)*6.)); sl+=c*cord*.16; }
        float dent=0., lump=0.; if(dist<110. && gRock<.9){ float near=smoothstep(110.,30.,dist)*(1.-gRock)*(1.-road), lod=log2(max(1.,dist*.1)); // tracks, footprints and wind-packed crust
          vec2 A=vec2(P.x*.94+P.y*.34,P.y*.94-P.x*.34); float w1=smoothstep(.42,.6,n1.g+n2.r*.3-.1)*near, w2=smoothstep(.5,.62,n2.g)*near; vec3 t1=w1>.02?textureLod(uTracks,A/34.,lod).rgb:vec3(.5,.5,0.), t2=w2>.02?textureLod(uTracks,vec2(A.x*.8-A.y*.6,A.x*.6+A.y*.8)/47.+.37,lod).rgb:vec3(.5,.5,0.); vec2 q1=(t1.rg-.5)*w1, q2=(t2.rg-.5)*w2; q1=vec2(q1.x*.94-q1.y*.34,q1.x*.34+q1.y*.94); sl+=(q1+q2)*1.5; dent=t1.b*w1+t2.b*w2;
          float walk=smoothstep(125.,60.,distance(P,uBase+vec2(-12.,42.)))*(1.-piste*.75)*near; if(walk>.01){ vec3 f=textureLod(uFeet,P/17.,log2(max(1.,dist*.2))).rgb; sl+=(f.rg-.5)*1.7*walk; dent+=f.b*walk*.9; }
          float off=near1*(1.-piste)*(1.-gRock); if(off>.01){ vec2 q=P/1.15, s=q+dot(q,vec2(.366)), i=floor(s), f=s-i; float up=step(f.y,f.x), r=h21(i+up*17.3), r2=h21(i*1.7+up*5.1+3.); sl+=(vec2(r,r2)-.5)*.2*off; lump=(r-.5)*off; } }
        vec3 wn=normalize(vec3(-sl.x,1.,-sl.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
        vec3 snow=mix(vec3(.9,.93,.97)*(.9+.1*n2.r),vec3(.985,.985,.98),piste)+cord*.025; float rim=mask.r*(1.-mask.r)*4.; snow*=1.-.1*rim*(1.-near1); snow=mix(snow,snow*vec3(.7,.8,.95),min(dent,1.)*.6)*(1.+lump*.05);
        vec3 stone=mix(vec3(.17,.155,.15),vec3(.36,.33,.31),n3.b*.55+.45*texture2D(uNoise,vec2(vW.y/38.+n2.r*.25,(P.x+P.y)/700.)).r);
        vec3 grass=mix(vec3(.2,.165,.1),vec3(.33,.28,.18),n2.b); 
        vec3 col=mix(snow,grass,bare*.85); col=mix(col,stone,rock*.94);
        vec3 forest=mix(vec3(.05,.07,.06),vec3(.19,.17,.15),n2.r*.7+n3.g*.4); col=mix(col,forest,wood*smoothstep(.3,.6,n3.a*.6+n2.a*.55)*.85);
        col=mix(col,mix(vec3(.2,.2,.215),vec3(.62,.64,.67),smoothstep(.5,.75,n3.r)*.22),road*.92);
        col*=1.+(fc.z-.5)*.07*cut; float lv=texture2D(uDirs,uvI).b; vec3 mark=lv<.27?vec3(.1,.55,.28):lv<.5?vec3(.07,.3,.8):lv<.75?vec3(.85,.09,.07):vec3(.05,.055,.07); float line=smoothstep(.2,.42,mask.r)*(1.-smoothstep(.55,.78,mask.r)); col=mix(col,mark,line*.75*smoothstep(50.,220.,dist)*(1.-smoothstep(3500.,7000.,dist)));
        diffuseColor.rgb=col;`)
        .replace('#include <opaque_fragment>', `
        float glit=0.; if(dist<38.){ vec2 c=floor(P*34.); float r=h21(c); vec3 v=normalize(cameraPosition-vW); glit=step(.9935,r)*pow(max(0.,sin(dot(v,vec3(37.,51.,29.))*9.+r*900.)),18.)*smoothstep(38.,4.,dist)*(1.-gRock); }
        outgoingLight+=uSunCol*glit*2.6*landShade(P);
        #include <opaque_fragment>`);
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; scene.add(this.mesh);
    this.box = new THREE.Box3(); this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.spans = new Map();
  }
  span(x, z, s) {
    const key = x * 1e6 + z * 10 + s / 1e6; let v = this.spans.get(key);
    if (!v) { let a = 1e9, b = -1e9; const k = 6; for (let j = 0; j <= k; j++) for (let i = 0; i <= k; i++) { const h = heightAt(x + (s * i) / k, z + (s * j) / k); a = Math.min(a, h); b = Math.max(b, h); } const p = s * 0.12 + 3; v = [a - p, b + p]; if (this.spans.size > 6000) this.spans.clear(); this.spans.set(key, v); }
    return v;
  }
  update(cam) {
    const above = Math.max(1, cam.position.y - heightAt(cam.position.x, cam.position.z)); this.eye.value.set(cam.position.x, above, cam.position.z);
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let n = 0; const a = this.nodes.array, ex = cam.position.x, ez = cam.position.z;
    const visit = (x, z, L) => {
      const s = LEAF * 2 ** L, dx = Math.max(x - ex, 0, ex - x - s), dz = Math.max(z - ez, 0, ez - z - s), d = Math.hypot(dx, dz, above);
      const [lo, hi] = this.span(x, z, s); this.box.min.set(x, lo, z); this.box.max.set(x + s, hi, z + s);
      if (!this.frustum.intersectsBox(this.box)) return;
      if (L && d < LEAF * 2 ** (L - 1) * 2.7) { const h = s / 2; visit(x, z, L - 1); visit(x + h, z, L - 1); visit(x, z + h, L - 1); visit(x + h, z + h, L - 1); } 
      else if (n < MAX) { a[n * 4] = x; a[n * 4 + 1] = z; a[n * 4 + 2] = s; a[n * 4 + 3] = s * 2.7; n++; }
    };
    const root = LEAF * 2 ** (LEVELS - 1); for (let j = -2; j < 2; j++) for (let i = -2; i < 2; i++) visit(i * root, j * root, LEVELS - 1);
    this.g.instanceCount = n; this.nodes.clearUpdateRanges(); this.nodes.addUpdateRange(0, n * 4); this.nodes.needsUpdate = true; this.count = n;
  }
}
