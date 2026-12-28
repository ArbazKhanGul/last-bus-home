import * as THREE from 'three';
import * as R from './core/rules.js';
import LEVELS from './core/levels.json';
import GOALS from './core/goals.json';
import { layout } from './render/city.js';
import { LEN, ROOF, styleOf } from './render/vehicles.js';
import { play, buzz, setPlace } from './audio.js';
import { THEMES } from './render/themes.js';
import { GATES } from './render/places.js';

export { LEVELS, GOALS };
const SP = .385, WALK = 3, UP = new THREE.Color(), HEAD = new THREE.Color('#ffe9c4');
const ease = (t) => t * t * (3 - 2 * t), rnd = (a, b) => a + Math.random() * (b - a);

/** Polyline with rounded corners, sampled by arc length. */
function makePath(pts, rad) {
  const o = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], [cx, cz] = pts[i + 1], l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz); if (l1 < .01 || l2 < .01) continue;
    const r = Math.min(rad, l1 / 2, l2 / 2), p = [bx - (bx - ax) / l1 * r, bz - (bz - az) / l1 * r], q = [bx + (cx - bx) / l2 * r, bz + (cz - bz) / l2 * r];
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; o.push([u * u * p[0] + 2 * u * t * bx + t * t * q[0], u * u * p[1] + 2 * u * t * bz + t * t * q[1]]); }
  }
  o.push(pts[pts.length - 1]); const s = [0]; for (let i = 1; i < o.length; i++) s.push(s[i - 1] + Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]));
  return { o, s, len: s[s.length - 1], at(d) { d = Math.max(0, Math.min(this.len, d)); let i = 1; while (i < s.length - 1 && s[i] < d) i++; const t = (d - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1]); return [o[i - 1][0] + (o[i][0] - o[i - 1][0]) * t, o[i - 1][1] + (o[i][1] - o[i - 1][1]) * t]; } };
}

/** Walk along a 3D polyline: writes x, y, z and the way to face. Returns true at the end. */
function stroll(p, pts, d) {
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d < l || i === pts.length - 1) { const u = Math.min(1, d / Math.max(l, .001)); p.x = a[0] + (b[0] - a[0]) * u; p.y = a[1] + (b[1] - a[1]) * u; p.z = a[2] + (b[2] - a[2]) * u; if (Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]) > .02) p.want = Math.atan2(a[0] - b[0], a[2] - b[2]); return d >= l; } d -= l; }
}
const lvlOf = (own, spec, i) => (own ? spec.lvl : LEVELS[i]);
export class Game {
  constructor(stage, ui) { this.stage = stage; this.ui = ui; this.views = []; this.people = []; this.ready = false; }

  /** spec: a level index, or {lvl, theme, kind, log, open} for daily, free ride and replays */
  async start(spec) {
    const own = typeof spec === 'object', i = own ? spec.index ?? -1 : spec; this.spec = spec; this.kind = own ? spec.kind : 'level'; this.theme = own ? spec.theme : (i / 10 | 0) % THEMES.length; this.auto = own && spec.log ? spec.log.slice() : null; this.autoT = 1.6; this.log = []; this.cargo = []; this.combo = 0; this.comboT = 0; this.plan = lvlOf(own, spec, i).sol?.slice() || null; this.bonus = 0; this.best = 0; this.time = 0; this.peaks = []; this.lifting = false;
    this.ready = false; this.index = i; const lvl = own ? spec.lvl : LEVELS[i]; this.P = R.prepare(lvl); this.lvl = lvl; const L = this.L = layout(this.P); this.S = R.initial(this.P, own && spec.open ? 1 : 0); L.open = !!(own && spec.open); this.gt = L.gt = (this.kind !== 'garage' && GATES[THEMES[this.theme].id]) || null; this.hist = []; this.helps = 0; this.moves = 0; this.done = false; this.hintId = -1; this.fireT = 0; this.ev = []; this.next = 0;
    this.views = []; this.people = [];
    await this.stage.load(this.P, L, this.theme, own ? spec.seed || 7 : i); setPlace(THEMES[this.theme].id); { const k = this.kind + i + this.theme; this.arrive = !!this.gt && this.kind !== 'replay' && this.seen !== k; this.seen = k; if (this.arrive) this.stage.peekT = this.gt.wait + 2.6; else if (this.gt) this.stage.city.tIn = this.stage.t - 9; } this.strollers(); this.sync(true); this.ready = true; this.ui.onState(this);
  }

