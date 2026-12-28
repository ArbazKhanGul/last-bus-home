// Pure game rules. No rendering, no timing: the same code runs in the game,
// in the hint solver and in the offline level builder, so they can never disagree.

export const DX = [0, 1, 0, -1]; // 0 up, 1 right, 2 down, 3 left
export const DY = [-1, 0, 1, 0];
export const CAP = { 2: 4, 3: 6, 4: 10 }; // length in cells -> seats

export const AIR_CAP = 6; // helicopters: nothing on the ground can block them
/** Travellers: queue colour 8. They board the plane or train itself, once `gate` departures have been made. */
export const TRAV = 8;
export const LOT = 0, GONE = 1, STORED = 2;

/** Expand a level definition into immutable data shared by every state. */
export function prepare(level) {
  const vs = level.v.map((a, id) => ({ id, x: a[0], y: a[1], d: a[2], l: a[3], c: a[4], mystery: !!a[5], lock: a[6] || 0, air: !!a[7], flip: !!a[8], g: -1, cap: a[7] ? AIR_CAP : CAP[a[3]] }));
  const garages = (level.g || []).map((g, gi) => {
    const [x, y, d, colors] = g;
    const ids = colors.map((c) => {
      const id = vs.length;
      // outlet is the two cells in front of the mouth
      const ox = d === 1 ? x + 1 : d === 3 ? x - 2 : x;
      const oy = d === 2 ? y + 1 : d === 0 ? y - 2 : y;
      vs.push({ id, x: ox, y: oy, d, l: 2, c, mystery: false, lock: 0, g: gi, cap: CAP[2] });
      return id;
    });
    return { x, y, d, ids };
  });
  const queue = [];
  for (const [c, n] of level.q) for (let i = 0; i < n; i++) queue.push(c);
  return { w: level.w, h: level.h, bays: level.b, shut: level.shut || 0, gate: level.gate || 0, trav: queue.filter((c) => c === TRAV).length, vs, garages, queue, blocks: (level.k || []).map(([x, y, n]) => ({ x, y, n })) };
}

export function initial(P, extraBays = 0) {
  const st = P.vs.map((v) => (v.g >= 0 ? STORED : LOT));
  for (const g of P.garages) st[g.ids[0]] = LOT;
  const bays = new Array(P.bays + extraBays).fill(null); if (P.shut) bays[P.bays - 1] = false; // false = closed for roadworks, null = free
  return { st, bays, q: 0, departed: 0, clock: 0 };
}

export function clone(S) {
  return { st: S.st.slice(), bays: S.bays.map((b) => (b ? { ...b } : b)), q: S.q, departed: S.departed, clock: S.clock };
}

export function occupancy(P, S) {
  const o = new Int16Array(P.w * P.h).fill(-1);
  for (const v of P.vs) {
    if (S.st[v.id] !== LOT) continue;
    const hz = v.d & 1;
    for (let k = 0; k < v.l; k++) o[(v.y + (hz ? 0 : k)) * P.w + v.x + (hz ? k : 0)] = v.id;
  }
  P.garages.forEach((g, i) => (o[g.y * P.w + g.x] = -10 - i));
  P.blocks.forEach((b, i) => { if (b.n > S.departed) o[b.y * P.w + b.x] = -50 - i; });
  return o;
}

/** Way a vehicle points right now: U-turn vehicles flip on every departure. */
export const dirOf = (S, v) => (v.flip && S.departed & 1 ? (v.d + 2) & 3 : v.d);

/** Free cells ahead of a vehicle, and what stops it (-1 = nothing, way is clear). */
export function ahead(P, occ, v, d = v.d) {
  let x = v.x, y = v.y;
  if (d === 1) x += v.l - 1;
  if (d === 2) y += v.l - 1;
  let free = 0;
  for (;;) {
    x += DX[d]; y += DY[d];
    if (x < 0 || y < 0 || x >= P.w || y >= P.h) return { free, by: -1 };
    const o = occ[y * P.w + x];
    if (o !== -1) return { free, by: o };
    free++;
  }
}

export const locked = (S, v) => v.lock > S.departed;

export function movable(P, S) {
  const occ = occupancy(P, S), out = [];
  for (const v of P.vs) if (S.st[v.id] === LOT && !locked(S, v) && (v.air || ahead(P, occ, v, dirOf(S, v)).by === -1)) out.push(v.id);
  return out;
}

