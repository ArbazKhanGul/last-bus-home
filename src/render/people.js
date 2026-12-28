import * as THREE from 'three';
import { part, at, rbox as rboxHi, box, cyl, merge, attrMaterial, instanced } from './attr.js';
import { PALETTE } from './themes.js';

// One mesh holds every body part and outfit option. The vertex shader poses hips, knees,
// shoulders and elbows, and folds away the hair, hats and bags a given person is not wearing.
// aLimb = (joint, upper pivot y, lower pivot y or 0, outfit slot). Faces -Z, 0.68 tall.
const tag = (g, k = 0, y1 = 0, y2 = 0, slot = 0) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([k, y1, y2, slot], i * 4); g.setAttribute('aLimb', new THREE.BufferAttribute(a, 4)); return g; };
let Q = 1; const seg = (n, m = 5) => Math.max(m, Math.round(n * Q)); // Q < 1 builds the lighter crowd model
const rbox = (w, h, d, r, s) => (Q < 1 ? box(w, h, d) : rboxHi(w, h, d, r, s));
const lathe = (pts, s = 10) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg(s, 6));
const sph = (r, a = 8, b = 6) => new THREE.SphereGeometry(r, seg(a), seg(b, 3));
const tube = (r1, r2, y1, y2, s = 7) => new THREE.CylinderGeometry(r1, r2, y1 - y2, seg(s), 1, Q < 1).translate(0, (y1 + y2) / 2, 0);
function body(kit) {
  const COAT = { paint: 1, rough: .75 }, SKIN = { paint: 2, rough: .55 }, HAIR = { paint: 3, rough: .6 }, LEG = { paint: 4, rough: .85 }, SHOE = { color: '#e9e6df', rough: .55 }, DARK = { color: '#16181f', rough: .7 }, BAG = { color: '#5a3a22', rough: .6 };
  const p = [], add = (g, m, ...t) => p.push(tag(part(g, m), ...t));
  const hd = (g) => g.translate(0, -.632, 0).scale(.88, .9, .88).translate(0, .655, 0), WH = { color: '#f7f8f5', rough: .7 }, sd = (f) => [-1, 1].forEach(f);
  // torso, yoke, hips, neck
  add(lathe([[0, .33], [.058, .332], [.062, .36], [.055, .425], [.063, .49], [.067, .528], [.054, .56], [.026, .58], [0, .582]], 14).scale(1, 1, .67), COAT);
  sd((s) => add(at(sph(.03, 8, 6).scale(1.25, .85, .95), s * .058, .54, .002), COAT)); add(lathe([[0, .296], [.05, .3], [.0595, .322], [.057, .345], [0, .347]], 12).scale(1, 1, .68), LEG);
  add(at(rbox(.006, .2, .005, .002), 0, .455, -.0395, -.07), { color: '#d9dce2', metal: .8, rough: .3 }); add(lathe([[.036, .558], [.033, .588], [.027, .592]], 10).scale(1, 1, .9), COAT); add(tube(.0195, .023, .618, .565, 8), SKIN);
  // head: skull, jaw, nose, ears, eyes, brows, mouth
  add(at(lathe([[0, .597], [.015, .5985], [.026, .609], [.0325, .627], [.0375, .65], [.039, .668], [.0355, .688], [.024, .704], [0, .711]], 12).scale(1, 1, 1.13), 0, 0, 0), SKIN); add(at(new THREE.ConeGeometry(.0085, .024, 5), 0, .653, -.0455, -.35), SKIN);
  sd((s) => { add(at(sph(.0062, 6, 4).scale(1.2, .75, .5), s * .0155, .6635, -.0405), WH); add(at(sph(.0036, 5, 4), s * .0155, .6635, -.0432), DARK); add(at(rbox(.017, .0035, .004, .001), s * .0165, .6735, -.0415, 0, 0, -s * .12), HAIR); add(at(sph(.0095, 5, 4).scale(.45, 1, .75), s * .0395, .654, .003), SKIN); });
  add(at(rbox(.018, .0045, .004, .001), 0, .632, -.0405), { color: '#8a3f38', rough: .5 });
  add(hd(at(new THREE.SphereGeometry(.0545, seg(12, 7), seg(6, 3), 0, 6.3, 0, 1.5).scale(.95, 1.12, 1.05), 0, .637, .006, .34)), HAIR, 0, 0, 0, 1);
  add(hd(at(new THREE.SphereGeometry(.057, seg(12, 7), seg(6, 3), 0, 6.3, 0, 1.5).scale(.98, 1.12, 1.05), 0, .637, .008, .36)), HAIR, 0, 0, 0, 2); add(at(rbox(.074, .125, .036, .017, 2), 0, .604, .033), HAIR, 0, 0, 0, 2);
  add(hd(at(new THREE.SphereGeometry(.0585, seg(14, 7), seg(6, 3), 0, 6.3, 0, 1.45).scale(.98, 1.05, 1.05), 0, .655, .002, .06)), COAT, 0, 0, 0, 3); add(hd(at(cyl(.043, .046, .007, 12).scale(1, 1, .9), 0, .659, -.05, -.16)), COAT, 0, 0, 0, 3); // cap
  add(hd(at(new THREE.SphereGeometry(.06, seg(14, 7), seg(6, 3), 0, 6.3, 0, 1.45).scale(.98, 1.18, 1.04), 0, .652, .004, .12)), COAT, 0, 0, 0, 4); // beanie
  add(at(rbox(.092, .14, .05, .022, 2), 0, .46, .068), DARK, 0, 0, 0, 5); add(at(rbox(.066, .052, .018, .008), 0, .43, .098), { color: '#3a3f4e' }, 0, 0, 0, 5); sd((s) => add(at(rbox(.011, .15, .008, .003), s * .04, .485, -.045), DARK, 0, 0, 0, 5));
  add(at(rbox(.036, .07, .085, .013), .098, .335, .012), BAG, 0, 0, 0, 6); add(at(rbox(.005, .25, .007, .002), .022, .465, -.048, 0, 0, .5), BAG, 0, 0, 0, 6);
  add(lathe([[.077, .2], [.079, .21], [.07, .27], [.063, .36]], 14).scale(1, 1, .75), COAT, 0, 0, 0, 7); // long coat
  sd((s) => {
    const k = s < 0 ? 1 : 2, x = s * .0305;
    add(at(tube(.0335, .0235, .345, .188, 9), x), LEG, k, .335, 0); add(at(tube(.0245, .0165, .198, .036, 8), x), LEG, k, .335, .192); add(at(rbox(.034, .028, .062, .012), x, .024, -.004), SHOE, k, .335, .192); add(at(sph(.018, 8, 5).scale(.95, .72, 1.5), x, .018, -.036), SHOE, k, .335, .192); add(at(rbox(.029, .008, .082, .003), x, .005, -.017), DARK, k, .335, .192);
    const ax = s * .081; add(at(sph(.0245, 8, 6), ax * .97, .538), COAT, k + 2, .542, 0); add(at(tube(.0225, .0185, .54, .432, 8), ax), COAT, k + 2, .542, 0); add(at(tube(.0188, .0145, .44, .335, 8), ax), COAT, k + 2, .542, .437);
    add(at(sph(.0155, 7, 5).scale(.62, 1.45, .95), ax, .316), SKIN, k + 2, .542, .437); add(at(sph(.0065, 5, 4).scale(.8, 1.9, .8), ax - s * .004, .32, -.014, .3), SKIN, k + 2, .542, .437);
  });
  add(at(rbox(.026, .046, .005, .002), .081, .298, -.018, .5), { color: '#0a0c12', glow: '#9ec4ff', glowK: 1.4 }, 4, .542, .437, 8); // phone
  const HV = { color: '#fff7b0', rough: .4, glow: '#e8ff70', glowK: .35 }, on = (g, m) => add(g, m, 0, 0, 0, 9);
  if (kit === 'worker') { on(hd(at(new THREE.SphereGeometry(.062, seg(14, 7), seg(6, 3), 0, 6.3, 0, 1.45).scale(.98, 1.08, 1.1), 0, .655, 0)), COAT); on(hd(at(cyl(.071, .073, .009, 16).scale(1, 1, 1.12), 0, .661, -.008)), COAT); on(hd(at(new THREE.TorusGeometry(.0655, .0065, 5, 12, 2.7).rotateZ(.22).rotateY(Math.PI / 2).scale(1, 1.02, 1.05), 0, .655, 0)), WH); for (const [y, r] of [[.385, .0615], [.46, .061]]) on(lathe([[r, y], [r + .001, y + .017]], 14).scale(1, 1, .7), HV); sd((s) => on(at(rbox(.014, .15, .007, .003), s * .034, .475, -.0395, -.07), HV)); }
  if (kit === 'medic') { on(hd(at(new THREE.SphereGeometry(.0585, seg(14, 7), seg(6, 3), 0, 6.3, 0, 1.4).scale(.98, 1.1, 1.04), 0, .652, .004)), COAT); on(new THREE.LatheGeometry([[.076, .2], [.0745, .24], [.0665, .32], [.0585, .425], [.0665, .49], [.0705, .528], [.058, .561]].map((q) => new THREE.Vector2(...q)), 14, Math.PI + .38, Math.PI * 2 - .76).scale(1, 1, .7), WH); sd((s) => on(at(cyl(.003, .003, .1, 5), s * .014, .51, -.0475, -.07, 0, s * .2), DARK)); on(at(cyl(.011, .011, .007, 9), 0, .46, -.045, Math.PI / 2), { color: '#dfe3ea', metal: 1, rough: .2 }); }
  if (kit === 'grad') { on(hd(at(cyl(.052, .056, .035, 14), 0, .686, .004)), DARK); on(hd(at(rbox(.145, .009, .145, .003).rotateY(.78), 0, .708, .004)), DARK); on(hd(at(cyl(.004, .004, .07, 5), .08, .674, -.02)), { color: '#ffc93a' }); on(lathe([[.092, .15], [.093, .16], [.078, .26], [.063, .36]], 14).scale(1, 1, .78), COAT); }
  if (kit === 'winter') { on(hd(at(new THREE.SphereGeometry(.06, seg(14, 7), seg(6, 3), 0, 6.3, 0, 1.45).scale(.98, 1.18, 1.04), 0, .652, .004, .12)), COAT); on(hd(at(new THREE.TorusGeometry(.055, .011, 6, 16), 0, .657, .002, Math.PI / 2 - .12)), WH); on(hd(at(sph(.02, 7, 5), 0, .73, .012)), WH); on(at(new THREE.TorusGeometry(.03, .015, 6, 14), 0, .592, 0, Math.PI / 2), WH); on(at(rbox(.026, .12, .012, .005), .02, .515, -.047, -.05), WH); }
  if (kit === 'beach') { on(hd(at(cyl(.1, .106, .007, 18), 0, .67, 0, -.06)), { color: '#ecd08c', rough: .95 }); on(hd(at(new THREE.SphereGeometry(.058, seg(14, 7), seg(6, 3), 0, 6.3, 0, 1.5), 0, .666, 0)), { color: '#ecd08c', rough: .95 }); on(hd(at(cyl(.0595, .0595, .018, 14), 0, .68, 0)), COAT); }
  if (kit === 'travel') { on(at(rbox(.066, .15, .1, .014), .135, .105, .035), COAT); on(at(rbox(.005, .15, .045, .002), .125, .24, .035), DARK); for (const z of [0, .07]) on(at(cyl(.013, .013, .018, 7), .135, .014, z, 0, 0, Math.PI / 2), DARK); }
  if (kit === 'school') { on(at(rbox(.092, .14, .05, .022, 2), 0, .46, .068), COAT); on(at(rbox(.068, .05, .018, .008), 0, .43, .098), WH); sd((s) => on(at(rbox(.011, .15, .008, .003), s * .04, .485, -.045), WH)); }
  const drop = { worker: [3, 4, 5, 7], medic: [3, 4, 5, 6, 7], grad: [3, 4, 5, 6, 7], winter: [3, 4], beach: [3, 4, 5], travel: [6, 7], school: [4, 5, 6, 7] }[kit] || [];
  const size = (g) => { g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()).length(); };
  return merge(p.filter((g) => (Q === 1 || size(g) > .055) && !drop.includes(g.attributes.aLimb.getW(0))));
}
function umbrella() {
  const rib = new THREE.ConeGeometry(.29, .13, 8, 2, true), q = rib.attributes.position; for (let i = 0; i < q.count; i++) { const r = Math.hypot(q.getX(i), q.getZ(i)); q.setY(i, .065 - r * r * 1.7); } rib.computeVertexNormals();
  return merge([part(at(rib.toNonIndexed(), .05, .78, -.03), { paint: 1, rough: .3 }), part(at(cyl(.005, .005, .46, 5), .05, .6, -.03), { color: '#ccc', metal: 1, rough: .3 }), part(at(cyl(.003, .008, .05, 5), .05, .865, -.03), { color: '#eee' })]);
}
const HEADER = 'attribute vec4 aLimb; attribute vec4 iAnim; mat2 rt(float a){ float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }';
const POSE = `float ph = iAnim.x, wk = iAnim.y, lk = iAnim.w; int slot = int(aLimb.w+.5), id = int(lk+.5); bool lng = id%3==1; int hat = id%5; bool phone = id%4==2;
  bool show = slot==0 || (slot==1&&!lng) || (slot==2&&lng) || (slot==3&&(hat==0||hat==3)) || (slot==4&&(hat==1||hat==4)) || (slot==5&&id%2==0) || (slot==6&&id%2==1) || (slot==7&&id%6==1) || slot==9 || (slot==8&&phone&&wk<.3&&iAnim.z<.1);
  if(!show) transformed = vec3(0.,.4,0.);
  int jt = int(aLimb.x+.5); float side = (jt==1||jt==4) ? 1. : -1.;
  if(jt>0){ float a, b; float sw = sin(ph)*side;
    if(jt<3){ a = sw*.62*wk; b = -(.12+.85*max(0.,cos(ph)*side))*wk; }
    else { a = -sw*.6*wk; b = (.18+.55*wk+.25*max(0.,-sw)*wk); if(phone && jt==4){ float q = (1.-smoothstep(0.,.4,wk)); a = mix(a,.35,q); b = mix(b,1.75,q); } a += iAnim.z*2.75; b = mix(b,.25,iAnim.z); if(wk<.3 && jt==3) a += .05*sin(ph*.7); }
    if(aLimb.z>0.){ transformed.yz = rt(b)*(transformed.yz-vec2(aLimb.z,0.))+vec2(aLimb.z,0.); objectNormal.yz = rt(b)*objectNormal.yz; }
    transformed.yz = rt(a)*(transformed.yz-vec2(aLimb.y,0.))+vec2(aLimb.y,0.); objectNormal.yz = rt(a)*objectNormal.yz; }
  float up = clamp(transformed.y*2.,0.,1.); transformed.x += sin(ph*.55)*.012*up*(1.-wk); transformed.z -= transformed.y*.09*wk; transformed.y += (abs(cos(ph))*.022-.008)*wk + sin(ph*1.3)*.002*(1.-wk)*up;
  float gx = .98+.16*fract(lk*.373); transformed *= vec3(gx, 1.+.12*fract(lk*.617), gx);`;
