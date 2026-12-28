import * as THREE from 'three';
import { attrMaterial, instanced } from './attr.js';
import { sedan, suv, van, bus, heliBody, heliRotor, barrier } from './models.js';
import { PALETTE } from './themes.js';
import { ROOFMARK } from '../logo.js';

// Body styles. Two-cell vehicles alternate between a sedan and an SUV.
export const ROOF = { sedan: .642, suv: .762, van: .928, bus: 1.03 };
const DECAL_Z = { sedan: .06, suv: .3, van: -.15, bus: -.55 };
export const LEN = { 2: 1.84, 3: 2.84, 4: 3.84 };
export const styleOf = (v) => (v.air ? 'heli' : v.l === 4 ? 'bus' : v.l === 3 ? 'van' : v.id % 5 < 3 ? 'sedan' : 'suv');
export const FINISHES = [ // cosmetic only: [rough, metal, pearl, two-tone, underglow]
  { id: 'gloss', name: 'Showroom gloss', price: 0, v: [.3, .3, 0, 0, 0] }, { id: 'metal', name: 'Metallic', price: 150, v: [.2, .85, .15, 0, 0] }, { id: 'satin', name: 'Satin', price: 220, v: [.62, .55, 0, 0, 0] },
  { id: 'duo', name: 'White roof', price: 320, v: [.3, .3, 0, 1, 0] }, { id: 'pearl', name: 'Pearl', price: 450, v: [.22, .5, 1, 0, 0] }, { id: 'glow', name: 'Underglow', price: 700, v: [.24, .5, .3, 0, 1] },
];

function atlas() {
  const S = 128, N = 8, c = document.createElement('canvas'); c.width = c.height = S * N; const x = c.getContext('2d');
  const cell = (i, f) => { x.save(); x.translate((i % N) * S + S / 2, ((i / N) | 0) * S + S / 2); x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = x.lineCap = 'round'; f(); x.restore(); };
  const mark = new Path2D(ROOFMARK), arrow = (k) => { x.save(); x.scale(k * 2.2, k * 2.2); x.lineWidth = 2.6; x.lineJoin = 'miter'; x.stroke(mark); x.fill(mark); x.restore(); }; // our mark: arrow and house in one
  cell(0, () => arrow(1));
  const T = Math.PI * 2, poly = (n, r, a = -Math.PI / 2, r2) => { x.beginPath(); const m = r2 ? n * 2 : n; for (let i = 0; i < m; i++) { const q = r2 && i & 1 ? r2 : r; x.lineTo(Math.cos(a + i * T / m) * q, Math.sin(a + i * T / m) * q); } x.closePath(); x.fill(); };
  SHAPES.forEach((_, i) => cell(1 + i, () => { x.save(); x.translate(0, -28); x.scale(1, .62); arrow(.8); x.restore(); x.translate(0, 34); drawShape(x, i, 25, poly); }));
  // U-turn vehicles: the way it faces now, and a small arrow for where it will face next
  const uturn = (shape) => { x.fillStyle = '#0b1026'; x.beginPath(); x.roundRect(-60, -60, 120, 120, 26); x.fill(); x.fillStyle = x.strokeStyle = '#fff'; x.save(); x.translate(-19, 0); x.scale(.82, 1); arrow(.88); x.restore(); if (shape >= 0) { x.save(); x.translate(36, -34); drawShape(x, shape, 17, poly); x.restore(); } x.fillStyle = '#ffb31a'; const t = shape >= 0 ? -8 : -44; x.fillRect(29, t, 14, 26 - t); x.beginPath(); x.moveTo(15, 20); x.lineTo(57, 20); x.lineTo(36, 48); x.fill(); };
  cell(10, () => uturn(-1)); SHAPES.forEach((_, i) => cell(42 + i, () => uturn(i)));
  x.textAlign = 'center'; x.textBaseline = 'middle';
  cell(9, () => { x.font = '900 118px "Overpass Variable", sans-serif'; x.fillText('?', 0, 8); });
  for (let i = 1; i <= 9; i++) cell(15 + i, () => { x.lineWidth = 9; x.beginPath(); x.arc(0, -22, 18, Math.PI, 0); x.stroke(); x.beginPath(); x.roundRect(-38, -20, 76, 70, 12); x.fill(); x.globalCompositeOperation = 'destination-out'; x.font = '900 62px "Overpass Variable", sans-serif'; x.fillText(i, 0, 20); });
  for (let i = 0; i <= 9; i++) cell(32 + i, () => { x.font = '900 112px "Overpass Variable", sans-serif'; x.fillText(i, 0, 8); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.flipY = false; return t;
}
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'diamond', 'hex', 'heart', 'cross'];
export function drawShape(x, i, r, poly) {
  if (i === 0) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); } else if (i === 1) x.fillRect(-r * .85, -r * .85, r * 1.7, r * 1.7);
  else if (i === 2) poly(3, r * 1.2); else if (i === 3) poly(5, r * 1.25, -Math.PI / 2, r * .55); else if (i === 4) poly(4, r * 1.2); else if (i === 5) poly(6, r * 1.05);
  else if (i === 6) { x.beginPath(); x.moveTo(0, r); x.bezierCurveTo(-r * 2, -r * .4, -r * .7, -r * 1.5, 0, -r * .5); x.bezierCurveTo(r * .7, -r * 1.5, r * 2, -r * .4, 0, r); x.fill(); } else { x.fillRect(-r, -r * .36, r * 2, r * .72); x.fillRect(-r * .36, -r, r * .72, r * 2); }
}

