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
    const photo = (img) => { const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t; };
    this.eye = { value: new THREE.Vector3() };
    const own = { uBareIn: { value: photo(land.photo.near) }, uBareOut: { value: photo(land.photo.far) }, uGroundCol: { value: photo(land.photo.ground) }, uTracks: { value: skiTracks() }, uFeet: { value: footprints() }, uMask: { value: tex(land.maskCanvas) }, uDirs: { value: tex(land.dirCanvas, true) }, uEye: this.eye, uBase: { value: new THREE.Vector2(land.base.x, land.base.z) } };
    const mat = weather(new THREE.MeshLambertMaterial({ color: 0xffffff }), (s) => {
      Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 aNode; uniform vec3 uEye; ${HEIGHT}
        void main() {`).replace('#include <begin_vertex>', `
        vec2 p = aNode.xy + position.xz*aNode.z; float far_ = length(vec3(p.x-uEye.x, uEye.y, p.y-uEye.z)), k = smoothstep(.72,.98, far_/aNode.w);
        p -= fract(position.xz*${Q / 2}.)*${2 / Q}*aNode.z*k; vec3 transformed = vec3(p.x, landH(p), p.y);`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D uSlopeIn, uSlopeOut, uMask, uDirs; uniform sampler2D uTracks, uFeet, uBareIn, uBareOut, uGroundCol, uSnow; uniform float uFresh; uniform vec3 uForce; uniform vec2 uBase; float gRock, gIce; vec3 gN; 
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float px_; float lodAt(float size){ return log2(max(1.,px_*256./size)); } // a mip level that needs no neighbours, so branches may use it
        void main() {`)
        .replace('#include <normal_fragment_maps>', `
        vec2 P=vW.xz, uvI=P/${INNER_SIZE}.+.5; float e=smoothstep(7100.,7500.,max(abs(P.x),abs(P.y))), dist=distance(vW,cameraPosition);
        vec2 uvO=P/${WORLD_SIZE}.+.5, ix=dFdx(uvI), iy=dFdy(uvI), ox=dFdx(uvO), oy=dFdy(uvO); vec3 sh=vec3(0.); float seen=0.; if(e<1.){ sh=textureGrad(uSlopeIn,uvI,ix,iy).rgb*(1.-e); seen=textureGrad(uBareIn,uvI,ix,iy).r*(1.-e); } if(e>0.){ sh+=textureGrad(uSlopeOut,uvO,ox,oy).rgb*e; seen+=textureGrad(uBareOut,uvO,ox,oy).r*e; } vec2 sl=sh.rg; float hump=clamp(sh.b*5.,-1.,1.);
        vec4 n1=texture2D(uNoise,P/900.), n2=.5*texture2D(uNoise,P/97.+.3)+.5*texture2D(uNoise,vec2(P.x*.8-P.y*.6,P.x*.6+P.y*.8)/283.), n3=mix(vec4(.5),texture2D(uNoise,P/11.),exp(-dist/420.)), n4=texture2D(uNoise,P/2.3);
        vec3 mask=e<1.?texture2D(uMask,uvI).rgb*(1.-e):vec3(0.); float steep=length(sl), piste=smoothstep(.25,.75,mask.r+(n3.r-.5)*.25), road=smoothstep(.3,.7,mask.g)*smoothstep(430.,500.,distance(P,uBase)), wood=mask.b;
        n2=(n2-.5)*1.3+.5; float near1=exp(-dist/45.), near2=exp(-dist/260.), near3=exp(-dist/1100.); vec4 n5=texture2D(uNoise,P/31.+.6);
        // bare ground is where the satellite saw it; noise only breaks up its edge
        px_=max(length(dFdx(P)),length(dFdy(P)))*.6; float open_=0.; if(seen>.02){ float rag=(n2.g-.5)*.7+((n5.g-.5)*1.1+(near3>.02?(textureLod(uNoise,P/11.+.2,lodAt(11.)).g-.5)*.9:0.))*near3+(n4.g-.5)*.5*near1-hump*.35, soft=mix(.09,.42,smoothstep(300.,4000.,dist)), some=smoothstep(.02,.2,seen);
          open_=smoothstep(.5-soft,.5+soft, seen+rag*some*(1.-smoothstep(.85,1.,seen)*.6)+(steep-.8)*.12*some)*(1.-piste)*(1.-road); }
        vec2 kind=e<1.?textureGrad(uSnow,uvI,ix,iy).rg*(1.-e):vec2(0.); float powder=kind.r, ice=smoothstep(.35,.65,kind.g+(n3.g-.5)*.35*near2)*(1.-.85*uFresh)*(1.-road)*(1.-open_); { float o=(1.-road)*(1.-open_)*(1.-e); powder=max(powder*(1.-uForce.y-uForce.z), uForce.x*.9*(1.-piste)*o); ice=max(ice*(1.-uForce.x-uForce.z), uForce.y*.85*o); piste=max(piste,uForce.z*o); } gIce=ice; // the skis feel the same map, see snowAt()
        float crag=smoothstep(.5,.85,steep+(n1.r-.5)*.4+(n2.b-.5)*.3), rock=open_*crag, bare=open_*(1.-crag); gRock=open_;
        float wildS=(1.-piste)*(1.-road)*(1.-open_*.7)*near3; if(wildS>.03){ // runnels straight down the steep faces, soft drifts on the gentle ones
          vec2 k=smoothstep(.25,.75,abs(sl)/(abs(sl.x)+abs(sl.y)+1e-4)); float run=smoothstep(.22,.6,steep); vec2 g=vec2(0.);
          if(run>.02){ if(k.y>.02) g.x=(textureLod(uNoise,vec2(P.x/34.+.5,P.y/210.),lodAt(34.)).r-.5)+(dist<700.?(textureLod(uNoise,vec2(P.x/12.,P.y/90.+.2),lodAt(12.)).g-.5)*.8:0.); if(k.x>.02) g.y=(textureLod(uNoise,vec2(P.y/34.,P.x/210.),lodAt(34.)).r-.5)+(dist<700.?(textureLod(uNoise,vec2(P.y/12.+.3,P.x/90.),lodAt(12.)).g-.5)*.8:0.); }
          sl+=g*k.yx*run*wildS*.75+(n5.rb-.5)*vec2(.2,.12)*wildS*(1.-run*.6)*(1.-ice*.7); }
        vec3 wall=vec3(0.); if(open_>.02 && dist<2200.){ // layers and cracks, laid along the face
          vec2 k=abs(sl)/(abs(sl.x)+abs(sl.y)+1e-4); k=smoothstep(.3,.7,k); float y=vW.y+(P.x+P.y)*.18; vec2 u=vec2(P.y,P.x); float q=exp(-dist/650.);
          vec3 a=texture2D(uNoise,vec2(u.x,y*1.7)/61.).rgb*k.x+texture2D(uNoise,vec2(u.y,y*1.7)/61.+.4).rgb*k.y, b=texture2D(uNoise,vec2(u.x,y*1.4)/12.7).rgb*k.x+texture2D(uNoise,vec2(u.y,y*1.4)/12.7+.2).rgb*k.y;
          wall=(a-.5)*1.5+(b-.5)*1.5*q; float cr=(1.-smoothstep(0.,.07,abs(a.g-.5)))*.5+(1.-smoothstep(0.,.06,abs(b.g-.5)))*.5*q; wall.b-=cr*.45; if(near1>.02){ vec3 d=texture2D(uNoise,vec2(u.x,y*1.2)/2.9).rgb*k.x+texture2D(uNoise,vec2(u.y,y*1.2)/2.9+.3).rgb*k.y, f=texture2D(uNoise,vec2(u.x,y)/.71).rgb*k.x+texture2D(uNoise,vec2(u.y,y)/.71+.6).rgb*k.y; wall+=((d-.5)*1.5+(f-.5)*1.1)*near1; } sl+=wall.rg*mix(bare*.35,1.3,rock); wall*=rock; }
        sl+=.55*((n2.rg-.5)*mix(.16,.02,piste)*(1.+rock*2.5)+(texture2D(uNoise,vec2(P.x*.9+P.y*.45,P.y*.9-P.x*.45)*vec2(1./26.,1./7.)).rg-.5)*.13*near2*(1.-piste)+(n3.rg-.5)*mix(.2,.03,piste)*near2*(1.+rock*3.)+(n4.rg-.5)*.22*near1*(1.-piste*.7));
        sl=mix(sl,sh.rg+(sl-sh.rg)*.35,ice); float loose=near1*(1.-piste)*(1.-open_)*(1.-road)*(1.-powder*.75)*(1.-ice); if(loose>.04){ // snow the west wind has combed
          vec2 w=vec2(P.x*.88+P.y*.47,P.y*.88-P.x*.47); vec4 c=texture2D(uNoise,vec2(w.x/6.5,w.y/21.)), d=texture2D(uNoise,vec2(w.x/1.9,w.y/5.3)); float patch_=smoothstep(.4,.62,n2.b); sl+=((c.rg-.5)*vec2(.6,.2)+(d.rg-.5)*vec2(.36,.12))*loose*patch_; }
        vec2 dr=texture2D(uDirs,uvI).rg*2.-1.; float cord=0.;
        if(piste>.01 && dist<90.){ vec2 a=normalize(dr+1e-4), c=vec2(-a.y,a.x); float q=dot(P,c); cord=sin(q*19.)*piste*smoothstep(90.,15.,dist)*(1.-smoothstep(.35,1.1,fwidth(q)*6.))*(1.-ice*.9); sl+=c*cord*.16; }
        float dent=0., lump=0.; if(dist<110. && gRock<.9){ float near=smoothstep(110.,30.,dist)*(1.-gRock)*(1.-road)*(1.-ice*.85), lod=log2(max(1.,dist*.1)); // tracks, footprints and wind-packed crust
          vec2 A=vec2(P.x*.94+P.y*.34,P.y*.94-P.x*.34); float w1=smoothstep(.42,.6,n1.g+n2.r*.3-.1)*near, w2=smoothstep(.5,.62,n2.g)*near; vec3 t1=w1>.02?textureLod(uTracks,A/34.,lod).rgb:vec3(.5,.5,0.), t2=w2>.02?textureLod(uTracks,vec2(A.x*.8-A.y*.6,A.x*.6+A.y*.8)/47.+.37,lod).rgb:vec3(.5,.5,0.); vec2 q1=(t1.rg-.5)*w1, q2=(t2.rg-.5)*w2; q1=vec2(q1.x*.94-q1.y*.34,q1.x*.34+q1.y*.94); sl+=(q1+q2)*1.5; dent=t1.b*w1+t2.b*w2;
          float walk=smoothstep(125.,60.,distance(P,uBase+vec2(-12.,42.)))*(1.-piste*.75)*near; if(walk>.01){ vec3 f=textureLod(uFeet,P/17.,log2(max(1.,dist*.2))).rgb; sl+=(f.rg-.5)*1.7*walk; dent+=f.b*walk*.9; }
 }
        sl*=1.+.3*smoothstep(150.,2000.,dist)*(1.-open_); vec3 wn=normalize(vec3(-sl.x,1.,-sl.y)); gN=wn; normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
        vec3 snow=mix(vec3(.9,.93,.97)*(.9+.1*n2.r),vec3(.985,.985,.98),piste)+cord*.025; float rim=mask.r*(1.-mask.r)*4.; snow*=1.-.1*rim*(1.-near1); snow*=mix(vec3(.93,.94,.96),mix(vec3(.62,.72,.88),vec3(1.03,1.02,1.),smoothstep(-1.,1.,hump)),(1.-piste*.6)*.85)*.86; snow=mix(snow,snow*vec3(.7,.8,.95),min(dent,1.)*.6)*(1.+lump*.05); if(ice>.01){ float vein=1.-smoothstep(0.,.05,abs(n4.b-.5)); vec3 glass=mix(vec3(.27,.46,.6),vec3(.56,.72,.8),smoothstep(.3,.7,mix(n5.b*.45+n3.a*.35+n4.a*.2,.35+n1.g*.3,uForce.y*(1.-exp(-dist/350.))))); glass+=vein*.12*near1; snow=mix(snow,glass,ice*mix(.5,.9,exp(-dist/500.))); } 
        vec3 soil=texture2D(uGroundCol,P/${WORLD_SIZE}.+.5).rgb; soil*=soil; float lum=dot(soil,vec3(.3,.5,.2)); soil=mix(vec3(lum),soil,1.4)*vec3(1.1,1.,.86);
        vec3 stone=soil*(.75+.9*(n3.b*.4+n2.r*.6)+wall.b*.9), grass=soil*mix(vec3(.95,.82,.55),vec3(1.5,1.28,.88),n2.b*.6+n3.a*.4)*(1.+(texture2D(uNoise,P/.83).r-.5+n4.b-.5)*1.3*near1);
        vec3 col=mix(snow,grass,bare*.85); col=mix(col,stone,rock*.96); col=mix(col,snow,open_*smoothstep(.5,.68,n3.a*.55+n2.a*.45-wall.g*.3)*.6*(1.-near1*.3));
        vec3 forest=mix(vec3(.05,.07,.06),vec3(.19,.17,.15),n2.r*.7+n3.g*.4); col=mix(col,forest,wood*smoothstep(.3,.6,n3.a*.6+n2.a*.55)*.85);
        col=mix(col,mix(vec3(.2,.2,.215),vec3(.62,.64,.67),smoothstep(.5,.75,n3.r)*.22),road*.92);
        float lv=texture2D(uDirs,uvI).b; vec3 mark=lv<.27?vec3(.1,.55,.28):lv<.5?vec3(.07,.3,.8):lv<.75?vec3(.85,.09,.07):vec3(.05,.055,.07); float line=smoothstep(.2,.42,mask.r)*(1.-smoothstep(.55,.78,mask.r)); col=mix(col,mark,line*.75*smoothstep(50.,220.,dist)*(1.-smoothstep(3500.,7000.,dist)));
        diffuseColor.rgb=col;`)
        .replace('#include <opaque_fragment>', `
        float glit=0.; if(dist<38.){ vec2 c=floor(P*34.); float r=h21(c); vec3 v=normalize(cameraPosition-vW); glit=step(.9935,r)*pow(max(0.,sin(dot(v,vec3(37.,51.,29.))*9.+r*900.)),18.)*smoothstep(38.,4.,dist)*(1.-gRock); }
        glit*=(1.-gIce)*(.6+.8*texture2D(uSnow,P/${INNER_SIZE}.+.5).r); outgoingLight+=uSunCol*glit*2.6*landShade(P);
        if(gIce>.02){ vec3 v=normalize(cameraPosition-vW); float s=max(0.,dot(reflect(-v,gN),uSun)), fr=pow(1.-max(0.,dot(v,gN)),4.); outgoingLight+=gIce*(uSunCol*(pow(s,60.)*1.1+pow(s,9.)*.12)*landShade(P)+uHaze*fr*.35); }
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
