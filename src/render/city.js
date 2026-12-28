import * as THREE from 'three';
import { part, at, rbox, box, cyl, merge, attrMaterial, instanced, place, lights } from './attr.js';
import { pbr } from './ground.js';
import { PLACES, landmark, prop } from './places.js';
import { rng } from '../core/rules.js';

/** All positions used by game and scenery, derived from the lot size. */
export function layout(P) {
  const HW = P.w / 2, HH = P.h / 2, XR = HW + .78, ZR = HH + .78, zBay = -(ZR + .85 + 4.05), zAve = zBay - .95, zPave = zBay - 1.9, n = P.bays + 1, step = Math.min(1.42, (2 * XR + 1.2) / n);
  return { qHalf: Math.min(4.6, XR + .3), HW, HH, XR, ZR, zBay, zAve, zPave, slots: n, bayX: (i) => (i - (n - 1) / 2) * step, step, cx: (x) => x - HW + .5, cz: (y) => y - HH + .5 };
}

function worldUV(g, k) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); if (ay > .5) uv.setXY(i, p.getX(i) * k, p.getZ(i) * k); else if (ax > .5) uv.setXY(i, p.getZ(i) * k, p.getY(i) * k); else uv.setXY(i, p.getX(i) * k, p.getY(i) * k); } return g; }

function facade(seed, style) {
  const R = rng(seed), W = 512, H = 768, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [A, a] = mk(), [E, e] = mk(), [B, b] = mk();
  a.fillStyle = '#c9c4bb'; a.fillRect(0, 0, W, H); e.fillStyle = '#000'; e.fillRect(0, 0, W, H); b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);
  if (style === 0) for (let y = 0; y < H; y += 12) for (let x = -(y / 12 % 2) * 14; x < W; x += 28) { const v = 150 + R() * 60; a.fillStyle = `rgb(${v},${v * .93},${v * .88})`; a.fillRect(x, y, 26, 10); b.fillStyle = `rgb(${140 + R() * 26},0,0)`; b.fillRect(x, y, 26, 10); }
  else for (let i = 0; i < 900; i++) { a.fillStyle = `rgba(${R() > .5 ? '255,250,240' : '60,50,50'},${R() * .05})`; a.fillRect(R() * W, R() * H, 20 + R() * 90, 4 + R() * 60); }
  const cols = style === 2 ? 5 : 4, rows = 5, cw = W / cols, rh = H / rows;
  for (let r = 0; r < rows; r++) {
    if (style !== 2) { a.fillStyle = '#e6e1d6'; a.fillRect(0, r * rh - 5, W, 10); b.fillStyle = '#c8c8c8'; b.fillRect(0, r * rh - 5, W, 10); }
    for (let c = 0; c < cols; c++) {
      const ww = cw * (style === 2 ? .82 : .52), wh = rh * (style === 2 ? .8 : .62), x = c * cw + (cw - ww) / 2, y = r * rh + (rh - wh) / 2;
      a.fillStyle = '#efeae0'; a.fillRect(x - 7, y - 7, ww + 14, wh + 14); b.fillStyle = '#d8d8d8'; b.fillRect(x - 7, y - 7, ww + 14, wh + 14);
      const on = R() < .58; a.fillStyle = on ? '#3b2c1c' : '#141c2a'; a.fillRect(x, y, ww, wh); b.fillStyle = '#303030'; b.fillRect(x, y, ww, wh);
      if (on) {
        const hue = R() < .75 ? 30 + R() * 14 : R() < .5 ? 205 : 325, gr = e.createLinearGradient(0, y, 0, y + wh);
        gr.addColorStop(0, `hsl(${hue},85%,72%)`); gr.addColorStop(1, `hsl(${hue},80%,38%)`); e.fillStyle = gr; e.fillRect(x, y, ww, wh);
        e.fillStyle = 'rgba(20,8,4,.55)'; if (R() < .5) { e.fillRect(x, y, ww * .2, wh); e.fillRect(x + ww * .8, y, ww * .2, wh); } if (R() < .4) { e.beginPath(); e.arc(x + ww * (.35 + R() * .3), y + wh * .6, ww * .1, 0, 7); e.fill(); e.fillRect(x + ww * .35, y + wh * .7, ww * .28, wh * .3); } if (R() < .3) for (let k = 0; k < 6; k++) e.fillRect(x, y + k * wh / 10, ww, 3);
      }
      for (const cx of [e, a]) { cx.fillStyle = cx === e ? '#000' : '#d9d3c7'; cx.fillRect(x + ww / 2 - 3, y, 6, wh); cx.fillRect(x, y + wh * .36, ww, 5); } b.fillStyle = '#707070'; b.fillRect(x + ww / 2 - 3, y, 6, wh);
      a.fillStyle = '#f3eee4'; a.fillRect(x - 12, y + wh + 6, ww + 24, 9); b.fillStyle = '#fff'; b.fillRect(x - 12, y + wh + 6, ww + 24, 9);
    }
  }
  // height -> tangent space normal map
  const s = b.getImageData(0, 0, W, H).data, N = b.createImageData(W, H), hh = (x, y) => s[(((y + H) % H) * W + ((x + W) % W)) * 4];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (hh(x - 1, y) - hh(x + 1, y)) / 90, dy = (hh(x, y + 1) - hh(x, y - 1)) / 90, l = 1 / Math.hypot(dx, dy, 1), i = (y * W + x) * 4; N.data[i] = (dx * l * .5 + .5) * 255; N.data[i + 1] = (dy * l * .5 + .5) * 255; N.data[i + 2] = (l * .5 + .5) * 255; N.data[i + 3] = 255; }
  b.putImageData(N, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(A, true), emissiveMap: T(E, true), normalMap: T(B) };
}