/** Board everyone who can board. Mutates S and appends events. */
function settle(P, S, ev) {
  for (;;) {
    if (S.q >= P.queue.length) return;
    const c = P.queue[S.q];
    if (c === TRAV) { if (S.departed < P.gate) return; ev?.push({ t: 'gate', p: S.q }); S.q++; continue; }
    let best = -1;
    S.bays.forEach((b, i) => {
      if (b && P.vs[b.id].c === c && (best < 0 || b.t < S.bays[best].t)) best = i;
    });
    if (best < 0) return;
    const b = S.bays[best];
    b.n++;
    ev?.push({ t: 'board', bay: best, id: b.id, p: S.q, n: b.n });
    S.q++;
    if (b.n >= P.vs[b.id].cap) {
      S.bays[best] = null;
      S.departed++;
      if (P.shut && S.departed === P.shut) S.bays[P.bays - 1] = null;
      ev?.push({ t: 'depart', bay: best, id: b.id, departed: S.departed });
    }
  }
}

/** Try to send a vehicle. `lift` = hoisted out by helicopter, so nothing can be in the way. Returns null when the move is illegal, else the event list (or true). */
export function send(P, S, id, wantEvents = true, lift = false) {
  const v = P.vs[id];
  if (S.st[id] !== LOT || (!lift && locked(S, v))) return null;
  if (!lift && !v.air && ahead(P, occupancy(P, S), v, dirOf(S, v)).by !== -1) return null;
  const bay = S.bays.indexOf(null);
  if (bay < 0) return null;
  const ev = wantEvents ? [] : null;
  S.st[id] = GONE;
  S.bays[bay] = { id, n: 0, t: S.clock++ };
  ev?.push({ t: 'go', id, bay });
  if (v.g >= 0) {
    const ids = P.garages[v.g].ids, next = ids[ids.indexOf(id) + 1];
    if (next !== undefined) {
      S.st[next] = LOT;
      ev?.push({ t: 'spawn', id: next, g: v.g });
    }
  }
  settle(P, S, ev);
  return ev || true;
}

export const won = (P, S) => S.q >= P.queue.length;
/** Stuck: nobody at the front can board and there is nowhere to send another vehicle. */
/** Travellers at the front of a closed gate: nobody behind them can move, so it can never open. */
export const gated = (P, S) => P.queue[S.q] === TRAV && S.departed < P.gate;
export const stuck = (P, S) => !won(P, S) && (gated(P, S) || S.bays.indexOf(null) < 0 || movable(P, S).length === 0);

/** One random playthrough by a player who looks at the front of the queue `care` of the time. */
export function rollout(P, S0, rnd, care, path) {
  const S = clone(S0);
  while (!won(P, S)) {
    if (S.bays.indexOf(null) < 0 || gated(P, S)) return false;
    const m = movable(P, S);
    if (!m.length) return false;
    let pick = -1;
    if (rnd() < care) {
      // seats already waiting, per colour
      const seats = {};
      for (const b of S.bays) if (b) seats[P.vs[b.id].c] = (seats[P.vs[b.id].c] || 0) + P.vs[b.id].cap - b.n;
      for (let i = S.q; i < P.queue.length && i < S.q + 26 && pick < 0; i++) {
        const c = P.queue[i];
        if (c === TRAV) continue;
        if (seats[c] > 0) { seats[c]--; continue; }
        const opts = m.filter((k) => P.vs[k].c === c);
        if (opts.length) pick = opts[(rnd() * opts.length) | 0];
        else break;
      }
    }
    if (pick < 0) pick = m[(rnd() * m.length) | 0];
    path?.push(pick);
    send(P, S, pick, false);
  }
  return true;
}

/** Find a winning continuation, or null if none was found inside the time budget. */
/** min = tries always made, so a slow phone gets the same answers as a fast one. */
export function solve(P, S, ms = 60, rnd = Math.random, min = 0) {
  const end = Date.now() + ms;
  let i = 0;
  do {
    const path = [];
    if (rollout(P, S, rnd, [0.95, 0.8, 0.6, 0.35][i++ & 3], path)) return path;
  } while (i < min || Date.now() < end);
  return null;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