const MAX = 48, tmpC = new THREE.Color(), A = new THREE.Vector3(), B = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
export class Vehicles {
  constructor() {
    this.fin = { value: new THREE.Vector4(.3, .3, 0, 0) }; this.glow = 0;
    const mat = attrMaterial({ coat: 1, head: 'varying float vTop;', vertex: 'vTop = smoothstep(.55,.57,position.y)*step(.5,normal.y);', fragHead: 'varying float vTop; uniform vec4 uFin;', uniforms: { uFin: this.fin },
      color: 'if(vMat.x>.5){ diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86), vTop*uFin.w); }', rough: 'if(vMat.x>.5) roughnessFactor = uFin.x;', metal: 'if(vMat.x>.5) metalnessFactor = uFin.y;',
      extra: 'if(vMat.x>.5){ float fr = pow(1.-saturate(dot(normalize(vViewPosition), normal)),2.); totalEmissiveRadiance += uFin.z*fr*(.5+.5*cos(6.283*(fr*1.2+vec3(0.,.33,.67))))*.2; }' });
    this.mat = mat;
    this.m = { sedan: instanced(sedan(), mat, MAX, { far: .26, near: .115 }), suv: instanced(suv(), mat, MAX, { far: .26, near: .115 }), van: instanced(van(), mat, MAX, { far: .26, near: .115 }), bus: instanced(bus(), mat, MAX, { far: .26, near: .115 }), heli: instanced(heliBody(), mat, 12), rotor: instanced(heliRotor(), mat, 12), barrier: instanced(barrier(), mat, 8) };
    const cable = new THREE.CylinderGeometry(.012, .012, 1, 5); cable.translate(0, .5, 0); this.cable = new THREE.InstancedMesh(cable, new THREE.MeshStandardMaterial({ color: '#15171c', roughness: .6 }), 20); this.cable.frustumCulled = false; this.cable.castShadow = true;
    const disc = new THREE.CircleGeometry(.84, 28); disc.rotateX(-Math.PI / 2); this.disc = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: '#aab4c8', transparent: true, opacity: .13, depthWrite: false }), 12); this.disc.frustumCulled = false; this.disc.renderOrder = 3;
    // soft contact shadow under every vehicle; doubles as underglow
    const bq = new THREE.PlaneGeometry(1, 1); bq.rotateX(-Math.PI / 2); this.bc = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2 * 4), 4); bq.setAttribute('bc', this.bc);
    this.blob = new THREE.InstancedMesh(bq, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec4 bc; varying vec2 q; varying vec4 c; void main(){ q = position.xz*2.; c = bc; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; varying vec4 c; void main(){ vec2 a = abs(q); float s = smoothstep(1.,.45,a.x)*smoothstep(1.,.72,a.y); gl_FragColor = vec4(c.rgb*s*s, c.a*s); }' }), MAX * 2); this.blob.frustumCulled = false; this.blob.layers.set(1); this.blob.renderOrder = 1;
    const q = new THREE.PlaneGeometry(.6, .6); q.rotateX(-Math.PI / 2);
    this.uvA = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); q.setAttribute('iCell', this.uvA);
    const dm = new THREE.MeshBasicMaterial({ map: atlas(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); dm.color.setScalar(1.25);
    dm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 iCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(uv.x,1.-uv.y)*.96+.02+iCell)/8.;'); };
    this.decal = new THREE.InstancedMesh(q, dm, MAX); this.decal.frustumCulled = false; this.decal.renderOrder = 2;
    this.group = new THREE.Group(); this.group.add(...Object.values(this.m), this.decal, this.blob, this.cable, this.disc);
    this.colors = PALETTE.map((p) => new THREE.Color(p.c)); this.grey = new THREE.Color('#3a3f4c'); this.orange = new THREE.Color('#ff8a00');
    this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.d = new THREE.Object3D();
  }
  finish(id) { const f = FINISHES.find((k) => k.id === id) || FINISHES[0]; this.fin.value.set(...f.v.slice(0, 4)); this.glow = f.v[4]; }
  /** list of vehicle views; cargo = lifting helicopters {x,y,z,rot,pitch,roll,s,spin,hook:[x,y,z],to:[[x,y,z]..]} */
  update(list, assist, cargo = [], blocks = []) {
    const n = {}, o = this.o, d = this.d; let k = 0, b = 0, cb = 0, dc = 0; for (const s in this.m) n[s] = 0;
    const put = (s, col, hi) => { const m = this.m[s], i = n[s]; if (i >= m.tint.count) return; n[s]++; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.tint.setXYZW(i, col.r, col.g, col.b, hi); };
    const rotor = (x, y, z, rot, s, spin, sp) => { d.position.set(0, 1.12, 0); d.rotation.set(0, spin, 0); d.updateMatrix(); d.matrix.premultiply(o.matrix); const m = this.m.rotor; m.setMatrixAt(n.rotor, d.matrix); m.tint.setXYZW(n.rotor++, 1, 1, 1, 0); if (sp > .5) this.disc.setMatrixAt(dc++, d.matrix); };
    const blob = (x, z, rot, w, l, y, c, a, g) => { d.position.set(x, y, z); d.rotation.set(0, rot, 0); d.scale.set(w, 1, l); d.updateMatrix(); d.scale.setScalar(1); this.blob.setMatrixAt(b, d.matrix); if (g) this.bc.setXYZW(b++, c.r * g, c.g * g, c.b * g, 0); else this.bc.setXYZW(b++, 0, 0, 0, a); };
    for (const v of list) {
      if (!v.visible) continue; const st = v.style;
      o.position.set(v.x, v.y, v.z); o.rotation.set(v.pitch, v.rot, v.roll); o.scale.set(v.sx, v.sy, v.sx); tmpC.copy(v.hidden ? this.grey : this.colors[v.c]); if (v.lock) tmpC.lerp(this.grey, .45); put(st, tmpC, v.hidden || v.lock ? -1 : v.hi || 0);
      const hgt = Math.max(0, 1 - v.y / 2.4), L = v.air ? 1.5 : LEN[v.l] + .3; if (hgt > 0) { blob(v.x, v.z, v.rot, v.air ? .95 : 1.16, L, .012, tmpC, .78 * hgt, 0); if (this.glow && !v.hidden && !v.air) blob(v.x, v.z, v.rot, 1.75, L + .55, .016, tmpC, 0, 1.1 * hgt); }
      if (v.air) { rotor(v.x, v.y, v.z, v.rot, 1, v.spin || 0, v.sp || 0); if (!v.lock && !v.hidden && !assist) continue; }
      const cell = v.lock ? 15 + v.lock : v.hidden ? 9 : v.flip && v.st === 'lot' ? (assist ? 42 + v.c : 10) : assist ? 1 + v.c : 0;
      d.position.set(0, v.air ? .93 : ROOF[st] + .012, v.air ? .12 : DECAL_Z[st]); d.rotation.set(0, v.lock || v.hidden ? -v.rot : 0, 0); d.scale.setScalar(v.air ? .5 : v.l === 2 ? .92 : 1.3); d.updateMatrix(); d.scale.setScalar(1); d.matrix.premultiply(o.matrix);
      this.decal.setMatrixAt(k, d.matrix); this.uvA.setXY(k, cell & 7, cell >> 3); k++;
    }
    for (const c of cargo) {
      o.position.set(c.x, c.y, c.z); o.rotation.set(c.pitch, c.rot, c.roll); o.scale.setScalar(c.s); put('heli', this.orange, 0); rotor(c.x, c.y, c.z, c.rot, c.s, c.spin, 1);
      const line = (p, q) => { A.set(...p); B.set(...q).sub(A); const l = B.length(); if (l < .02) return; d.position.copy(A); d.quaternion.setFromUnitVectors(UPV, B.divideScalar(l)); d.scale.set(1, l, 1); d.updateMatrix(); d.scale.setScalar(1); d.quaternion.identity(); this.cable.setMatrixAt(cb++, d.matrix); };
      line(c.hook, [c.x, c.y + .2 * c.s, c.z]); for (const p of c.to) line(p, c.hook);
    }
    for (const q of blocks) { o.position.set(q.x, q.y, q.z); o.rotation.set(0, q.rot, 0); o.scale.setScalar(1); put('barrier', this.orange, 0); }
    for (const s in this.m) { const m = this.m[s]; m.count = n[s]; m.instanceMatrix.needsUpdate = true; m.tint.needsUpdate = true; }
    this.extra?.forEach((e) => { d.position.set(e.x, e.y, e.z); d.rotation.set(0, 0, 0); d.updateMatrix(); this.decal.setMatrixAt(k, d.matrix); this.uvA.setXY(k, e.n & 7, 4 + (e.n >> 3)); k++; });
    this.decal.count = k; this.decal.instanceMatrix.needsUpdate = true; this.uvA.needsUpdate = true; this.blob.count = b; this.blob.instanceMatrix.needsUpdate = true; this.bc.needsUpdate = true; this.cable.count = cb; this.cable.instanceMatrix.needsUpdate = true; this.disc.count = dc; this.disc.instanceMatrix.needsUpdate = true;
  }
}
