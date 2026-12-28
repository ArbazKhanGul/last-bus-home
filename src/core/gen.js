import { prepare, initial, send, movable, won, rollout, rng, ahead, occupancy, CAP, DX, DY } from './rules.js';

// Build one candidate level. Vehicles are placed so that each has a clear way out past the
// ones already there, so a full removal order always exists; the passenger queue is then
// written by actually playing one such order. Solvable by construction, then re-verified.
export function candidate(o, seed) {
  const R = rng(seed), ri = (n) => (R() * n) | 0;
  const { w, h } = o, occ = new Int8Array(w * h);
  const v = [], g = [];
  const cellsOf = (x, y, d, l) => Array.from({ length: l }, (_, k) => [x + (d & 1 ? k : 0), y + (d & 1 ? 0 : k)]);
  const free = (cs) => cs.every(([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !occ[y * w + x]);
  const clear = (x, y, d, l) => {
    if (d === 1) x += l - 1; if (d === 2) y += l - 1;
    for (;;) { x += DX[d]; y += DY[d]; if (x < 0 || y < 0 || x >= w || y >= h) return true; if (occ[y * w + x]) return false; }
  };
  const mark = (cs) => cs.forEach(([x, y]) => (occ[y * w + x] = 1));
  for (let i = 0; i < (o.garages || 0); i++) for (let t = 0; t < 200; t++) {
    const x = 1 + ri(w - 2), y = 1 + ri(h - 2), d = ri(4);
    const ox = d === 1 ? x + 1 : d === 3 ? x - 2 : x, oy = d === 2 ? y + 1 : d === 0 ? y - 2 : y;
    const cs = [[x, y], ...cellsOf(ox, oy, d, 2)];
    if (free(cs) && clear(ox, oy, d, 2)) { mark(cs); g.push([x, y, d, Array.from({ length: 2 + ri(o.garages > 1 ? 2 : 3) }, () => 0)]); break; }
  }
  // helicopters go in first, in the thick of it: they never need a way out
  for (let i = 0, t = 0; i < (o.air || 0) && t < 300; t++) {
    const d = ri(4), x = Math.round((w - 1) / 2 + (R() - .5) * w * .7), y = Math.round((h - 1) / 2 + (R() - .5) * h * .7), cs = cellsOf(x, y, d, 2);
    if (free(cs) && g.every((k) => { const [gx, gy, gd] = k; let px = gx, py = gy; for (;;) { px += DX[gd]; py += DY[gd]; if (px < 0 || py < 0 || px >= w || py >= h) return true; if (cs.some((c) => c[0] === px && c[1] === py)) return false; } })) { mark(cs); v.push([x, y, d, 2, 0, 0, 0, 1]); i++; }
  }
  if (v.length < (o.air || 0)) return null;
  const stored = g.reduce((n, k) => n + k[3].length, 0);
  for (let t = 0; t < 6000 && v.length + stored < o.n; t++) {
    const r = R(), l = r < o.mix[0] ? 2 : r < o.mix[0] + o.mix[1] ? 3 : 4, d = ri(4);
    // middle first: keeps outer vehicles in the way of inner ones
    const s = Math.min(1, 0.25 + t / 900);
    const x = Math.round((w - (d & 1 ? l : 1)) / 2 + (R() - 0.5) * w * s), y = Math.round((h - (d & 1 ? 1 : l)) / 2 + (R() - 0.5) * h * s);
    const cs = cellsOf(x, y, d, l);
    if (free(cs) && clear(x, y, d, l)) { mark(cs); v.push([x, y, d, l, 0]); }
  }
  if (v.length + stored < o.n) return null;
  // colours: spread evenly, shuffled
  const total = v.length + stored, pool = Array.from({ length: total }, (_, i) => i % o.colors);
  for (let i = total - 1; i > 0; i--) { const j = ri(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  v.forEach((a) => (a[4] = pool.pop())); g.forEach((k) => (k[3] = k[3].map(() => pool.pop())));

  const lvl = { w, h, b: o.bays, v, g, q: [] };
  const P = prepare(lvl), S = initial(P), sol = [], q = [];
  const bays = [];
  let guard = 0;
  const emit = () => {
    // passengers of a colour always fill the earliest vehicle of that colour
    const cols = [...new Set(bays.map((b) => b.c))], c = cols[ri(cols.length)], b = bays.find((k) => k.c === c);
    const n = Math.min(b.left, 1 + ri(o.run));
    const last = q[q.length - 1];
    if (last && last[0] === c) last[1] += n; else q.push([c, n]);
    b.left -= n; if (!b.left) bays.splice(bays.indexOf(b), 1);
  };
  while (sol.length < total && guard++ < 5000) {
    if (bays.length < o.tight && (bays.length < 1 || R() < o.push)) {
      const m = movable(P, S); if (!m.length) return null;
      const id = m[ri(m.length)];
      sol.push(id); bays.push({ c: P.vs[id].c, left: P.vs[id].cap });
      S.bays.fill(null); send(P, S, id, false); // geometry only: queue is still empty here
    } else emit();
  }
  while (bays.length) emit();
  lvl.q = q;
  // locks: only on vehicles that the solution frees after enough departures
  if (o.locks || o.mystery) {
    const P2 = prepare(lvl), S2 = initial(P2), when = {};
    for (const id of sol) { when[id] = S2.departed; if (!send(P2, S2, id, false)) return null; }
    const idx = v.map((_, i) => i).sort(() => R() - 0.5);
    let L = o.locks || 0, M = o.mystery || 0;
    for (const i of idx) {
      if (v[i][7]) continue;
      if (L && when[i] >= 2) { v[i][6] = Math.min(9, Math.max(2, when[i] - ri(3))); v[i][5] = 0; L--; } else if (M && ahead(P2, occupancy(P2, initial(P2)), P2.vs[i]).by !== -1) { v[i][5] = 1; M--; }
    }
    if (L || M) return null;
  }
  lvl.sol = sol;
  // road barriers: on a free cell that really is in somebody's way, and down before the solution needs it
  if (o.barriers) {
    lvl.k = []; const P3 = prepare(lvl), occ0 = occupancy(P3, initial(P3));
    for (let t = 0; t < 60 && lvl.k.length < o.barriers; t++) {
      const x = ri(w), y = ri(h), n = 2 + ri(5);
      if (occ0[y * w + x] !== -1 || lvl.k.some((b) => b[0] === x && b[1] === y)) continue;
      const inWay = P3.vs.some((q) => { if (q.air || q.g >= 0) return false; const hz = q.d & 1; return hz ? q.y === y && (q.d === 1 ? x > q.x : x < q.x) : q.x === x && (q.d === 2 ? y > q.y : y < q.y); });
      if (!inWay) continue; lvl.k.push([x, y, n]); if (!verify(lvl)) lvl.k.pop();
    }
    if (lvl.k.length < o.barriers) return null;
  }
  // closed bay and U-turn vehicles: added only where the known solution still works
  if (o.shut) { for (const n of [2, 3, 4, 5, 6, 7].sort(() => R() - .5)) { lvl.shut = n; if (verify(lvl)) break; delete lvl.shut; } if (!lvl.shut) return null; }
  if (o.flips) {
    let F = o.flips; for (const i of v.map((_, k) => k).sort(() => R() - .5)) { const a = v[i]; if (!F) break; if (a[5] || a[6] || a[7] || a[3] > 3) continue; a[5] = 0; a[6] = 0; a[7] = 0; a[8] = 1; if (verify(lvl)) F--; else a.length = 5; }
    if (F) return null;
  }
  return verify(lvl) ? lvl : null;
}

export function verify(lvl) {
  const P = prepare(lvl), S = initial(P);
  for (const id of lvl.sol) { if (won(P, S)) return false; if (!send(P, S, id, false)) return false; }
  return won(P, S) && S.departed === P.vs.length && P.queue.length === P.trav + P.vs.reduce((n, v) => n + v.cap, 0);
}

/** Share of simulated, reasonably careful players who clear the level first try with no help. */
export function winRate(lvl, n, seed = 7) {
  const P = prepare(lvl), S = initial(P), R = rng(seed);
  let k = 0; for (let i = 0; i < n; i++) k += rollout(P, S, R, 0.85);
  return k / n;
}

export const MODES = { easy: { n: 13, colors: 5, target: .85 }, medium: { n: 19, colors: 6, target: .55 }, hard: { n: 25, colors: 8, target: .2 } };
/** Endless mode: build a fresh, verified-winnable level on the phone in a few hundred milliseconds. */
export function freshLevel(mode, seed, ms = 450) {
  const m = MODES[mode], R = rng(seed), end = Date.now() + ms, big = m.n > 16; let best = null, err = 9;
  const o = { w: big ? 8 : 7, h: big ? 9 : 8, n: m.n, colors: m.colors, bays: 5, mix: [.45, .33], run: 3, push: mode === 'hard' ? .65 : .45, mystery: mode === 'easy' ? 0 : (R() * 4) | 0, garages: mode === 'easy' ? 0 : (R() * 2) | 0, locks: mode === 'hard' ? (R() * 3) | 0 : 0, air: (R() * 3) | 0, barriers: mode === 'easy' ? 0 : (R() * 2) | 0 };
  // a fixed number of tries keeps the daily puzzle identical on every phone
  for (let s = 0; s < 400 && (ms ? Date.now() < end || !best : s < 60 || !best); s++) {
    o.tight = 3 + (s % 3); const c = candidate(o, (seed * 7919 + s * 31) >>> 0); if (!c) continue; const r = winRate(c, 60), e = Math.abs(r - m.target); if (e < err) { err = e; best = c; best.r = r; } if (err < .04) break;
  }
  best.hard = best.r < .22 ? 2 : best.r < .42 ? 1 : 0; return best;
}
