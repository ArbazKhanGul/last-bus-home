import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, at, rbox as rboxHi, box, cyl, merge } from './attr.js';
// thin or tiny trim gets plain edges: the bevel would be under a pixel
const rbox = (w, h, d, r, s) => { const l = [w, h, d].sort((a, b) => a - b); return l[1] < .06 || l[2] < .1 ? box(w, h, d) : rboxHi(w, h, d, r, s); };

// Bodies are lofted: a cross-section is swept nose to tail while roofline, beltline and plan
// width change, the way a real body side is surfaced. f = forward (world -Z), heights in cells.
const PAINT = { paint: 1, rough: .3, metal: .3 }, GLASS = { color: '#070c14', rough: .04, metal: .2 }, RUBBER = { color: '#0b0b0d', rough: .9 }, TRIM = { color: '#111216', rough: .55, metal: .1 }, CHROME = { color: '#dfe3ea', rough: .14, metal: 1 }, ALLOY = { color: '#b9bec8', rough: .25, metal: 1 }, GAP = { color: '#020203', rough: 1 };
const LAMP = { color: '#dfe8f5', glow: '#fff0d8', glowK: 4.5, rough: .1 }, TAIL = { color: '#4a0305', glow: '#ff1206', glowK: 3, rough: .15 }, AMBER = { color: '#6a3000', glow: '#ff8a10', glowK: 1.4 }, PLATE = { color: '#f1f1e6', rough: .5 };
const lin = (pts) => (f) => { if (f <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return a[1] + (b[1] - a[1]) * (f - a[0]) / (b[0] - a[0]); } return pts[pts.length - 1][1]; };
const soft = (fn, w) => (f) => (fn(f - w) + 2 * fn(f - w / 2) + 3 * fn(f) + 2 * fn(f + w / 2) + fn(f + w)) / 9;

/** tris: [ax,ay,az, bx,by,bz, cx,cy,cz, material] -> attribute geometry with shared smooth normals */
function tagged(tris, crease) {
  const p = new Float32Array(tris.length * 9); tris.forEach((t, i) => p.set(t.slice(0, 9), i * 9));
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.computeVertexNormals(); g = toCreasedNormals(g, crease);
  const n = tris.length * 3, col = new Float32Array(n * 3), mt = new Float32Array(n * 3), gl = new Float32Array(n * 3), c = new THREE.Color(), e = new THREE.Color();
  tris.forEach((t, i) => { const m = t[9]; c.set(m.color ?? '#fff'); e.set(m.glow ?? 0).multiplyScalar(m.glowK ?? 1); for (let k = 0; k < 3; k++) { const o = (i * 3 + k) * 3; col.set([c.r, c.g, c.b], o); mt.set([m.paint ?? 0, m.rough ?? .6, m.metal ?? 0], o); gl.set([e.r, e.g, e.b], o); } });
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mt, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 3)); return g;
}

