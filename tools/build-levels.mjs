// node tools/build-levels.mjs [from]   levels before `from` are kept exactly as they are
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { candidate, winRate } from '../src/core/gen.js';
const lerp = (a, b, t) => a + (b - a) * t;
const N = 210;
function build(i) {
  const D = (i / 10) | 0, k = i % 10, t = Math.min(1, i / 75), late = Math.min(1, Math.max(0, (i - 60) / 59)), deep = Math.max(0, (i - 120) / 79);
  // difficulty breathes: a peak on 5 and 10, a rest right after
  const wave = [0, .25, .4, .5, .9, .1, .4, .55, .7, 1][k];
  const target = i < 3 ? 1 : Math.max(i < 120 ? .06 : .035, lerp(lerp(.92, .5, t), lerp(.62, .12, t), wave) - late * .05 - deep * .09);
  const n = i === 0 ? 3 : i === 1 ? 6 : i === 2 ? 8 : Math.round(lerp(9, 24, Math.min(1, t * 1.25)) + wave * 2);
  const o = {
    w: i < 1 ? 5 : i < 5 ? 6 : i < 25 ? 7 : 8, h: i < 1 ? 5 : i < 5 ? 7 : i < 25 ? 8 : 9, n,
    colors: i === 0 ? 2 : i === 1 ? 3 : Math.min(8, 4 + Math.round(t * 3.4 + wave * .6)),
    bays: i < 12 ? 4 : 5, mix: i < 2 ? [1, 0] : i < 4 ? [.6, .4] : [lerp(.5, .42, t), .33],
    run: i < 4 ? 4 : Math.round(lerp(4, 3, t)), push: lerp(.35, .7, Math.max(t, wave * .7)),
    mystery: i < 10 ? 0 : i === 10 ? 2 : k % 3 === 0 || D >= 4 ? 2 + (Math.min(D, 6) >> 1) : k === 4 ? 3 : 0,
    garages: i < 20 ? 0 : i === 20 ? 1 : k % 3 === 1 ? 1 + (D >= 4 ? 1 : 0) : k === 9 ? 1 : 0,
    air: i < 5 ? 0 : i === 5 ? 1 : k === 2 || k === 7 ? 1 + (i > 40 ? 1 : 0) : k === 5 || k === 8 ? 1 : 0,
    barriers: i < 40 ? 0 : i === 40 ? 1 : k % 4 === 0 ? 1 + (i > 70 ? 1 : 0) : k === 3 ? 1 : 0,
    shut: i >= 120 && (i < 130 ? k % 2 === 0 || k === 9 : k % 3 === 0) ? 1 : 0, flips: i < 140 ? 0 : i === 140 ? 2 : i < 150 ? 2 + (k >> 2) : k % 2 || k === 4 ? 3 + (k === 9 ? 2 : 0) : 0,
    locks: i < 30 ? 0 : i === 30 ? 1 : k % 3 === 2 ? 2 : k === 9 ? 2 : 0,
  };
  let best = null, err = 9;
  for (let s = 0; s < (i < 120 ? 260 : 700); s++) {
    o.tight = Math.min(o.bays, i < 3 ? 2 : 3 + (s % (o.bays - 2)));
    const c = candidate(o, i * 7919 + s * 31 + 5); if (!c) continue;
    let r = winRate(c, 40); if (Math.abs(r - target) > err + .12) continue;
    r = winRate(c, 300); const e = Math.abs(r - target);
    if (e < err) { err = e; best = c; best.r = r; }
    if (err < .015) break;
  }
  if (!best) throw new Error('no level ' + (i + 1));
  best.r = +best.r.toFixed(2);
  best.hard = best.r < .22 ? 2 : best.r < .42 ? 1 : 0; // label comes from measurement, not from a hunch
  best.log = [String(i + 1).padStart(2), `${o.w}x${o.h} n=${n} col=${o.colors} target=${target.toFixed(2)} win=${best.r} hard=${best.hard} m=${o.mystery} g=${o.garages} l=${o.locks} air=${o.air} bar=${o.barriers} shut=${o.shut} flip=${o.flips}`].join(' '); return best;
}
if (!isMainThread) { parentPort.on('message', (i) => parentPort.postMessage([i, build(i)])); } else {
  const from = +(process.argv[2] || 0), out = from ? JSON.parse(readFileSync('src/core/levels.json')).slice(0, from) : []; let next = from, left = N - from;
  for (let w = Math.max(1, Math.min(6, availableParallelism() - 4)); w--;) { const k = new Worker(new URL(import.meta.url)), give = () => (next < N ? k.postMessage(next++) : k.terminate()); k.on('message', ([i, l]) => { console.log(l.log); delete l.log; out[i] = l; if (!--left) writeFileSync('src/core/levels.json', JSON.stringify(out)); give(); }); k.on('error', (e) => { console.error(e); process.exit(1); }); give(); }
}
