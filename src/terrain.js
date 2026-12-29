// The ground: a quadtree of square patches that get coarser with distance and melt into each other (CDLOD).
import * as THREE from 'three';
import { land, heightAt, INNER_SIZE, WORLD_SIZE } from './land.js';
import { U, HEIGHT, weather } from './shade.js';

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
    const own = { uMask: { value: tex(land.maskCanvas) }, uDirs: { value: tex(land.dirCanvas, true) }, uEye: this.eye, uBase: { value: new THREE.Vector2(land.base.x, land.base.z) } };
    const mat = weather(new THREE.MeshLambertMaterial({ color: 0xffffff }), (s) => {
      Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 aNode; uniform vec3 uEye; ${HEIGHT}
        void main() {`).replace('#include <begin_vertex>', `
        vec2 p = aNode.xy + position.xz*aNode.z; float far_ = length(vec3(p.x-uEye.x, uEye.y, p.y-uEye.z)), k = smoothstep(.72,.98, far_/aNode.w);
        p -= fract(position.xz*${Q / 2}.)*${2 / Q}*aNode.z*k; vec3 transformed = vec3(p.x, landH(p), p.y);`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D uSlopeIn, uSlopeOut, uMask, uDirs; uniform vec2 uBase; float gRock; 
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
        float rock=smoothstep(.66,.82, steep+(n1.r-.5)*.5+(fc.z-.5)*.12+(n2.g-.5)*.12)*(1.-piste)*(1.-road);
        float bare=smoothstep(1700.,1500., vW.y+(n1.g-.5)*700.+(fc.z-.5)*260.)*(1.-piste);
        gRock=max(rock,bare); sl=mix(sl,fc.xy,cut*.8);
        sl+=.55*((n2.rg-.5)*mix(.16,.02,piste)*(1.+rock*2.5)+(texture2D(uNoise,vec2(P.x*.9+P.y*.45,P.y*.9-P.x*.45)*vec2(1./26.,1./7.)).rg-.5)*.13*near2*(1.-piste)+(n3.rg-.5)*mix(.2,.03,piste)*near2*(1.+rock*3.)+(n4.rg-.5)*.22*near1*(1.-piste*.7));
        vec2 dr=texture2D(uDirs,uvI).rg*2.-1.; float cord=0.;
        if(piste>.01 && dist<90.){ vec2 a=normalize(dr+1e-4), c=vec2(-a.y,a.x); float q=dot(P,c); cord=sin(q*19.)*piste*smoothstep(90.,15.,dist)*(1.-smoothstep(.35,1.1,fwidth(q)*6.)); sl+=c*cord*.16; }
        vec3 wn=normalize(vec3(-sl.x,1.,-sl.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
        vec3 snow=mix(vec3(.9,.93,.97)*(.9+.1*n2.r),vec3(.985,.985,.98),piste)+cord*.025; float rim=mask.r*(1.-mask.r)*4.; snow*=1.-.1*rim*(1.-near1);
        vec3 stone=mix(vec3(.17,.155,.15),vec3(.36,.33,.31),n3.b*.55+.45*texture2D(uNoise,vec2(vW.y/38.+n2.r*.25,(P.x+P.y)/700.)).r);
        vec3 grass=mix(vec3(.2,.165,.1),vec3(.33,.28,.18),n2.b); 
        vec3 col=mix(snow,grass,bare*.85); col=mix(col,stone,rock*.94);
        vec3 forest=mix(vec3(.05,.07,.06),vec3(.19,.17,.15),n2.r*.7+n3.g*.4); col=mix(col,forest,wood*smoothstep(.3,.6,n3.a*.6+n2.a*.55)*.85);
        col=mix(col,mix(vec3(.2,.2,.215),vec3(.62,.64,.67),smoothstep(.5,.75,n3.r)*.22),road*.92);
        col*=1.+(fc.z-.5)*.07*cut; float lv=texture2D(uDirs,uvI).b; vec3 mark=lv<.27?vec3(.1,.55,.28):lv<.5?vec3(.07,.3,.8):lv<.75?vec3(.85,.09,.07):vec3(.05,.055,.07); float line=smoothstep(.2,.42,mask.r)*(1.-smoothstep(.55,.78,mask.r)); col=mix(col,mark,line*.75*smoothstep(50.,220.,dist)*(1.-smoothstep(3500.,7000.,dist)));
        diffuseColor.rgb=col;`)
        .replace('#include <opaque_fragment>', `
        float glit=0.; if(dist<38.){ vec2 c=floor(P*34.); float r=h21(c); vec3 v=normalize(cameraPosition-vW); glit=step(.9935,r)*pow(max(0.,sin(dot(v,vec3(37.,51.,29.))*9.+r*900.)),18.)*smoothstep(38.,4.,dist)*(1.-gRock); }
        outgoingLight+=uSunCol*glit*1.6*landShade(P);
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