function body(S) {
  const h = S.L / 2, top = soft(lin(S.top), S.soft ?? .05), belt = lin(S.belt), plan = lin(S.plan), R = S.r + .03;
  const arch = (f) => { let y = S.y0; for (const w of S.wheels) { const d = f - w; if (Math.abs(d) < R) y = Math.max(y, S.r + Math.sqrt(R * R - d * d) * .98); } return y; };
  const sec = (f) => {
    const d = h - Math.abs(f), e = d < .09 ? .8 + .2 * Math.sqrt(1 - (1 - d / .09) ** 2) : 1, w = S.W * plan(f) * e, yt = top(f), yb = Math.min(belt(f), yt - .004), bot = Math.min(arch(f) + (d < .05 ? (.05 - d) * .5 : 0), yb - .02), t = Math.min(1, Math.max(0, (yt - yb) / S.green)), wr = w * (.9 + (S.roof - .9) * t), H = yb - bot;
    return [[w * .945, bot], [w * .985, bot + H * .3], [w, bot + H * .62], [w * .992, yb - H * .12], [w * .955, yb], [w * .94, yb + .008 * t], [wr, yt - .05 * t - .003], [wr * .94, yt - .014 * t], [wr * .6, yt + .004], [0, yt + .008]];
  };
  const st = new Set(); const add = (f) => { if (f >= -h && f <= h) st.add(+f.toFixed(4)); };
  for (let f = -h; f <= h; f += S.step) add(f); [0, .015, .035, .06, .09].forEach((k) => { add(h - k); add(-h + k); });
  for (const w of S.wheels) for (let k = 0; k <= 12; k++) add(w - R * Math.cos(k / 12 * Math.PI)); for (const g of [...S.side.flat(), ...S.glass.flat()]) add(g);
  const F = [...st].sort((a, b) => a - b).filter((f, i, a) => !i || f - a[i - 1] > .003), rows = F.map(sec), tris = [], inR = (l, m) => l.some(([a, b]) => m > a && m < b);
  for (let i = 0; i < F.length - 1; i++) {
    const m = (F[i] + F[i + 1]) / 2, A = rows[i], B = rows[i + 1];
    for (let k = 0; k < 9; k++) {
      const mat = k === 5 && inR(S.side, m) ? { ...GLASS, ...(S.lit ? { glow: '#ffcf8a', glowK: .09 } : {}) } : k >= 7 && inR(S.glass, m) ? GLASS : k === 0 && S.skirt ? TRIM : PAINT;
      for (const s of [1, -1]) { const a = [s * A[k][0], A[k][1], -F[i]], b = [s * B[k][0], B[k][1], -F[i + 1]], c = [s * B[k + 1][0], B[k + 1][1], -F[i + 1]], d = [s * A[k + 1][0], A[k + 1][1], -F[i]]; if (s > 0) tris.push([...a, ...b, ...c, mat], [...a, ...c, ...d, mat]); else tris.push([...a, ...c, ...b, mat], [...a, ...d, ...c, mat]); }
    }
  }
  for (const [i, s] of [[0, 1], [F.length - 1, -1]]) { const Q = rows[i], z = -F[i], pts = [...Q.map((q) => [q[0], q[1], z]), ...Q.slice(0, -1).reverse().map((q) => [-q[0], q[1], z])], cy = (Q[0][1] + Q[9][1]) / 2; pts.forEach((p, k) => { const q = pts[(k + 1) % pts.length]; tris.push(s > 0 ? [0, cy, z, ...p, ...q, PAINT] : [0, cy, z, ...q, ...p, PAINT]); }); }
  const out = [tagged(tris, .62)];
  // dark wheel wells, arch lips and door shut-lines
  for (const w of S.wheels) for (const s of [-1, 1]) { out.push(part(at(box(.2, R * 1.5, R * 1.94), s * (S.W - .17), R * .95, -w), GAP)); const l = new THREE.TorusGeometry(R + .004, .011, 4, 14, Math.PI); out.push(part(at(l, s * S.W * plan(w) * .975, S.r, -w, 0, Math.PI / 2), S.flare ? TRIM : PAINT)); }
  for (const f of S.seams || []) { const q = sec(f), g = []; for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const [a, b] = [q[k], q[k + 1]], o = .0025, w = .0045, P = [[s * (a[0] + o), a[1], -f - w], [s * (a[0] + o), a[1], -f + w], [s * (b[0] + o), b[1], -f + w], [s * (b[0] + o), b[1], -f - w]]; const T = s > 0 ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]]; for (const t of T) g.push([...P[t[0]], ...P[t[1]], ...P[t[2]], GAP]); } out.push(tagged(g, .1)); }
  for (const f of S.handles || []) for (const s of [-1, 1]) { const q = sec(f); out.push(part(at(rbox(.014, .016, .075, .006), s * (q[3][0] + .004), q[3][1] - .012, -f), CHROME)); }
  return { parts: out, sec };
}

