import { readFileSync } from 'node:fs';
import { verify } from '../src/core/gen.js';
import { prepare, initial, solve, rng } from '../src/core/rules.js';
const L = JSON.parse(readFileSync('src/core/levels.json')); let bad = 0, hint = 0;
L.forEach((l, i) => { if (!verify(l)) { bad++; console.log('BROKEN', i + 1); } const P = prepare(l); if (!solve(P, initial(P), 150, rng(i))) { hint++; console.log('hint solver missed', i + 1); } });
const G = JSON.parse(readFileSync('src/core/goals.json')); let sp = 0; G.forEach((g, i) => { if (g?.[0] !== 'spare') return; const P = prepare({ ...L[i], b: g[1], shut: 0 }); if (solve(P, initial(P), 0, rng(i), 4000)) sp++; else { bad++; console.log('crown impossible', i + 1); } });
console.log(`${sp} spare-bay crowns proven possible`);
console.log(`${L.length} levels, ${L.length - bad} proven winnable without boosters, hint solver solved ${L.length - hint}`); process.exit(bad ? 1 : 0);