const NEON = ['#ff4a3d', '#ffb52e', '#3dd6ff', '#ff4fb0', '#ffe27a', '#3dff8e', '#c47bff', '#ff9a4a'];
function signTex([txt, col]) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 72px "Overpass Variable", sans-serif';
  x.fillStyle = '#0d0f18'; x.beginPath(); x.roundRect(4, 6, 504, 116, 22); x.fill(); x.strokeStyle = col; x.lineWidth = 5; x.beginPath(); x.roundRect(13, 15, 486, 98, 15); x.stroke(); const s = Math.min(1, 410 / x.measureText(txt).width); x.translate(256, 70); x.scale(s, s); x.strokeStyle = col; x.lineWidth = 7; x.shadowColor = col; x.shadowBlur = 14; x.strokeText(txt, 0, 0); x.shadowBlur = 0; x.fillStyle = '#fff6ea'; x.fillText(txt, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const lampGeo = () => merge([part(at(cyl(.035, .06, .12, 10), 0, .06), { color: '#14161c', metal: .8, rough: .4 }), part(at(cyl(.02, .028, 2.3, 8), 0, 1.15), { color: '#14161c', metal: .8, rough: .4 }), part(at(rbox(.05, .04, .62, .015), 0, 2.3, -.26), { color: '#14161c', metal: .8, rough: .4 }), part(at(rbox(.16, .06, .3, .025), 0, 2.3, -.56), { color: '#20232b', metal: .7, rough: .4 }), part(at(box(.12, .015, .24), 0, 2.264, -.56), { color: '#fff', glow: '#ffffff', glowK: 7, paint: 0 })]);
function treeGeo(kind) {
  const p = [part(at(cyl(.04, .07, .8, 7), 0, .4), { color: '#4a3528', rough: .95 })], R = rng(kind * 91 + 5);
  if (kind === 2) for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(.52 - i * .09, .5, 11, 2); jitter(g, R, .05); p.push(part(at(g, 0, .55 + i * .27), { paint: 1, rough: .9 })); }
  else for (let i = 0; i < 10; i++) { const g = new THREE.IcosahedronGeometry(.25 + R() * .12, 1); jitter(g, R, .075); const a = i * 2.4; p.push(part(at(g, i ? Math.cos(a) * .28 : 0, 1 + R() * .4 + (i ? 0 : .3), i ? Math.sin(a) * .28 : 0), { paint: 1, rough: .85 })); }
  p.push(part(at(rbox(.5, .14, .5, .03), 0, .07), { color: '#8a857c', rough: .8 })); return merge(p);
}
function palmGeo() { const p = [], R = rng(5); for (let i = 0; i < 7; i++) p.push(part(at(cyl(.045 - i * .002, .056 - i * .002, .26, 7), Math.sin(i * .25) * .05 * i * .5, .13 + i * .24, 0), { color: i & 1 ? '#8a6f4d' : '#7a6042', rough: .95 })); for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(.2, .95, 2, 5), q = g.attributes.position; for (let k = 0; k < q.count; k++) { const u = (q.getY(k) + .475) / .95, x = q.getX(k) * Math.sin(Math.min(1, u * 1.1 + .12) * Math.PI) * 1.2; q.setXYZ(k, x, .16 * Math.sin(u * 2.6) - u * u * .5 - Math.abs(x) * .5, -u * .95); } const h = g.clone(); h.scale(1, 1, 1); const ix = h.index.array; for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; for (const e of [g, h]) { e.computeVertexNormals(); p.push(part(at(e, .16, 1.75, 0).translate(-.16, 0, 0).rotateY(i * 2.4 + R()).translate(.16, 0, 0), { paint: 1, rough: .6 })); } } return merge(p); }
function jitter(g, R, k) { const q = g.attributes.position, m = {}; for (let i = 0; i < q.count; i++) { const id = [q.getX(i), q.getY(i), q.getZ(i)].map((v) => v.toFixed(2)).join(); const s = (m[id] ??= 1 + (R() - .5) * k * 7); q.setXYZ(i, q.getX(i) * s, q.getY(i) * s, q.getZ(i) * s); } for (let i = 0; i < q.count; i++) { const l = Math.hypot(q.getX(i), q.getY(i), q.getZ(i)) || 1; g.attributes.normal.setXYZ(i, q.getX(i) / l, q.getY(i) / l, q.getZ(i) / l); } }
const benchGeo = () => merge([...[0, 1, 2].map((i) => part(at(rbox(.9, .03, .08, .01), 0, .24, -.1 + i * .1), { color: '#8b5a34', rough: .6 })), part(at(rbox(.9, .09, .03, .01), 0, .38, .15, -.2), { color: '#8b5a34', rough: .6 }), ...[-1, 1].map((s) => part(at(box(.04, .24, .3), s * .36, .12, 0), { color: '#1a1c22', metal: .7 }))]);
const planterGeo = () => { const R = rng(3), p = [part(at(rbox(1.1, .26, .36, .03), 0, .13), { color: '#6d6a66', rough: .8 })]; for (let i = 0; i < 9; i++) { const g = new THREE.IcosahedronGeometry(.12 + R() * .05, 1); p.push(part(at(g, -.44 + i * .11, .32 + R() * .06, (R() - .5) * .14), i % 3 ? { paint: 1, rough: .9 } : { color: ['#ff5f8a', '#ffd34d', '#ffffff'][i / 3 | 0], rough: .7 })); } return merge(p); };
const railGeo = () => merge([part(at(cyl(.05, .06, .03, 10), 0, .015), CH), part(at(cyl(.014, .014, .42, 7), 0, .22), CH), part(at(new THREE.SphereGeometry(.028, 8, 6), 0, .44), CH)]);
const CH = { color: '#dfe3ea', metal: 1, rough: .2 };
const bollardGeo = () => merge([part(at(cyl(.045, .05, .3, 10), 0, .15), { color: '#1c1f27', metal: .5, rough: .5 }), part(at(cyl(.047, .047, .04, 10), 0, .25), { color: '#fff', glow: '#ffd9a0', glowK: 1.4 })]);
const garageGeo = () => { const p = [part(at(rbox(.96, .74, .96, .05, 2), 0, .37), { color: '#4b515f', rough: .6 }), part(at(rbox(1, .09, 1, .03), 0, .77), { color: '#ffc21a', rough: .5 }), part(at(box(.8, .56, .03), 0, .3, -.475), { color: '#07080c', rough: .9 }), part(at(box(.8, .05, .02), 0, .6, -.49), { color: '#fff', glow: '#ffb020', glowK: 2.5 })]; for (let i = 0; i < 6; i++) p.push(part(at(box(.09, .012, .3), -.36 + i * .145, .818, -.3, 0, .6), { color: '#15161a', rough: .7 })); return merge(p); };