function wheel(x, r, z, s) {
  const o = [], w = .1, tyre = new THREE.LatheGeometry([[r * .66, -w / 2], [r * .93, -w / 2], [r, -w / 2 + .018], [r, w / 2 - .018], [r * .93, w / 2], [r * .66, w / 2]].map((p) => new THREE.Vector2(...p)), 18);
  const put = (g) => at(g, x, r, z, 0, 0, -Math.PI / 2 * s);
  o.push(part(put(tyre), { ...RUBBER, crease: .7 }), part(put(cyl(r * .68, r * .68, .03, 16).translate(0, .005, 0)), { color: '#1c1e24', metal: .7, rough: .5 }), part(put(new THREE.TorusGeometry(r * .66, .009, 4, 18).rotateX(Math.PI / 2).translate(0, w / 2 - .008, 0)), ALLOY));
  for (let i = 0; i < 5; i++) { const g = rbox(r * .15, .016, r * .6, .005).translate(0, w / 2 - .02, r * .34).rotateY(i * Math.PI * .4); o.push(part(put(g), ALLOY)); }
  o.push(part(put(cyl(r * .16, r * .18, .024, 8).translate(0, w / 2 - .014, 0)), CHROME)); return o;
}
const wheels = (S) => S.wheels.flatMap((f) => [-1, 1].flatMap((s) => wheel(s * (S.W - .062), S.r, -f, s)));
const sym = (fn) => [-1, 1].flatMap(fn);
const grille = (w, h, y, z, n) => [part(at(rbox(w, h, .02, .012), 0, y, z), { color: '#050608', rough: .4 }), ...Array.from({ length: n }, (_, i) => part(at(box(w * .92, .004, .008), 0, y - h / 2 + (i + 1) * h / (n + 1), z - .012), CHROME))];