const SKINS = ['#e8b996', '#c98d63', '#945a36', '#5e3823', '#f0cbb0', '#b0744b'], HAIRS = ['#14100e', '#2c1a10', '#5e3719', '#b0803a', '#0d0d10', '#777a80'], LEGS = ['#232a3d', '#3a4256', '#1a1b20', '#6b6350', '#2f3f5e', '#4a3b33'];

export class People {
  constructor(max = 96) {
    this.max = max;
    const arr = (n, a) => `const vec3 ${n}[6]=vec3[6](${a.map((h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }).join(',')});`;
    // pose before the normal is transformed, so limbs are lit correctly
    const m = attrMaterial({ head: HEADER + arr('SK', SKINS) + arr('HR', HAIRS) + arr('LG', LEGS), vertex: `if(aMat.x>1.5){ int sk = int(iAnim.w+.5); vCol = aMat.x>3.5 ? LG[(sk*7+1)%6] : aMat.x>2.5 ? HR[(sk*5+2)%6] : SK[sk%6]; vMat.x = 0.; }` });
    const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n vec3 transformed = vec3(position); ${POSE}`).replace('#include <begin_vertex>', ''); };
    this.mesh = instanced(body(''), m, max, { far: 1, near: 1 });
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.mesh.geometry.setAttribute('iAnim', this.anim);
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEADER).replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 objectNormal = vec3(0.,1.,0.);\n' + POSE); };
    this.mesh.customDepthMaterial = dm; this._k = null; 
    this.umb = instanced(umbrella(), attrMaterial({}), max); this.umb.material.side = THREE.DoubleSide; this.umbrellas = false;
    const bq = new THREE.CircleGeometry(.13, 10); bq.rotateX(-Math.PI / 2); this.blob = new THREE.InstancedMesh(bq, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, vertexShader: 'varying vec2 q; void main(){ q = position.xz/.13; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; void main(){ float d = 1.-length(q); gl_FragColor = vec4(0.,0.,0.,d*.75); }' }), max); this.blob.frustumCulled = false; this.blob.layers.set(1);
    this.group = new THREE.Group(); this.group.add(this.mesh, this.umb, this.blob);
    this.colors = PALETTE.map((p) => new THREE.Color(p.c)); this.o = new THREE.Object3D(); this.kit('');
  }
  /** Dress everyone for the place: school, medic, worker, grad, winter, beach, travel, or plain clothes. */
  kit(k = '') {
    if (k === this._k) return; this._k = k; const wire = (q) => { Q = q; const g = body(k); Q = 1; g.setAttribute('iTint', this.mesh.tint); g.setAttribute('iAnim', this.anim); return g; };
    this.mesh.pair = ((this.kits ??= {})[k] ??= [wire(1), wire(.5)]); this.mesh.geometry = this.mesh.pair[1];
  }
  /** list of {x,y,z,rot,c,ph,walk,cheer,look,s} */
  update(list) {
    const n = Math.min(list.length, this.max), o = this.o; let u = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const p = list[i], c = p.col || this.colors[p.c];
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.rot, 0); o.scale.setScalar(p.s); o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix); this.mesh.tint.setXYZW(i, c.r, c.g, c.b, p.hi || 0); this.anim.setXYZW(i, p.ph, p.walk, p.cheer || 0, p.look);
      if (this.umbrellas && !p.jump) { this.umb.setMatrixAt(u, o.matrix); this.umb.tint.setXYZW(u, c.r, c.g, c.b, 0); u++; }
      if (!p.jump) { o.position.y = p.y + .006; o.rotation.set(0, 0, 0); o.updateMatrix(); this.blob.setMatrixAt(b++, o.matrix); }
    }
    this.mesh.count = n; this.umb.count = u; this.blob.count = b; this.blob.instanceMatrix.needsUpdate = true;
    for (const m of [this.mesh, this.umb]) { m.instanceMatrix.needsUpdate = true; m.tint.needsUpdate = true; } this.anim.needsUpdate = true;
  }
}