export class City {
  constructor(scene, beams) {
    this.scene = scene; this.beams = beams; this.g = new THREE.Group(); scene.add(this.g);
    this.mat = attrMaterial({}); this.facades = [facade(3, 0), facade(17, 1), facade(29, 2)]; this.signs = {};
    this.pave = new THREE.MeshStandardMaterial({ ...pbr('concrete_pavement', 1), normalScale: new THREE.Vector2(1, 1) });
    this.snowM = new THREE.MeshStandardMaterial({ ...pbr('snow_02', 1), color: '#dfe8f8' });
    this.geo = { lamp: lampGeo(), tree0: treeGeo(0), tree1: treeGeo(1), tree2: treeGeo(2), palm: palmGeo(), bench: benchGeo(), planter: planterGeo(), rail: railGeo(), bollard: bollardGeo(), garage: garageGeo() };
    this.marks = document.createElement('canvas'); this.marks.width = 1024; this.marks.height = 1434; this.marksTex = new THREE.CanvasTexture(this.marks); this.marksTex.colorSpace = THREE.SRGBColorSpace; this.marksTex.anisotropy = 4;
    this.neon = []; this.owned = [];
  }
  sign(t, c) { return (this.signs[t + c] ??= signTex([t, c])); }
  clear() { this.spin = []; this.movers = []; this.t0 = -1; this.tIn = -1; this.puff = null; this.g.traverse((o) => { if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); } }); this.owned.forEach((o) => o.dispose()); this.owned = []; this.neon = []; this.g.clear(); }
  build(P, L, T, ground, seed) {
    this.clear(); const R = rng(seed * 77 + 1), g = this.g, add = (geo, list, opt) => g.add(place(instanced(geo, this.mat, Math.max(1, list.length), opt), list));
    const mesh = (geo, mat, sh = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sh; m.receiveShadow = true; g.add(m); this.owned.push(geo); return m; };
    const pm = T.snow ? this.snowM : this.pave, side = L.XR + .82, bot = L.ZR + .82, hy = .1;
    const slab = (x0, x1, z0, z1) => { const b = box(x1 - x0, hy, z1 - z0); b.translate((x0 + x1) / 2, hy / 2, (z0 + z1) / 2); mesh(worldUV(b, .42), pm, false); };
    slab(-34, 34, L.zPave - 14, L.zPave); slab(-34, -side, L.zAve + .95, 30); slab(side, 34, L.zAve + .95, 30); slab(-side, side, bot, 30);
    const kerb = (x, z, w, d) => part(at(rbox(w, .13, d, .025), x, .065, z), { color: T.snow ? '#e9eef8' : '#a8a5a0', rough: .75 });
    const zm = (L.zAve + .95 + 30) / 2, zl = 30 - L.zAve - .95;
    mesh(merge([kerb(0, L.zPave, 68, .12), kerb(-side, zm, .12, zl), kerb(side, zm, .12, zl), kerb(0, bot, side * 2, .12), kerb(-side - 17, L.zAve + .95, 34, .12), kerb(side + 17, L.zAve + .95, 34, .12)]), this.plain(), false);

    // Shop row behind the queue
    let x = -13.6, k = seed % 4; const zB = L.zPave - 2.75, PL = PLACES[T.id], LM = landmark(T.id, T.night);
    this.place(LM, PL, T, zB, L, mesh);
    while (x < 13.5) {
      if (x > -4.6 && x < 4.5) { x = 4.5; continue; }
      let w = 2.7 + R() * 1.5; if (x < -4.5 && x + w > -6.6) w = -4.5 - x; const h = 5 + R() * 3.5, f = (R() * 3) | 0, cx = x + w / 2, back = zB - R() * .25;
      const tone = new THREE.Color().setHSL([.06, .1, .58, .02, .08, .62][(R() * 6) | 0], .22 + R() * .2, .5 + R() * .2);
      const up = box(w - .06, h - 1.25, 3.4), uv = up.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(.5, Math.round(w / 1.05) / 4), uv.getY(i) * (h - 1.25) / 5.6);
      up.translate(cx, 1.25 + (h - 1.25) / 2, back - 1.7);
      const fm = new THREE.MeshStandardMaterial({ ...this.facades[f], color: tone, roughness: .8, emissive: '#fff', emissiveIntensity: 1.35 * T.night }); this.owned.push(fm); mesh(up, fm);
      const wood = new THREE.Color().setHSL(R(), .45, .22), p = [];
      p.push(part(at(box(w - .06, 1.25, 3.3), cx, .625, back - 1.7), { color: wood, rough: .55 }), part(at(rbox(w, .12, .3, .03), cx, 1.27, back + .04), { color: '#e8e2d6', rough: .7 }), part(at(rbox(w - .02, .18, 3.6, .03), cx, h + .05, back - 1.7), { color: T.snow ? '#eef3fb' : '#b5aea2', rough: .8 }));
      const n = w > 3.4 ? 3 : 2, ww = (w - .4) / n - .14, warm = ['#ffc26a', '#ffd9a0', '#ff9f5a', '#bfe4ff'][(R() * 4) | 0];
      for (let i = 0; i < n; i++) { const wx = x + .27 + (i + .5) * (w - .54) / n; p.push(part(at(rbox(ww + .08, .84, .05, .02), wx, .55, back - .03), { color: '#17181d', rough: .4, metal: .4 }), part(at(box(ww, .76, .02), wx, .55, back), { color: '#2a1c10', rough: .1, glow: warm, glowK: .8 * T.night }));
        for (let q = 0; q < 4; q++) p.push(part(at(rbox(.1 + R() * .1, .1 + R() * .2, .02, .01), wx - ww * .36 + q * ww * .24, .28 + R() * .08, back + .012), { color: ['#5a2b1b', '#2b3f5a', '#6a5a1f', '#40203f'][q], rough: .8 })); }
      const aw = new THREE.Color().setHSL(R(), .7, .42), strips = Math.round(w / .24); // striped awning
      for (let i = 0; i < strips; i++) p.push(part(at(box((w - .2) / strips, .025, .6), x + .1 + (i + .5) * (w - .2) / strips, 1.08, back + .3, .42), { color: i & 1 ? '#f3efe6' : aw, rough: .85 }));
      for (let i = 0; i < 2; i++) p.push(part(at(rbox(.36, .24, .3, .03), x + .6 + R() * (w - 1.2), h + .25, back - .6 - R() * 1.5), { color: '#9aa0a8', rough: .5, metal: .5 }));
      mesh(merge(p), this.plain());
      const s = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - .3, 2.9), .74), new THREE.MeshBasicMaterial({ map: this.sign(PL.shops[k % 4], NEON[(k * 3 + T.id.length) % 8]), transparent: true })); const lum = .75 + .55 * T.night; s.material.color.setScalar(lum); s.position.set(cx, 1.72, back + .34); s.rotation.x = -.62; s.userData = { lum, bad: R() < .25, ph: R() * 9 }; g.add(s); this.neon.push(s); this.owned.push(s.geometry, s.material);
      if (this.neon.length === 3 || this.neon.length === 5) { const pl = new THREE.PointLight(NEON[(k * 3 + T.id.length) % 8], 3.2 * T.night, 7, 1.8); pl.position.set(cx, 1.6, back + 1.1); g.add(pl); }
      k++; x += w;
    }
    // Street furniture
    const ty = T.palms ? 'palm' : T.snow ? 'tree2' : 'tree0', leaf = () => T.leaf[(R() * 3) | 0], tr = [[], []], sx = side + .55, zs = L.zAve + 2.2;
    for (let z = zs + 1.4, i = 0; z < bot + 6; z += 2.15, i++) for (const s of [-1, 1]) { tr[i & 1].push([s * (sx + .55 + R() * .5), hy, z + R() * .6, R() * 6, .95 + R() * .35, leaf()]); if (R() < .5) tr[1].push([s * (sx + 2.6 + R() * 2.5), hy, z + R() * 1.5, R() * 6, 1.1 + R() * .5, leaf()]); }
    for (let i = -4; i <= 4; i++) tr[i & 1].push([i * 1.7 + R() * .5, hy, bot + 2.2 + R() * .8, R() * 6, 1 + R() * .3, leaf()]);
    add(this.geo[ty], tr[0]); add(this.geo[T.palms ? 'palm' : T.snow ? 'tree2' : 'tree1'], tr[1]);
    add(this.geo.planter, [-1, 1].flatMap((s) => [0, 1, 2].map((i) => [s * (side + .42), hy, zs + 3.3 + i * 3.6, Math.PI / 2, 1, leaf()])).concat([-2.6, 0, 2.6].map((q) => [q, hy, bot + .55, 0, 1, leaf()])));
    const pg = (this.props ??= {})[T.id] ??= prop(T.id), big = T.id === 'hospital';
    add(pg, [-1, 1].flatMap((s) => [[s * (side + (big ? .5 : .45)), hy, zs + 1.55, big ? 0 : -s * .5, 1.1], [s * (side + (big ? .5 : .45)), hy, zs + 5.15, big ? 0 : -s * .5, 1.1], [s * (L.qHalf + .75), hy, L.zPave - 1, -s * .35, 1.15], [s * 1.9, hy, bot + .75, s * .2, 1.15], [s * 3.6, hy, bot + .8, -s * .3, 1.15]]));
    add(this.geo.bench, [[-side - .6, hy, zs + .4, -Math.PI / 2], [side + .6, hy, zs + .4, Math.PI / 2], [1.4, hy, bot + 1.3, Math.PI], [-1.4, hy, bot + 1.3, Math.PI]]);
    add(this.geo.bollard, Array.from({ length: 17 }, (_, i) => [(i - 8) * 1.15 + .57, hy, L.zPave - .16]).filter((b) => Math.abs(b[0]) > .9));
    const rails = []; for (let i = 0; i <= 8; i++) for (const r of [0, 1]) rails.push([L.gt ? -L.qHalf + .3 + i * (L.qHalf + L.gt.end - .3) / 8 : (i - 4) * (L.qHalf - .3) / 4, hy, L.zPave - .72 - r * .52]); add(this.geo.rail, rails);
    mesh(merge([0, 1].flatMap((r) => [part(at(rbox(L.gt ? L.qHalf + L.gt.end - .3 : L.qHalf * 2 - .6, .035, .012, .005), L.gt ? (L.gt.end - L.qHalf + .3) / 2 : 0, hy + .38, L.zPave - .72 - r * .52), { color: '#c8192e', rough: .7 })])), this.plain(), false);
    if (T.bulbs) { const p = [], C = ['#ffd27a', '#ff5a4a', '#5ad0ff', '#7dff8a', '#ff7ad0']; for (let s = 0; s < 3; s++) { const z = L.zPave - .2 - s * 1.15; for (let i = 0; i <= 26; i++) { const u = i / 26, w = ((u * 3) % 1) * 2 - 1; p.push(part(at(new THREE.SphereGeometry(.045, 6, 5), -9 + u * 18, 2.05 + w * w * .42, z), { color: '#fff', glow: C[(i + s) % 5], glowK: 3 })); if (i < 26) p.push(part(at(box(.7, .008, .008), -9 + (u + .5 / 26) * 18, 2.08 + (((((i + .5) / 26) * 3) % 1) * 2 - 1) ** 2 * .42, z), { color: '#111' })); } } mesh(merge(p), this.plain(), false); }
    // Lamps: real cone volumes plus light pools on the asphalt
    const zmid = (zs + bot) / 2, lamps = [[-side - .1, zs - .9, 0], [side + .1, zs - .9, 0], [-side - .1, zmid, 1], [side + .1, zmid, 1], [-side - .1, bot + .1, 1], [side + .1, bot + .1, 1], [-3.2, L.zPave - 2.45, 2], [3.2, L.zPave - 2.45, 2]];
    add(this.geo.lamp, lamps.map(([lx, lz, t]) => [lx, hy, lz, t === 2 ? Math.PI : lx < 0 ? -Math.PI / 2 : Math.PI / 2, 1.12]));
    const lc = new THREE.Color(T.lampC); this.beams.n = 0; const v = new THREE.Vector3(), d = new THREE.Vector3(0, -1, 0);
    lamps.forEach(([lx, lz, t], i) => { const hx = t === 2 ? lx : lx - Math.sign(lx) * .63, hz = t === 2 ? lz + .63 : lz; v.set(hx, 2.62, hz); this.beams.add(v, d, 2.6, 1.55, lc, T.beam * T.lamp * .75); ground.u.uLamp.value[i].set(hx, hz, .55, T.lamp * 2.6); });
    ground.u.uLampC.value.copy(lc);
    if (T.shaft) { const sd = new THREE.Vector3(...T.dir).normalize().negate(), sc = new THREE.Color(T.sun); for (let i = 0; i < 6; i++) { v.set((i - 2.5) * 2.6 + R(), 0, -5 + R() * 9).addScaledVector(sd, -10); this.beams.add(v, sd, 12, 1.3 + R() * .7, sc, T.shaft * .16); } }
    this.beams.fixed = this.beams.n;
    // Garages
    this.garageMesh = null; if (P.garages.length) { this.garageMesh = place(instanced(this.geo.garage, this.mat, P.garages.length), P.garages.map((q) => [L.cx(q.x), 0, L.cz(q.y), -q.d * Math.PI / 2])); g.add(this.garageMesh); }
    this.paint(P, L, T, ground);
  }
  /** Landmark building, its big sign, anything that turns and any chimney smoke. */
  place(LM, PL, T, zB, L, mesh) {
    const base = new THREE.Matrix4().makeTranslation(0, .1, zB), m = mesh(merge(LM.parts), this.plain()); m.applyMatrix4(base);
    for (const s of LM.spin) { const q = mesh(merge(s.parts), this.plain()); q.position.set(s.pos[0], s.pos[1] + .1, zB + s.pos[2]); this.spin.push([q, s.v]); }
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: this.sign(PL.sign, PL.col), transparent: true })), lum = .85 + .45 * T.night; s.material.color.setScalar(lum); s.position.set(LM.sign?.x || 0, 1.86, zB + 1.02); s.scale.setScalar(LM.sign?.s || 1); s.rotation.x = -.62; s.userData = { lum, bad: false, ph: 0 }; this.g.add(s); this.neon.push(s); this.owned.push(s.geometry, s.material);
    for (const s of LM.movers) { const q = mesh(merge(s.parts), this.plain()); q.frustumCulled = false; q.position.set(s.pos[0], .1, zB + s.pos[2]); this.movers.push({ q, z: zB + s.pos[2], kind: s.kind }); }
    if (LM.puffs.length) { const n = LM.puffs.length * 7, g = new THREE.IcosahedronGeometry(.3, 2), mt = new THREE.MeshStandardMaterial({ color: '#d9dbe4', roughness: 1, transparent: true, opacity: .55, depthWrite: false }); this.puff = new THREE.InstancedMesh(g, mt, n); this.puff.frustumCulled = false; this.puff.userData = LM.puffs.map(([x, y, z]) => [x, y, zB + z]); this.g.add(this.puff); this.owned.push(mt); }
  }
  plain() { if (!this._plain) { this._plain = attrMaterial({ head: '' }); const f = this._plain.onBeforeCompile; this._plain.onBeforeCompile = (s) => { f(s); s.vertexShader = s.vertexShader.replace('attribute vec4 iTint;', 'const vec4 iTint = vec4(1.,1.,1.,0.);'); }; this._plain.customProgramCacheKey = () => 'plain'; } return this._plain; }
  paint(P, L, T, ground) {
    const c = this.marks, x = c.getContext('2d'), B = { x: -10, z: L.zPave - 1, w: 20, h: 28 }, k = c.width / B.w, X = (v) => (v - B.x) * k, Z = (v) => (v - B.z) * k;
    ground.u.uBounds.value.set(B.x, B.z, B.w, B.h); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.lineCap = 'butt';
    const line = (a, b, d, e, w = .06, col = '#e9e6da', dash = []) => { x.strokeStyle = col; x.lineWidth = w * k; x.setLineDash(dash.map((q) => q * k)); x.beginPath(); x.moveTo(X(a), Z(b)); x.lineTo(X(d), Z(e)); x.stroke(); };
    // lot: solid frame and faint cell ticks
    x.fillStyle = 'rgba(18,22,34,.34)'; x.fillRect(X(-L.HW), Z(-L.HH), P.w * k, P.h * k);
    x.strokeStyle = '#e9e6da'; x.lineWidth = .06 * k; x.setLineDash([]); x.strokeRect(X(-L.HW), Z(-L.HH), P.w * k, P.h * k);
    x.globalAlpha = .5; for (let i = 1; i < P.w; i++) for (let j = 1; j < P.h; j++) { const a = -L.HW + i, b = -L.HH + j; line(a - .09, b, a + .09, b, .03); line(a, b - .09, a, b + .09, .03); } x.globalAlpha = 1;
    // avenue + ring road
    line(-10, L.zAve, 10, L.zAve, .05, '#ffc93d', [.5, .35]); const e = L.ZR + .78, s = L.XR + .72;
    for (let i = -4; i <= 4; i++) { x.fillStyle = '#efece2'; x.fillRect(X(-.62 + 0), Z(L.zPave + .12 + (i + 4) * .19), 1.24 * k, .1 * k); }
    // bays
    const st = L.step, z0 = L.zBay - .02, z1 = L.zBay + 4.02;
    for (let i = 0; i <= L.slots; i++) { const bx = L.bayX(0) - st / 2 + i * st; line(bx, z0, bx, z1, .07); }
    const lx = L.bayX(0) - st / 2, rx = lx + L.slots * st; line(lx, z0, rx, z0, .07);
    const ex = L.bayX(L.slots - 1); this.extraPos = new THREE.Vector3(ex, .1, L.zBay + 2); if (!L.open) { x.fillStyle = 'rgba(255,190,40,.9)'; x.save(); x.beginPath(); x.rect(X(ex - st / 2 + .08), Z(z0 + .08), (st - .16) * k, 3.9 * k); x.clip(); x.globalAlpha = .28; for (let i = -6; i < 14; i++) { x.beginPath(); x.moveTo(X(ex - 1), Z(z0 + i * .5)); x.lineTo(X(ex + 1), Z(z0 + i * .5 - 1)); x.lineTo(X(ex + 1), Z(z0 + i * .5 - .78)); x.lineTo(X(ex - 1), Z(z0 + i * .5 + .22)); x.fill(); } x.restore(); }
    x.save(); x.translate(X(0), Z((z1 - L.HH) / 2 + .03)); x.scale(1, 1.25); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#efece2'; x.globalAlpha = .5; x.font = `900 ${Math.round(k * .78)}px "Overpass Variable", sans-serif`; x.letterSpacing = `${Math.round(k * .12)}px`; x.fillText(PLACES[T.id].road, 0, k * .05); x.restore(); x.globalAlpha = 1;
    this.marksTex.needsUpdate = true; ground.u.uMarks.value = this.marksTex;
  }
  /** A level was won: the plane takes off, the train pulls out. */
  depart() { if (this.t0 < 0 && this.movers?.length) { this.t0 = this.now; return this.movers[0].kind; } }
  update(t) {
    this.now = t; if (this.tIn < 0) this.tIn = t;
    for (const m of this.movers || []) { const u = this.t0 < 0 ? -1 : t - this.t0, q = m.q;
      if (m.kind === 'arrive') { const k = Math.max(0, 1 - (t - this.tIn) / 2.6); q.position.z = m.z - 16 * k * k; }
      else if (u >= 0) { const pl = m.kind === 'plane', a = Math.max(0, u - .5), up = Math.max(0, u - 1.9); q.position.z = m.z - (pl ? 1.15 : .9) * a * a; if (pl) { q.position.y = .1 + up * up * 1.5; q.rotation.x = Math.min(.3, up * .35); } q.visible = q.position.z > m.z - 130; } }
    for (const [m, v] of this.spin) m.rotation.z = t * v;
    if (this.puff) { const o = (this._o ??= new THREE.Object3D()), P = this.puff.userData; for (let i = 0; i < this.puff.count; i++) { const [x, y, z] = P[i % P.length], u = (t * .11 + i / this.puff.count) % 1; o.position.set(x + u * u * 1.6 + Math.sin(i * 9 + t * .5) * .1, y + u * 2.4, z); o.scale.setScalar(Math.sin(Math.min(1, u * 1.2) * Math.PI) * 1.7 + .01); o.rotation.set(i, t * .2, i); o.updateMatrix(); this.puff.setMatrixAt(i, o.matrix); } this.puff.instanceMatrix.needsUpdate = true; }
    for (const s of this.neon) { const u = s.userData; s.material.color.setScalar(u.lum * (u.bad && Math.sin(t * 13 + u.ph) * Math.sin(t * 3.1 + u.ph) > .72 ? .25 : 1)); } }
}
