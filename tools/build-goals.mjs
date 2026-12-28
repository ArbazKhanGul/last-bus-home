// node tools/build-goals.mjs   one optional crown challenge per level.
// Bay goals are proven here by the solver; time and chain goals are proven by testAll() in src/devtest.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { prepare, initial, solve, rng } from '../src/core/rules.js';
const L = JSON.parse(readFileSync('src/core/levels.json')), n = {};
const spare = (l, i) => { const P = prepare({ ...l, b: l.b - 1, shut: 0 }); return !!solve(P, initial(P), 0, rng(i), 4000); };
const out = L.map((l, i) => {
  if (i < 3) return null; const k = i % 3, cars = prepare(l).vs.length;
  const g = k === 1 && spare(l, i) ? ['spare', l.b - 1] : k === 2 ? ['combo', Math.min(7, 3 + (i / 40 | 0))] : ['time', Math.ceil((14 + cars * 4.2) / 5) * 5];
  n[g[0]] = (n[g[0]] || 0) + 1; return g;
});
writeFileSync('src/core/goals.json', JSON.stringify(out)); console.log(n);