  /** Snap every object to the logical state (used on start and after undo). */
  sync(intro) {
    const { P, S, L } = this; this.cargo = []; this.blocks = P.blocks.map((b) => ({ x: L.cx(b.x), y: b.n > S.departed ? 0 : -.6, z: L.cz(b.y), rot: (b.x + b.y) & 1 ? 0 : Math.PI / 2, n: b.n })).concat(P.shut ? [.75, 3].map((q) => ({ x: L.bayX(P.bays - 1), y: P.shut > S.departed ? 0 : -.6, z: L.zBay + q, rot: 0, n: P.shut })) : []).concat(P.trav && this.gt ? [{ gate: true, x: this.gt.bar[0], y: -.6, z: this.gz(this.gt.bar[1]), rot: 0, n: P.gate }] : []); this.ev = []; this.next = 0; this.docked = new Array(L.slots).fill(null);
    this.views = P.vs.map((v) => {
      const d = R.dirOf(S, v), o = { id: v.id, air: v.air, flip: v.flip, style: styleOf(v), spin: v.id, sp: 0, l: v.l, c: v.c, d, x: 0, y: 0, z: 0, rot: -d * Math.PI / 2, pitch: 0, roll: 0, sx: 1, sy: 1, visible: false, hidden: false, lock: 0, hi: 0, st: 'gone', n: 0, land: 0, sq: 0, order: -1 };
      if (S.st[v.id] === R.LOT) { this.home(o, v); o.visible = true; o.st = 'lot'; if (intro) o.drop = -.12 - (v.x + v.y) * .045; }
      return o;
    });
    S.bays.forEach((b, i) => { if (!b) return; const o = this.views[b.id]; o.visible = true; o.st = 'bay'; o.bay = i; o.n = o.land = b.n; o.rot = 0; o.x = L.bayX(i); o.z = L.zBay + LEN[o.l] / 2 + .06; o.sp = o.air ? 1 : 0; this.docked[i] = o.id; });
    this.people = []; this.tail = S.q; this.fill(true); this.flags(); this.aboard = P.queue.slice(0, S.q).filter((c) => c === R.TRAV).length;
    // first time on this level: everybody walks out of the plane or train and lines up
    if (intro && this.arrive) { const g = this.gt, o = this.way(g.out); this.people.forEach((p, k) => { p.in = o; p.gd = -(g.wait + k * .085) * WALK; }); }
  }
  home(o, v) { const hz = v.d & 1, k = (v.l - 1) / 2; o.x = this.L.cx(v.x + (hz ? k : 0)); o.z = this.L.cz(v.y + (hz ? 0 : k)); o.y = 0; }
  flags() {
    const { P, S } = this, occ = R.occupancy(P, S);
    for (const v of P.vs) { const o = this.views[v.id]; if (S.st[v.id] !== R.LOT) { o.lock = 0; o.hidden = false; continue; } if (v.flip) this.turn(o, R.dirOf(S, v)); o.lock = R.locked(S, v) ? v.lock - S.departed : 0; const h = v.mystery && !v.air && R.ahead(P, occ, v).by !== -1; if (o.hidden && !h) { o.sq = 1; this.burst(o.x, .9, o.z, this.stage.veh.colors[v.c], 10); } o.hidden = h; }
    this.stage.veh.extra = P.garages.map((g) => ({ x: this.L.cx(g.x), y: .83, z: this.L.cz(g.y) + .06, n: g.ids.filter((i) => S.st[i] === R.STORED).length })).concat(P.blocks.filter((b) => b.n > S.departed).map((b) => ({ x: this.L.cx(b.x), y: .5, z: this.L.cz(b.y), n: b.n - S.departed }))).concat(P.shut > S.departed ? [{ x: this.L.bayX(P.bays - 1), y: .5, z: this.L.zBay + 3, n: P.shut - S.departed }] : []);
  }
  /** U-turn vehicles hop round to face the other way. */
  turn(o, d) { if (o.d === d || o.st !== 'lot' && o.st !== 'bump') return; o.d = d; o.tt = 0; o.r1 = o.rot; if (this.ready && !this.turned) { this.turned = true; play('tap'); } }
  square(o) { if (o.tt == null) return; o.tt = null; o.rot = -o.d * Math.PI / 2; o.y = 0; }
  gz(z) { return this.L.zPave - 2.75 + z; }
  way(a) { return a.map(([x, y, z]) => [x, y, this.gz(z)]); }
  qpos(s) {
    if (this.gt) { const e = this.gt.end, w = this.L.qHalf + e, r = Math.min(2, Math.floor(s / w)), q = s - r * w; return [r & 1 ? e - w + q : e - q, this.L.zPave - .46 - r * .52, r & 1 ? Math.PI / 2 : -Math.PI / 2]; }
    const { L } = this, w = L.qHalf, z = L.zPave - .46, rows = [w, 2 * w, 2 * w, 2 * w]; let r = 0; while (r < 3 && s > rows[r]) { s -= rows[r]; r++; }
    const x = r === 0 ? s : r & 1 ? w - s : -w + s; return [x, z - r * .52, r & 1 ? Math.PI / 2 : -Math.PI / 2];
  }
  fill(snap) {
    const { P } = this, max = this.gt ? Math.floor((this.L.qHalf + this.gt.end) * 3 / SP) : Math.min(74, Math.floor(this.L.qHalf * 5 / SP)); const wait = this.people.filter((p) => p.st === 'q').length;
    for (let k = wait; k < max && this.tail < P.queue.length; k++, this.tail++) { const i = this.tail, s = snap ? (i - this.shown()) * SP : (k + 6) * SP, [x, z] = this.qpos(s); this.people.push({ i, c: P.queue[i], st: 'q', s, x, y: .1, z, rot: 0, ph: rnd(0, 6), walk: 0, look: (i * 7 + 3) % 30, s0: 0, sc: rnd(1.12, 1.28), t: 0 }); if (this.gt && !snap) { const p = this.people[this.people.length - 1]; p.in = this._hall ??= this.way([this.gt.hall]); p.gd = 0; } }
  }
  shown() { const b = this.ev.find((e) => e.t !== 'depart'); return b ? b.p : this.S.q; }

