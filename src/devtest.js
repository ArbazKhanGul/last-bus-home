// Dev only: plays every level through the real controller (animations included, drawing skipped).
import LV from './core/levels.json';
import GOALS from './core/goals.json';
import * as R from './core/rules.js';
const N = LV.length;
export async function testAll(from = 0, to = N, extras = true) {
  const { game: g, stage: s, ui } = window.dbg; window.dbg.auto = false; const load = s.load, free = (await import("./core/gen.js")).freshLevel, out = { won: 0, bad: [], maxT: 0, checks: {} }; s.load = async () => {}; const wins = [], stucks = [], uw = ui.onWin, us = ui.onStuck; ui.onWin = (x) => wins.push(x.index); ui.onStuck = (x) => stucks.push(x.index);
  const tick = (sec, until) => { let t = 0; while (t < sec && !until?.()) { g.update(1 / 30); s.fx.update(1 / 30); s.beams.end(); t += 1 / 30; } return t; };
  out.run = []; for (let i = from; i < to; i++) {
    await g.start(i); tick(3); let T = 0;
    for (const id of g.lvl.sol) { const v = g.views[id]; T += tick(8, () => v.st === 'lot'); g.sendView(v); T += tick(.25); }
    T += tick(90, () => g.done); out.maxT = Math.max(out.maxT, T);
    const total = g.P.vs.length, gone = g.views.filter((v) => v.st === 'gone').length; if (g.done && gone === total && !g.people.length && wins.at(-1) === i) { out.won++; out.run.push([i, +g.time.toFixed(1), g.best, Math.max(...g.peaks), g.goalState()]); } else out.bad.push([i + 1, g.done, gone, total, g.people.length, g.ev.length]);
  }
  if (!extras) { ui.onWin = uw; ui.onStuck = us; s.load = load; return out; }
  // fail -> rewind -> win, plus undo, hint, extra bay, blocked, locked
  const C = out.checks; let failed = 0, rescued = 0;
  for (let i = 20; i < N; i += 4) {
    await g.start(i); tick(3); let n = 0; while (!g.stuck && !g.done && n++ < 60) { const m = g.views.filter((v) => v.st === 'lot'); g.sendView(m[(Math.random() * m.length) | 0] || g.views[0]); tick(.7); }
    tick(20, () => g.failShown || g.done); if (!g.failShown) continue; failed++; g.rewind(); const p = g.plan?.slice(); if (!p) continue; for (const id of p) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25); } tick(120, () => g.done); if (g.done) rescued++;
  }
  C.failThenRewindThenWin = `${rescued}/${failed}`; await g.start(24); tick(3); const nv = g.views.find((v) => v.st === 'lot' && v.hidden); const lb = g.hist.length; if (nv) g.airlift(nv); tick(6); C.airlift = ['bay', 'leave', 'gone'].includes(nv?.st) && g.hist.length === lb + 1; g.undo(); const before = JSON.stringify(g.S); g.sendView(g.views[g.lvl.sol[0]]); tick(.5); g.undo(); C.undoRestores = JSON.stringify(g.S) === before; C.hint = g.hint() && g.hintId >= 0;
  C.bay = g.S.bays.length; g.openBay(); C.bayAfter = g.S.bays.length; const bl = g.views.find((v) => v.st === 'lot' && !v.lock && v.hidden); const h = g.hist.length; if (bl) g.sendView(bl); C.blockedBumps = bl?.st === 'bump' && g.hist.length === h; tick(2); C.bumpReturns = bl?.st === 'lot';
  // every vehicle can be picked by tapping its own centre
  s.mode = 'play'; s.blend = 1; for (const v of g.views) v.drop = 0; s.camera(.01); C.pick = g.views.filter((v) => v.st === 'lot').every((v) => { const p = s.project(v.x, .4, v.z); return g.pickAt(p.x, p.y) === v; });
  // free ride and daily puzzles: generated, then won; replay of a win reaches the same end
  const runSol = async (spec) => { await g.start(spec); tick(3); for (const id of g.lvl.sol) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25); } tick(90, () => g.done); return g.done; };
  let fr = 0; for (const [m, k] of [['easy', 11], ['medium', 12], ['hard', 13]]) if (await runSol({ kind: 'free', mode: m, seed: 3, theme: 4, lvl: free(m, k) })) fr++; C.freeRide = fr + '/3';
  const d1 = free('medium', 20261227, 0), d2 = free('medium', 20261227, 0); C.dailySame = JSON.stringify(d1) === JSON.stringify(d2); C.daily = await runSol({ kind: 'daily', seed: 1, theme: 2, lvl: d1 });
  await runSol(45); const log = g.log.slice(); await g.start({ kind: 'replay', index: 45, seed: 45, theme: 4, lvl: g.lvl, log, from: 45 }); tick(240, () => g.done); C.replay = g.done;
  C.goals = out.run.filter((r) => { const q = GOALS[r[0]]; return q && (q[0] === 'time' ? r[1] > q[1] : q[0] === 'combo' ? r[2] < q[1] : false); }).map((r) => r[0] + 1); // must be empty
  // closed bay opens on time; U-turn vehicles face the way the rules say, also after undo
  await g.start(LV.findIndex((l) => l.shut)); tick(3); const last = g.P.bays - 1; C.shut = g.S.bays[last] === false; { let open = true; for (const id of g.lvl.sol) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25); if ((g.S.bays[last] === false) !== (g.S.departed < g.P.shut)) open = false; } C.shutOpens = open; }
  { let ok = true, turned = 0; for (const i of [140, 159, 199]) { await g.start(i); tick(3); const see = () => { for (const v of g.views) if (v.flip && v.st === 'lot') { const d = R.dirOf(g.S, g.P.vs[v.id]), e = v.rot + d * Math.PI / 2; if (v.d !== d || Math.abs(Math.sin(e)) > .02 || Math.cos(e) < .9 || Math.abs(v.y) > .01) ok = false; if (d !== g.P.vs[v.id].d) turned++; } }; for (const id of g.lvl.sol) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(1.2); see(); if (g.hist.length === 6) { const n = R.clone(g.S); g.undo(); see(); g.S = n; g.hist.push(n); g.sync(); see(); } } } C.uturn = ok && turned > 0; }
  { let ok = 0; const H = [129, 139, 159, 169, 189, 199, 209]; for (const i of H) { await g.start(i); tick(3); let n = 0; while (!g.done && n++ < 60) { if (!g.hint()) break; const v = g.views[g.hintId]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25); if (g.hist.length === g.P.vs.length) break; } tick(120, () => g.done); if (g.done) ok++; } C.hintsOnlyWin = `${ok}/${H.length}`; }
  // travellers: too early at a closed gate -> stuck, rewind wins; on a win every traveller is on the plane or train and the gate opened on time
  { const E = { 102: [12, 14, 11, 9, 4, 15, 16, 8, 2], 107: [7, 10, 15, 9, 19, 23, 18], 202: [10, 13, 20, 0, 7, 16, 6], 207: [21, 22, 19, 16, 23, 24, 11, 4] }; let shut = 0, saved = 0; for (const [n, p] of Object.entries(E)) { await g.start(n - 1); tick(9); for (const id of p) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25); } tick(40, () => g.failShown); if (!g.failShown || !R.gated(g.P, g.S) || g.aboard) continue; shut++; g.rewind(); const q = g.plan?.slice(); if (!q) continue; for (const id of q) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25); } tick(120, () => g.done); if (g.done && g.aboard === g.P.trav) saved++; } C.gateShutThenRewindThenWin = `${shut},${saved}/4`; }
  { let ok = 0, early = 0; for (let k = 0; k < 20; k++) { await g.start(k < 10 ? 100 + k : 190 + k); tick(9); const look = () => { if (g.people.some((p) => p.st === 'gate') && g.S.departed < g.P.gate) early++; }; for (const id of g.lvl.sol) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.25, look); } tick(90, () => { look(); return g.done; }); if (g.done && g.aboard === g.P.trav && !g.people.length) ok++; } C.allAboard = `${ok}/20`; C.gateEarly = early; }
  { await g.start(100); tick(9); let u = true, n = 0; for (const id of g.lvl.sol) { const v = g.views[id]; tick(8, () => v.st === 'lot'); g.sendView(v); tick(.4); if (++n % 3 === 0) { const now = g.hist.length; g.undo(); const want = g.P.queue.slice(0, g.S.q).filter((c) => c === R.TRAV).length; if (g.aboard !== want || g.people.some((p) => p.st === 'gate')) u = false; const w = g.views[id]; if (w.st === 'lot') g.sendView(w); if (g.hist.length !== now) u = false; } } tick(120, () => g.done); C.undoAtGate = u && g.done && g.aboard === g.P.trav; }
  C.stuckEvents = stucks.length; ui.onWin = uw; ui.onStuck = us; s.load = load; return out;
}