export function sedan() {
  const S = { L: 1.84, W: .425, y0: .1, r: .132, wheels: [-.56, .575], step: .06, roof: .76, green: .17, plan: [[-.92, .88], [-.72, .97], [-.3, 1], [.4, 1], [.72, .97], [.92, .84]], belt: [[-.92, .405], [.5, .385], [.92, .34]],
    top: [[-.92, .37], [-.88, .42], [-.6, .435], [-.27, .6], [-.08, .628], [.1, .622], [.46, .412], [.52, .4], [.8, .365], [.89, .325], [.92, .28]], glass: [[-.54, -.27], [.145, .43]], side: [[-.44, -.13], [-.1, .29]], seams: [-.4, -.115, .33], handles: [-.33, -.03] };
  const { parts: p } = body(S), h = S.L / 2;
  p.push(...wheels(S), ...grille(.36, .07, .225, -h + .004, 4));
  p.push(...sym((s) => [part(at(rbox(.15, .05, .07, .02), s * .275, .29, -h + .052, .25, -s * .42), LAMP), part(at(rbox(.12, .014, .02, .006), s * .25, .25, -h + .012, 0, -s * .2), { color: '#fff', glow: '#cfe2ff', glowK: 4 }), part(at(rbox(.17, .045, .05, .016), s * .27, .355, h - .038, 0, s * .28), TAIL), part(at(rbox(.075, .05, .05, .018), s * .455, .435, -.33), PAINT), part(at(box(.055, .034, .006), s * .457, .435, -.303), CHROME), part(at(rbox(.09, .035, .03, .012), s * .3, .165, -h + .025, 0, -s * .3), TRIM), part(at(cyl(.02, .02, .05, 8), s * .22, .115, h - .01, Math.PI / 2), CHROME)]));
  p.push(part(at(rbox(.6, .035, .05, .014), 0, .115, -h + .03), TRIM), part(at(rbox(.62, .06, .05, .02), 0, .13, h - .025), TRIM), part(at(rbox(.17, .045, .008, .003), 0, .25, h + .002), PLATE), part(at(rbox(.46, .012, .02, .005), 0, .315, -h + .004), { color: '#eaf3ff', glow: '#dcebff', glowK: 3.2 }), part(at(rbox(.34, .012, .52, .02, 2), 0, .632, .1), GLASS), part(at(box(.4, .006, .012), 0, .352, h - .012), TAIL), part(at(rbox(.02, .04, .06, .008), 0, .645, .2), TRIM));
  return merge(p);
}
export function suv() {
  const S = { L: 1.84, W: .435, y0: .135, r: .15, wheels: [-.56, .57], step: .06, roof: .83, green: .2, flare: true, plan: [[-.92, .94], [-.7, 1], [.6, 1], [.92, .88]], belt: [[-.92, .5], [.5, .475], [.92, .43]],
    top: [[-.92, .56], [-.89, .66], [-.8, .73], [-.4, .75], [.08, .745], [.4, .505], [.46, .49], [.8, .465], [.89, .42], [.92, .36]], glass: [[.12, .38]], side: [[-.8, -.5], [-.46, -.12], [-.09, .24]], seams: [-.48, -.105, .3], handles: [-.4, -.02] };
  const { parts: p } = body(S), h = S.L / 2;
  p.push(...wheels(S), ...grille(.4, .1, .29, -h + .004, 3));
  p.push(...sym((s) => [part(at(rbox(.13, .055, .07, .02), s * .295, .37, -h + .048, .2, -s * .4), LAMP), part(at(cyl(.022, .022, .03, 10), s * .3, .2, -h + .03, Math.PI / 2), { ...LAMP, glowK: 2 }), part(at(rbox(.055, .16, .05, .016), s * .375, .47, h - .03, 0, s * .2), TAIL), part(at(rbox(.075, .06, .055, .02), s * .47, .53, -.27), PAINT), part(at(rbox(.022, .022, .95, .008), s * .31, .775, .3), CHROME), ...[-.1, .7].map((z) => part(at(box(.02, .03, .03), s * .31, .755, z), TRIM))]));
  p.push(part(at(rbox(.66, .15, .02, .02), 0, .6, h - .022, -.12), GLASS), part(at(rbox(.7, .07, .05, .02), 0, .165, -h + .025), TRIM), part(at(rbox(.74, .08, .05, .02), 0, .175, h - .02), TRIM), part(at(rbox(.17, .045, .008, .003), 0, .37, h + .003), PLATE), part(at(rbox(.52, .013, .02, .005), 0, .405, -h + .006), { color: '#eaf3ff', glow: '#dcebff', glowK: 3.2 }), part(at(rbox(.6, .02, .1, .008), 0, .735, h - .06), PAINT));
  return merge(p);
}
export function van() {
  const S = { L: 2.84, W: .435, y0: .12, r: .145, wheels: [-.86, .92], step: .1, roof: .9, green: .3, lit: true, plan: [[-1.42, .96], [-1.2, 1], [1.05, 1], [1.42, .86]], belt: [[-1.42, .5], [.9, .5], [1.42, .42]],
    top: [[-1.42, .84], [-1.38, .9], [-1.2, .915], [.7, .915], [.86, .885], [1.2, .53], [1.27, .505], [1.36, .46], [1.4, .41], [1.42, .36]], glass: [[.87, 1.17]], side: [[-1.32, -.92], [-.88, -.42], [-.38, .1], [.14, .52], [.57, .98]], seams: [.12, .55, 1.04], handles: [.2, .64] };
  const { parts: p } = body(S), h = S.L / 2;
  p.push(...wheels(S), ...grille(.42, .085, .27, -h + .004, 4));
  p.push(...sym((s) => [part(at(rbox(.13, .085, .07, .025), s * .29, .35, -h + .05, .25, -s * .4), LAMP), part(at(rbox(.05, .2, .04, .014), s * .385, .5, h - .022, 0, s * .15), TAIL), part(at(rbox(.05, .11, .05, .018), s * .485, .6, -.98), TRIM), part(at(rbox(.012, .022, 1.7, .005), s * .437, .4, .25), CHROME), part(at(rbox(.03, .025, 1.5, .01), s * .33, .935, .35), ALLOY), part(at(rbox(.35, .3, .02, .02), s * .185, .69, h - .012), GLASS)]));
  p.push(part(at(rbox(.7, .06, .05, .02), 0, .15, -h + .03), TRIM), part(at(rbox(.76, .07, .06, .02), 0, .16, h - .015), TRIM), part(at(box(.008, .7, .01), 0, .55, h + .001), GAP), part(at(rbox(.17, .045, .008, .003), 0, .3, h + .003), PLATE), part(at(rbox(.5, .014, .02, .005), 0, .41, -h + .006), { color: '#eaf3ff', glow: '#dcebff', glowK: 3.2 }), part(at(rbox(.42, .07, .4, .03, 2), 0, .945, 1), { color: '#d7dbe0', rough: .5 }), ...[0, 1, 2, 3].map((i) => part(at(box(.3, .006, .03), 0, .982, .88 + i * .07), TRIM)));
  return merge(p);
}
export function bus() {
  const S = { L: 3.84, W: .445, y0: .12, r: .155, wheels: [-1.12, 1.2], step: .14, roof: .95, green: .4, lit: true, skirt: true, soft: .03, plan: [[-1.92, .97], [-1.8, 1], [1.8, 1], [1.92, .95]], belt: [[-1.92, .45], [1.92, .45]],
    top: [[-1.92, .95], [-1.88, 1], [-1.75, 1.015], [1.78, 1.015], [1.88, .995], [1.92, .94]], glass: [], side: [[-1.78, -1.3], [-1.27, -.79], [-.76, -.28], [-.25, .23], [.26, .74], [1.0, 1.36], [1.62, 1.86]], seams: [.78, .97, 1.4, 1.6] };
  const { parts: p } = body(S), h = S.L / 2;
  p.push(...wheels(S), part(at(rbox(.8, .45, .05, .05, 2), 0, .665, -h + .012), GLASS), part(at(rbox(.66, .1, .03, .02), 0, .905, -h + .004), { color: '#0c0700', glow: '#ff9c12', glowK: .5 }));
  for (let i = 0; i < 9; i++) p.push(part(at(box(.034 + (i % 3) * .012, .045, .006), -.24 + i * .06, .905, -h - .012), { color: '#402000', glow: '#ffa21a', glowK: 3 })); // LED route
  p.push(...sym((s) => [part(at(rbox(.16, .07, .05, .025), s * .31, .28, -h + .012, 0, -s * .15), { color: '#0b0c10', rough: .3 }), ...[0, 1].map((k) => part(at(cyl(.026, .026, .02, 12), s * (.27 + k * .075), .28, -h - .014, Math.PI / 2), LAMP)), part(at(rbox(.05, .26, .03, .014), s * .385, .62, h - .004), TAIL), part(at(rbox(.05, .05, .03, .012), s * .385, .42, h - .004), AMBER), part(at(cyl(.01, .01, .16, 6), s * .47, .86, -h - .02, 0, 0, s * .7), TRIM), part(at(rbox(.05, .15, .05, .018), s * .52, .75, -h - .04), TRIM), part(at(rbox(.006, .03, 3.5, .002), s * .4465, .37, 0), { color: '#f2f2ee', rough: .4 }), part(at(rbox(.03, .025, 3.1, .01), s * .36, 1.025, 0), TRIM), ...[-1.4, -.2, .9].map((z) => part(at(box(.006, .02, .05), s * .447, .22, z), AMBER))]));
  p.push(part(at(rbox(.62, .3, .02, .03), 0, .78, h - .004), GLASS), part(at(rbox(.62, .22, .02, .015), 0, .33, h - .002), { color: '#15161a', rough: .6 }), ...[0, 1, 2, 3, 4].map((i) => part(at(box(.54, .008, .012), 0, .26 + i * .035, h + .008), ALLOY)), part(at(rbox(.18, .05, .01, .004), 0, .53, h + .003), PLATE), part(at(rbox(.8, .06, .05, .02), 0, .15, -h + .012), TRIM), part(at(rbox(.8, .06, .05, .02), 0, .15, h - .012), TRIM));
  p.push(part(at(rbox(.6, .095, .78, .04, 2), 0, 1.06, 1.32), { color: '#d4d8dd', rough: .5 }), ...[0, 1].flatMap((k) => [part(at(cyl(.12, .12, .012, 16), 0, 1.112, 1.13 + k * .34), { color: '#22252c', rough: .6 }), part(at(box(.22, .006, .02), 0, 1.12, 1.13 + k * .34, 0, .6 + k), ALLOY)]), part(at(rbox(.62, .016, .02, .006), 0, .47, -h + .002), { color: '#eaf3ff', glow: '#dcebff', glowK: 3.2 }), ...[0, 1, 2].map((i) => part(at(rbox(.56, .018, .2, .008), 0, 1.03, .28 + i * .225), { color: '#10264f', rough: .12, metal: .6 })), ...sym((s) => [-1.3, -.75].map((z) => part(at(rbox(.09, .014, .46, .02), s * .345, 1.02, z), GLASS))), ...sym((s) => part(at(rbox(.012, .06, .5, .004), s * .15, .8, -h - .002, 0, 0, s * .9), TRIM)));
  return merge(p);
}