  pickAt(cx, cy) {
    let best = null, bd = .62; for (const v of this.views) { if (v.st !== 'lot' || v.drop < 0) continue; const w = this.stage.pick(cx, cy, v.l === 2 ? .35 : .55), L2 = LEN[v.l] / 2, hz = v.d & 1; const dx = Math.max(0, Math.abs(w.x - v.x) - (hz ? L2 : .43)), dz = Math.max(0, Math.abs(w.z - v.z) - (hz ? .43 : L2)), d = Math.hypot(dx, dz) + .001 * Math.hypot(w.x - v.x, w.z - v.z); if (d < bd) { bd = d; best = v; } }
    return best;
  }
  tap(cx, cy) {
    if (!this.ready || this.done) return; this.stage.peekT = 0; const v = this.pickAt(cx, cy);
    if (!v) { const e = this.stage.city.extraPos, w = this.stage.pick(cx, cy, .1); if (!this.L.open && Math.abs(w.x - e.x) < .7 && Math.abs(w.z - e.z) < 2.1) this.ui.askBay(); return; }
    if (this.lifting) { this.ui.liftDone(this.airlift(v)); return; }
    this.sendView(v);
  }
  sendView(o) {
    if (o.st !== 'lot') return;
    const { P, S, L } = this, v = P.vs[o.id];
    if (o.lock) { o.shake = .35; play('no'); buzz(20); this.ui.toast(`Unlocks after ${o.lock} more departure${o.lock > 1 ? 's' : ''}`); return; }
    this.square(o); const a = R.ahead(P, R.occupancy(P, S), v, o.d);
    if (a.by !== -1 && !o.air) { o.st = 'bump'; o.bt = 0; o.bd = a.free + .1; o.hit = a.by; play('tap'); return; }
    if (S.bays.indexOf(null) < 0) { o.shake = .35; play('no'); buzz(30); this.ui.toast('Every bay is taken'); return; }
    this.commit(o, false);
  }
  commit(o, lift) {
    const { P, S } = this; this.square(o); this.turned = false; this.peaks.push(S.bays.filter(Boolean).length + 1); this.hist.push(R.clone(S)); this.log.push([o.id, lift]); this.moves++; if (this.plan && this.plan[0] === o.id) this.plan.shift(); else this.plan = null; const ev = R.send(P, S, o.id, true, lift); o.hi = 0; this.hintId = -1; play(lift || o.air ? 'heli' : 'go', o.l); buzz(14);
    for (const e of ev) {
      if (e.t === 'go') lift ? this.hoist(o, e.bay) : o.air ? this.fly(o, e.bay) : this.drive(o, e.bay);
      else if (e.t === 'spawn') { const n = this.views[e.id]; this.home(n, P.vs[e.id]); n.visible = false; n.st = 'spawn'; n.bt = -.45; }
      else this.ev.push(e);
    }
    this.flags(); this.stuck = R.stuck(P, S); this.ui.onState(this);
  }
  /** Power-up: a cargo helicopter pulls out any vehicle, blocked or locked. */
  airlift(o) {
    if (o.st !== 'lot') return false;
    if (this.S.bays.indexOf(null) < 0) { play('no'); this.ui.toast('Free a bay first'); return false; }
    this.lifting = false; this.helps++; this.commit(o, true); return true;
  }
  hoist(o, bay) { const s = o.x >= 0 ? 1 : -1; Object.assign(o, { st: 'hoist', bay, order: this.moves, bt: 0, x0: o.x, z0: o.z, r0: o.rot, sp: 0 }); o.ship = { x: s * 13, y: 6, z: -5, rot: s * 1.2, pitch: 0, roll: 0, s: 1.75, spin: 0, hook: [s * 13, 5.6, -5], to: [], sx: s * 13, side: s }; this.cargo.push(o.ship); }
  fly(o, bay) { Object.assign(o, { st: 'fly', bay, order: this.moves, bt: -.55, x0: o.x, z0: o.z, r0: o.rot }); }
  held(o) { return this.views.some((a) => a !== o && a.bay === o.bay && a.order < o.order && (MOVING.has(a.st) || a.st === 'bay')); }
  dock(o) { o.st = 'bay'; o.rot = 0; o.pitch = o.roll = 0; o.y = 0; o.x = this.L.bayX(o.bay); o.z = this.L.zBay + LEN[o.l] / 2 + .06; o.sq = 1; this.docked[o.bay] = o.id; if (this.ready) play('dock', o.air ? 2 : o.l, o.x); }
  dust(x, z, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = rnd(.3, .7), s = rnd(1.5, 3); this.stage.fx.emit({ x: x + Math.cos(a) * r, y: .1, z: z + Math.sin(a) * r, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: .2, drag: .93, size: .08, grow: .5, life: rnd(.4, .8), r: .6, gg: .6, b: .62, alpha: .1 }); } }
  /** Garage: one of each body style, parked in a fan on the empty lot. */
  showroom(dt) {
    if (!this.show) { const mk = (style, l, c, x, z, rot, air) => ({ id: 0, air: air ? 1 : 0, style, l, c, d: 0, x, y: 0, z, rot, pitch: 0, roll: 0, sx: 1, sy: 1, visible: true, hidden: false, lock: 0, hi: 0, spin: 0, sp: air ? 1 : 0 }); this.show = [mk('bus', 4, 2, -.9, .9, .62), mk('sedan', 2, 0, -.55, -2.1, .62), mk('suv', 2, 1, .95, -1.1, .62), mk('van', 3, 3, 1.5, 1.5, .62), mk('heli', 2, 5, -2.1, -1.9, .62, true)]; }
    for (const v of this.show) if (v.air) { v.spin += dt * 26; v.y = .75 + Math.sin(this.stage.t * 1.4) * .1; } return this.show;
  }
  strollers() { const L = this.L; this.walk = Array.from({ length: 9 }, (_, i) => { const s = i & 1 ? 1 : -1; return { x: s * (L.XR + 1.15 + (i % 3) * .5), y: .1, z: rnd(L.zAve + 2, L.ZR + 3), v: (i & 2 ? 1 : -1) * rnd(.45, .7), rot: 0, col: GREYS[i % 5], ph: rnd(0, 6), walk: 1, look: i * 5 + 1, s: rnd(1.12, 1.25), cheer: 0 }; }); }
  drive(o, bay) {
    const { L } = this, d = o.d, bx = L.bayX(bay), endZ = L.zBay + .06, half = LEN[o.l] / 2, fx = R.DX[d], fz = R.DY[d], pts = [[o.x - fx * 2.2, o.z - fz * 2.2], [o.x, o.z]];
    if (d === 0) pts.push([o.x, -L.ZR]); else if (d === 2) { const s = bx >= 0 ? 1 : -1; pts.push([o.x, L.ZR], [s * L.XR, L.ZR], [s * L.XR, -L.ZR]); } else pts.push([fx * L.XR, o.z], [fx * L.XR, -L.ZR]);
    pts.push([bx, -L.ZR], [bx, endZ - 2.5]); o.path = makePath(pts, .8); o.s = 2.2; o.end = o.path.len - 2.5 - half; o.v = 0; o.st = 'move'; o.bay = bay; o.order = this.moves; o.axle = half * .62; o.gate = o.path.len - 2.5 - 4.6 - half;
  }
  leave(o) { this.cheer(o); if (o.air) { this.docked[o.bay] = null; Object.assign(o, { st: 'flyout', bt: 0, x0: o.x, z0: o.z }); play('full', 0, o.x); play('heli', 0, o.x); buzz(24); this.burst(o.x, 1, o.z - .5, this.stage.veh.colors[o.c], 16); return; } const { L } = this, s = o.x >= 0 ? 1 : -1; o.path = makePath([[o.x, o.z + 2.2], [o.x, L.zAve], [s * 17, L.zAve]], 1.05); o.s = 2.2; o.end = o.path.len - .5; o.v = 0; o.st = 'leave'; this.docked[o.bay] = null; play('full', 0, o.x); play('go', o.l, o.x); buzz(24); this.burst(o.x, 1, o.z - .5, this.stage.veh.colors[o.c], 16); }

  cheer(o) { this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 4.5; this.best = Math.max(this.best, this.combo); if (this.combo > 1) { this.bonus = Math.min(20, this.bonus + this.combo - 1); play('combo', this.combo); } this.ui.onFull(this, o, this.combo); }
  burst(x, y, z, c, n, k = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = rnd(.8, 2.6) * k; this.stage.fx.emit({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rnd(1, 3) * k, g: 5, size: rnd(.035, .08), life: rnd(.4, .9), r: c.r * 3 + .3, gg: c.g * 3 + .3, b: c.b * 3 + .3, glow: true }); } }
  puff(o, n = 1) { const c = Math.sin(o.rot), k = Math.cos(o.rot), h = LEN[o.l] / 2; for (let i = 0; i < n; i++) this.stage.fx.emit({ x: o.x + c * h, y: .16, z: o.z + k * h, vx: c * .7 + rnd(-.2, .2), vz: k * .7 + rnd(-.2, .2), vy: rnd(.1, .4), size: .09, grow: .45, life: rnd(.4, .7), r: .45, gg: .47, b: .52, alpha: .12 }); }

  undo(n = 1) { if (!this.hist.length || this.done) return false; let s; while (n-- && this.hist.length) { s = this.hist.pop(); this.log.pop(); this.peaks.pop(); } this.plan = null; this.lifting = false; while (this.L.open && s.bays.length < this.P.bays + 1) s.bays.push(null); this.S = s; this.helps++; this.stuck = false; this.failShown = false; this.hintId = -1; this.sync(); play('undo'); this.ui.onState(this); return true; }
  solveFrom(S, ms = 60, min = 160) { return R.solve(this.P, S, ms, Math.random, min); }
  /** Free rescue: go back to the most recent position that can still be won. */
  rewind() { for (let k = 1; k <= this.hist.length; k++) { const s = R.clone(this.hist[this.hist.length - k]); if (this.L.open && s.bays.length < this.P.bays + 1) s.bays.push(null); const p = this.solveFrom(s); if (p) { this.undo(k); this.plan = p; return k; } } this.undo(this.hist.length); this.plan = this.lvl.sol.slice(); return -1; }
  /** plan = a winning route already proven from this exact position, so a hint can never lose it. */
  hint() { const p = this.plan?.length ? this.plan : (this.plan = this.solveFrom(this.S, 250, 500)); if (!p) return false; this.hintId = p[0]; this.helps++; play('hint'); return true; }
  openBay() { if (this.L.open) return false; this.L.open = true; this.S.bays.push(null); this.helps++; this.stuck = R.stuck(this.P, this.S); this.failShown = false; this.stage.city.paint(this.P, this.L, this.stage.T, this.stage.ground); play('hint'); const e = this.stage.city.extraPos; this.burst(e.x, .3, e.z, UP.set('#ffb020'), 26); this.ui.onState(this); return true; }
  /** Optional crown challenge of this level: [kind, value]. */
  get goal() { return this.kind === 'level' ? GOALS[this.index] : null; }
  goalState() { const g = this.goal; if (!g) return 0; const [k, n] = g; if (k === 'time') return this.time > n ? -1 : this.done ? 1 : 0; if (k === 'spare') return Math.max(0, ...this.peaks) > n ? -1 : this.done ? 1 : 0; return this.best >= n ? 1 : this.done ? -1 : 0; }
  get idle() { return !this.ev.length && this.views.every((v) => !MOVING.has(v.st) && !v.going) && this.people.every((p) => p.st === 'q'); }

  update(dt) {
    if (!this.views.length) return; const { L, P, S, stage } = this, t = stage.t; stage.beams.begin();
    for (const o of this.views) this.moveVehicle(o, dt, t);
    // boarding: strictly one queue, in order, only into parked vehicles
    this.next -= dt; while (this.ev.length && this.next <= 0) { const e = this.ev[0], v = this.views[e.id]; if (e.t === 'depart') { this.ev.shift(); v.going = true; continue; } const p = this.people.find((q) => q.i === e.p); if (p?.in) break; if (e.t === 'gate') { this.ev.shift(); this.next = Math.max(this.next, -.02) + .15; if (p) { p.st = 'gate'; p.in = [[p.x, p.y, p.z], ...this.way(this.gt.in)]; p.gd = 0; } this.fill(); this.ui.onQueue(this); continue; } if (this.docked[e.bay] !== e.id) break; this.ev.shift(); this.next = Math.max(this.next, -.02) + .085; if (p) { p.st = 'run'; p.t = 0; p.v = v; p.x0 = p.x; p.z0 = p.z; const sd = v.bay === 0 ? 1 : v.bay === L.slots - 1 || e.n & 1 ? -1 : 1; p.x1 = v.x + sd * (v.air ? .62 : .6); p.zk = L.zBay - .25; p.z1 = v.z - (v.air ? .1 : LEN[v.l] / 2 - (v.l === 2 ? .8 : .5 + (e.n % 3) * .16)); p.d1 = Math.hypot(p.x1 - p.x, p.zk - p.z); p.d2 = Math.abs(p.z1 - p.zk); p.dur = .42 + (p.d1 + p.d2) * .085; p.seat = e.n; } this.fill(); this.ui.onQueue(this); }
    if (this.moves && !this.done) this.time += dt; this.comboT -= dt; for (const c of this.cargo) if (c.exit) { c.t += dt; const k = c.t / 1.3; c.x = c.x0 + c.side * k * k * 13; c.y = c.y0 + k * 2.2; c.z = c.z0 - k * k * 6; c.pitch = -.3 * Math.min(1, k * 2); c.rot += (-c.side * 1.2 - c.rot) * Math.min(1, dt * 4); c.hook = [c.x, c.y - .15, c.z]; c.to = []; }
    for (const c of this.cargo) c.spin += dt * 34; this.cargo = this.cargo.filter((c) => !c.exit || c.t < 1.3);
    for (const b of this.blocks) { if (b.gate) { const shut = b.n > S.departed, g = shut && !this.people.some((p) => p.in && p.st === 'q' && p.gd < 0) && !this.arriving ? .1 : -.6; if (!shut && b.y > 0 && !b.down) { b.down = 1; play('gate'); this.burst(b.x, .4, b.z, UP.set('#7dffb0'), 14, .8); } b.y += Math.max(-dt * 1.1, Math.min(dt * 1.1, g - b.y)); continue; } const goal = b.n > S.departed ? 0 : -.6; if (b.y > goal) { if (!b.down) { b.down = 1; play('gate'); this.burst(b.x, .3, b.z, UP.set('#ffb040'), 8, .7); } b.y = Math.max(goal, b.y - dt * 1.1); } }
    if (this.auto && this.ready && !this.done) { this.autoT -= dt; const a = this.auto[0], v = a && this.views[a[0]]; if (a && this.autoT <= 0 && v.st === 'lot' && !(v.drop < 0) && S.bays.indexOf(null) >= 0) { this.auto.shift(); this.autoT = .95; stage.focus = v; this.commit(v, a[1]); } }
    for (const p of this.walk || []) { p.z += p.v * dt; p.ph += dt * 9; p.rot = p.v > 0 ? Math.PI : 0; if (p.z > L.ZR + 4 || p.z < L.zAve + 1.6) { p.v *= -1; p.z += p.v * dt * 2; } }
    const head = this.shown(); let w = 0; this.arriving = false;
    for (const p of this.people) {
      if (p.st === 'q') { const goal = (p.i - head) * SP, d = p.s - goal; const mv = Math.min(d, (1.2 + d * 5) * dt); p.s -= mv; p.walk += ((mv / dt > .3 ? 1 : 0) - p.walk) * Math.min(1, dt * 10); p.ph += dt * (p.walk > .1 ? 10 : 1.3); const [x, z, r] = this.qpos(p.s); p.x = x; p.z = z; const want = p.s < .2 ? Math.PI * .9 : r; p.rot += Math.atan2(Math.sin(want - p.rot), Math.cos(want - p.rot)) * Math.min(1, dt * 9); p.y = .1; p.s1 = p.sc * (1 + (p.walk < .1 ? Math.sin(p.ph) * .012 : 0)); p.hi = p.s < .2 ? .12 + .1 * Math.sin(t * 5) : 0;
        if (p.in) { p.gd += dt * WALK; p.hi = 0; if (p.gd < 0) p.s1 = .001; else { if (p.in.length > 1) this.arriving = true; (this._pt ??= []).length = 0; this._pt.push(...p.in, [x, .1, z]); const end = stroll(p, this._pt, p.gd); p.rot += Math.atan2(Math.sin(p.want - p.rot), Math.cos(p.want - p.rot)) * Math.min(1, dt * 14); p.walk = 1; p.ph += dt * 11; p.s1 = p.sc * Math.min(1, .4 + p.gd * 2); if (end) p.in = null; } } }
      else if (p.st === 'gate') { p.gd += dt * WALK * 1.25; const end = stroll(p, p.in, p.gd), g = p.in[p.in.length - 1], near = Math.hypot(g[0] - p.x, g[2] - p.z); p.rot += Math.atan2(Math.sin(p.want - p.rot), Math.cos(p.want - p.rot)) * Math.min(1, dt * 14); p.walk = 1; p.hi = 0; p.ph += dt * 13; p.s1 = p.sc * Math.min(1, .45 + near * 1.6); if (end) { p.dead = true; this.aboard++; play('board', 1 + this.aboard % 10, p.x); buzz(6); this.ui.onQueue(this); } }
      else { p.t += dt / p.dur; const k = Math.min(1, p.t), D = p.d1 + p.d2, m = Math.min(1, k / .86) * D, h = Math.max(0, (k - .86) / .14), v0 = p.v; let r;
        if (m < p.d1) { const u = m / p.d1; p.x = p.x0 + (p.x1 - p.x0) * u; p.z = p.z0 + (p.zk - p.z0) * u; r = Math.atan2(-(p.x1 - p.x0), -(p.zk - p.z0)); } else { p.x = p.x1; p.z = p.zk + (m - p.d1); r = Math.PI; }
        if (h > 0) { p.x = p.x1 + (v0.x - p.x1) * h * .75; r = Math.atan2(p.x1 - v0.x, 0) || 0; } p.y = p.z < L.zPave ? .1 : h > 0 ? Math.sin(h * 2.2) * .14 : 0; p.rot += Math.atan2(Math.sin(r - p.rot), Math.cos(r - p.rot)) * Math.min(1, dt * 14); p.walk = 1; p.cheer = 0; p.ph += dt * 15; p.s1 = p.sc * (1 - .5 * h); if (k >= 1) { p.dead = true; const v = p.v; v.land++; v.sq = 1; play('board', v.land, v.x); buzz(6); this.burst(v.x, .95, p.z, stage.veh.colors[v.c], 3, .7); this.ui.onQueue(this); } }
      p.s = p.s; w++;
    }
    if (this.people.some((p) => p.dead)) this.people = this.people.filter((p) => !p.dead);
    { // reused objects: a fresh one per person per frame made the garbage collector stutter on small phones
      const pp = (this._pp ??= []), out = (this._po ??= []); let k = 0; for (const p of this.people) { const o = (pp[k] ??= {}); o.x = p.x; o.y = p.y; o.z = p.z; o.rot = p.rot; o.c = p.c; o.ph = p.ph; o.walk = p.walk; o.cheer = p.cheer; o.look = p.look; o.s = p.s1 || p.sc; o.hi = p.hi; o.jump = p.jump; out[k++] = o; } if (this.walk) for (const w of this.walk) out[k++] = w; out.length = k; stage.people.update(out); }
    if (stage.mode === 'garage') { stage.veh.update(this.showroom(dt), false, [], []); return; }
    stage.veh.update(this.views, this.assist, this.cargo, this.blocks);
    if (this.stuck && !this.failShown && this.idle) { this.failShown = true; play('fail'); buzz(60); this.ui.onStuck(this); }
    if (!this.done && this.ready && R.won(P, S) && this.idle) { this.done = true; this.fireT = 3.6; { const k = this.kind !== 'garage' && stage.city.depart(); if (k) { stage.peekHold = true; play(k === 'plane' ? 'jetoff' : 'choo'); } } play('win'); buzz(80); this.ui.onWin(this); }
    if (this.fireT > 0) { this.fireT -= dt; this.fn = (this.fn || 0) - dt; if (this.fn <= 0) { this.fn = .22; const x = rnd(-4, 4), y = rnd(2.5, 4.5), z = rnd(-7, 1), c = stage.veh.colors[Math.random() * 8 | 0]; for (let i = 0; i < 38; i++) { const a = Math.random() * 6.28, b = Math.acos(rnd(-1, 1)), s = rnd(2.4, 3.4); stage.fx.emit({ x, y, z, vx: Math.sin(b) * Math.cos(a) * s, vy: Math.cos(b) * s, vz: Math.sin(b) * Math.sin(a) * s, g: 2, drag: .95, size: .075, life: rnd(.6, 1.2), r: c.r * 5 + .5, gg: c.g * 5 + .5, b: c.b * 5 + .5, glow: true }); } play('fire'); } }
  }
  moveVehicle(o, dt, t) {
    if (o.st === 'gone') return; const L = this.L; o.sq = Math.max(0, o.sq - dt * 6); const q = Math.sin(o.sq * Math.PI) * .07; o.sy = 1 - q; o.sx = 1 + q * .6; o.roll = 0; o.pitch = 0;
    o.hi = o.id === this.hintId ? .45 + .4 * Math.sin(t * 7) : 0;
    if (o.drop < 0) { o.drop += dt; o.y = 5; o.visible = false; if (o.drop >= 0) o.drop = .0001; return; }
    if (o.drop > 0) { o.visible = true; o.drop += dt * 2.6; const k = Math.min(1, o.drop); o.y = k < .7 ? 3.5 * (1 - (k / .7) ** 2) : Math.sin((k - .7) / .3 * Math.PI) * .16; if (k >= 1) { o.y = 0; o.drop = 0; o.sq = 1; } return; }
    if (o.shake > 0) { o.shake -= dt; o.roll = Math.sin(o.shake * 60) * .05; }
    if (o.tt != null && o.st === 'lot') { o.tt += dt * 2; const k = Math.min(1, o.tt); o.rot = o.r1 + Math.PI * ease(k); o.y = Math.sin(k * Math.PI) * 1.05; if (k >= 1) { this.square(o); o.sq = 1; } }
    if (o.st === 'spawn') { o.bt += dt * 1.7; const k = ease(Math.max(0, Math.min(1, o.bt))), v = this.P.vs[o.id]; this.home(o, v); const e = (1 - k) * 1.5; o.x -= R.DX[o.d] * e; o.z -= R.DY[o.d] * e; o.sx = .7 + .3 * k; o.sy = .7 + .3 * k; o.visible = o.bt > 0; if (k >= 1) { o.st = 'lot'; o.sq = 1; } return; }
    if (o.st === 'bump') { const sp = 1 / (.12 + o.bd * .07), was = o.bt; o.bt += dt * sp; const k = o.bt < 1 ? o.bt * o.bt : Math.max(0, 1 - (o.bt - 1) * .7), v = this.P.vs[o.id]; this.home(o, v); o.x += R.DX[o.d] * o.bd * ease(k); o.z += R.DY[o.d] * o.bd * ease(k); if (was < 1 && o.bt >= 1) { play('bump', o.l, o.x); buzz(28); this.stage.shake = .8; const h = this.views[o.hit]; if (h) { h.shake = .3; play('honk', h.l, h.x); } const fx = R.DX[o.d], fz = R.DY[o.d], hl = LEN[o.l] / 2; this.burst(o.x + fx * hl, .3, o.z + fz * hl, UP.set('#ffb040'), 9, .8); } if (o.bt > 1 + 1 / .7) { this.home(o, v); o.st = 'lot'; } return; }
    if (o.air) { if (o.st === 'lot') o.sp = Math.max(0, o.sp - dt); o.spin += dt * (o.sp * 32 + .5); }
    if (o.st === 'fly') {
      if (o.bt < 0) { o.bt += dt; o.sp = Math.min(1, o.sp + dt * 2); if (Math.random() < .5) this.dust(o.x, o.z, 1); return; }
      const nk = o.bt + dt / 1.7; o.bt = this.held(o) ? Math.min(nk, .68) : nk; const k = Math.min(1, o.bt), e = ease(Math.min(1, k / .8)), tx = L.bayX(o.bay), tz = L.zBay + LEN[2] / 2 + .06, head = Math.atan2(-(tx - o.x0), -(tz - o.z0)), turn = ease(Math.min(1, k / .3)) * (1 - ease(Math.max(0, (k - .55) / .4)));
      o.x = o.x0 + (tx - o.x0) * e; o.z = o.z0 + (tz - o.z0) * e; o.y = 3 * ease(Math.min(1, k / .3)) * (1 - ease(Math.max(0, (k - .7) / .3))) + Math.sin(t * 5) * .05 * turn; const base = k < .5 ? o.r0 : 0; o.rot = base + Math.atan2(Math.sin(head - base), Math.cos(head - base)) * turn; o.pitch = -.3 * Math.sin(Math.min(1, k / .8) * Math.PI); o.roll = Math.sin(t * 3) * .03 * turn; if (k > .8) this.dust(o.x, o.z, 1); if (k >= 1) this.dock(o); return;
    }
    if (o.st === 'flyout') { o.bt += dt / 1.9; const k = o.bt, s = o.x0 >= 0 ? 1 : -1; o.y = 4.6 * ease(Math.min(1, k * 1.5)); o.x = o.x0 + s * 13 * k * k * k; o.z = o.z0 - 7 * k * k; o.rot = -s * 1.25 * ease(Math.min(1, k * 1.6)); o.pitch = -.35 * ease(Math.min(1, k * 1.6)); o.roll = -s * .2 * k; if (k >= 1) { o.st = 'gone'; o.visible = false; this.flags(); } return; }
    if (o.st === 'hoist') {
      const c = o.ship, H = 4.7, rf = ROOF[o.style] || .95; let q = o.bt + dt; if (q > 3 && o.bt <= 3 && this.held(o)) q = 3; o.bt = q; const seg = (a, b) => ease(Math.max(0, Math.min(1, (q - a) / (b - a)))), tx = L.bayX(o.bay), tz = L.zBay + LEN[o.l] / 2 + .06, m = seg(2.05, 3);
      const a = seg(0, 1); o.x = o.x0 + (tx - o.x0) * m; o.z = o.z0 + (tz - o.z0) * m; o.y = 2.1 * seg(1.45, 2.1) * (1 - seg(3, 3.6)); o.rot = o.r0 + Math.atan2(Math.sin(-o.r0), Math.cos(-o.r0)) * m; const sw = Math.sin(t * 4.2) * .09 * Math.min(1, o.y); o.roll = sw; o.pitch = Math.cos(t * 3.4) * .05 * Math.min(1, o.y);
      c.x = q < 1 ? c.sx + (o.x - c.sx) * a : o.x; c.z = q < 1 ? -5 + (o.z + 5) * a : o.z; c.y = H + 1.3 * (1 - a) + Math.sin(t * 2.6) * .06; c.rot = c.side * 1.2 * (1 - a) + (Math.atan2(-(tx - o.x0), -(tz - o.z0)) * .6) * seg(1.9, 2.3) * (1 - seg(2.7, 3)); c.pitch = q < 1 ? -.3 * Math.sin(a * Math.PI) : -.2 * Math.sin(m * Math.PI); c.roll = Math.sin(t * 2.1) * .03;
      const cl = seg(1, 1.4), hy = q < 1.4 ? c.y - .15 + (o.y + rf + .55 - c.y + .15) * cl : o.y + rf + .55, X = Math.cos(o.rot), Z = Math.sin(o.rot), hl = LEN[o.l] * .3; c.hook = [o.x + sw * .8 * (o.y > 0 ? 1 : 0), hy, o.z]; if (q < 1) c.hook = [c.x, c.y - .15, c.z];
      c.to = q > 1.38 && q < 3.65 ? [[-.34, -hl], [.34, -hl], [-.34, hl], [.34, hl]].map(([u, w]) => [o.x + u * X + w * Z, o.y + rf - .03, o.z - u * Z + w * X]) : []; if (q > .7 && o.y < 1 && Math.random() < .7) this.dust(o.x, o.z, 1);
      if (q >= 3.65) { Object.assign(c, { exit: true, t: 0, x0: c.x, y0: c.y, z0: c.z }); this.dock(o); } return;
    }
    if (o.st === 'move' || o.st === 'leave') {
      let top = o.st === 'move' ? 12.5 : 11, lim = o.end; const hx = -Math.sin(o.rot), hz = -Math.cos(o.rot);
      if (o.st === 'move' && this.held(o)) lim = Math.min(lim, o.gate); // previous vehicle still pulling out
      for (const a of this.views) if (a !== o && (a.st === 'move' ? o.st === 'leave' ? false : a.order < o.order : a.st === 'leave' && o.st === 'leave' && a.s > o.s)) { const dx = a.x - o.x, dz = a.z - o.z, f = dx * hx + dz * hz, sd = Math.abs(dx * hz - dz * hx), gap = f - (LEN[a.l] + LEN[o.l]) / 2; if (f > 0 && sd < .7 && gap < 1.1) top = Math.min(top, Math.max(1.2, 12 * gap)); }
      const left = lim - o.s, vmax = Math.min(top, Math.sqrt(Math.max(0, left) * 2 * 17) + .25), v0 = o.v; o.v = vmax > o.v ? Math.min(vmax, o.v + 24 * dt) : vmax; o.s = Math.min(lim, o.s + o.v * dt); o.pitch = Math.max(-.05, Math.min(.05, (o.v - v0) / Math.max(dt, .004) * .0016));
      const ax = o.axle || LEN[o.l] * .31, f = o.path.at(o.s + ax), b = o.path.at(o.s - ax), pr = o.rot; o.x = (f[0] + b[0]) / 2; o.z = (f[1] + b[1]) / 2; o.rot = Math.atan2(b[0] - f[0], b[1] - f[1]); let dr = o.rot - pr; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); o.lean = (o.lean || 0) * .85 + dr / Math.max(dt, .004) * .012 * .15; o.roll = Math.max(-.07, Math.min(.07, -o.lean)); if (Math.random() < dt * 26) this.puff(o);
      if (o.s >= o.end - .02) { if (o.st === 'move') { o.st = 'bay'; o.rot = 0; o.x = L.bayX(o.bay); o.sq = 1; this.docked[o.bay] = o.id; if (this.ready) play('dock', o.air ? 2 : o.l, o.x); } else { o.st = 'gone'; o.visible = false; this.flags(); } }
    }
    if (o.st === 'bay' && o.going && o.land >= this.P.vs[o.id].cap) { o.going = false; this.leave(o); }
    const T = this.stage.T; if (T.night > .4 && o.st !== 'lot' && !o.air) { const fx = -Math.sin(o.rot), fz = -Math.cos(o.rot), h = LEN[o.l] / 2; HD.set(fx, -.12, fz).normalize(); HV.set(o.x + fx * h, .32, o.z + fz * h); this.stage.beams.add(HV, HD, 2.3, .62, HEAD, .14 * T.night); }
  }
}
const MOVING = new Set(['move', 'leave', 'fly', 'flyout', 'hoist']), GREYS = ['#59606f', '#8b8378', '#3f4d5e', '#a39c90', '#6d5b53'].map((c) => new THREE.Color(c));
const HD = new THREE.Vector3(), HV = new THREE.Vector3();