// ---- Helicopter (nose towards -Z). Rotor hub sits at y = 1.12.
export function heliBody() {
  const N = 16, M = 14, prof = lin([[-.62, .05], [-.5, .1], [-.2, .235], [.05, .275], [.3, .26], [.48, .19], [.57, .09], [.6, .01]]), mid = lin([[-.62, .66], [-.2, .52], [.1, .47], [.6, .4]]), pr = soft(prof, .05), md = soft(mid, .08), tris = [];
  const P = (i, j) => { const f = -.62 + 1.22 * i / N, a = j / M * Math.PI * 2, r = pr(f), y = Math.cos(a); return [Math.sin(a) * r * .92, md(f) + y * r * (y > 0 ? 1.12 : .92), -f]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const f = -.62 + 1.22 * (i + .5) / N, up = Math.cos((j + .5) / M * Math.PI * 2), m = (f > .2 && up > -.15 && f < .58) || (f > -.1 && f <= .13 && up > .05 && up < .8) ? GLASS : up < -.72 ? { color: '#eceff2', rough: .35 } : PAINT; const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); tris.push([...a, ...c, ...b, m], [...a, ...d, ...c, m]); }
  const p = [tagged(tris, .9)];
  p.push(part(at(cyl(.03, .085, .72, 10), 0, .665, .86, Math.PI / 2 - .06), PAINT), part(at(new THREE.TorusGeometry(.17, .034, 8, 22), 0, .74, 1.3, 0, Math.PI / 2), PAINT), part(at(cyl(.035, .035, .07, 10), 0, .74, 1.3, 0, 0, Math.PI / 2), ALLOY), ...[0, 1, 2, 3, 4].map((i) => part(at(box(.012, .3, .03).rotateY(.5).rotateX(i * .628), 0, .74, 1.3), TRIM)), part(at(rbox(.028, .26, .15, .01), 0, .98, 1.4, .5), PAINT), part(at(rbox(.42, .02, .1, .008), 0, .69, 1.08), PAINT), part(at(rbox(.24, .15, .5, .05, 2), 0, .84, .12), PAINT), part(at(cyl(.035, .045, .1, 8), .1, .85, .4, Math.PI / 2), TRIM), part(at(cyl(.025, .035, .26, 8), 0, 1, .02), ALLOY));
  p.push(...sym((s) => [part(at(cyl(.016, .016, 1.06, 7), s * .27, .035, 0, Math.PI / 2), ALLOY), part(at(cyl(.016, .016, .12, 7), s * .27, .065, -.565, .95), ALLOY), ...[-.24, .26].map((z) => part(at(cyl(.013, .013, .26, 6), s * .2, .14, z, 0, 0, s * .62), ALLOY)), part(at(rbox(.02, .02, .3, .006), s * .255, .4, .0), CHROME)]));
  p.push(part(at(new THREE.SphereGeometry(.035, 8, 6), 0, .235, -.34), LAMP), part(at(new THREE.SphereGeometry(.018, 6, 5), 0, 1.12, 1.47), { color: '#500', glow: '#ff1408', glowK: 6 })); return merge(p);
}
export const heliRotor = () => merge([...[0, 1, 2, 3].map((i) => part(at(rbox(.07, .012, .82, .004), 0, 0, -.42).rotateY(i * Math.PI / 2), TRIM)), ...[0, 1, 2, 3].map((i) => part(at(box(.07, .014, .07), 0, 0, -.8).rotateY(i * Math.PI / 2), { color: '#ffd21a', rough: .6 })), part(at(cyl(.05, .06, .05, 10), 0, 0, 0), ALLOY)]);
export const barrier = () => merge([part(at(rbox(.92, .1, .3, .03), 0, .05, 0), { color: '#8d8f94', rough: .9 }), part(at(rbox(.92, .3, .12, .03), 0, .22, 0), { color: '#e9e7e0', rough: .7 }), ...[-1, 0, 1].flatMap((i) => [-1, 1].map((s) => part(at(box(.15, .16, .006), i * .28, .26, s * .061), { color: '#e01f26', rough: .6 }))), part(at(rbox(.92, .02, .13, .008), 0, .375, 0), { color: '#e01f26', rough: .6 }), ...sym((s) => [part(at(cyl(.035, .035, .05, 10), s * .38, .41, 0), { color: '#613000', glow: '#ff9a10', glowK: 4 })])]);
