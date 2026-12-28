// node tools/add-travellers.mjs   puts plane and train travellers into levels 101-110 and 201-210.
// Run after build-levels.mjs. Safe to run again: the old travellers are taken out first.
import { readFileSync, writeFileSync } from 'node:fs';
import { verify, winRate } from '../src/core/gen.js';
import { prepare, initial, send, rng, TRAV } from '../src/core/rules.js';
const F = 'src/core/levels.json', L = JSON.parse(readFileSync(F));
for (const i of [...Array(10).keys()].flatMap((k) => [100 + k, 200 + k]).sort((a, b) => a - b)) {
  const src = L[i], k = i % 10, R = rng(i * 977 + 3), base = { ...src, q: [] }; delete base.gate;
  for (const [c, n] of src.q) { if (c === TRAV) continue; const l = base.q[base.q.length - 1]; if (l && l[0] === c) l[1] += n; else base.q.push([c, n]); }
  const r0 = winRate(base, 400), want = Math.max(.05, r0 * (k ? .75 : .95)), groups = k ? 2 + (k > 5) : 2; let best = null, err = 9;
  for (let t = 0; t < 400; t++) {
    const q = base.q.map((a) => a.slice()), total = q.reduce((n, a) => n + a[1], 0);
    // first group somewhere in the first half, the rest spread behind it, never first in line
    const cuts = Array.from({ length: groups }, (_, g) => Math.round(total * ((g ? .35 + .55 * (g / groups) : .2) + R() * .14))), out = []; let at = 0, g = 0;
    for (const [c, n] of q) { let left = n; while (g < groups && cuts[g] < at + left) { const a = cuts[g] - at; if (a > 0) out.push([c, a]); out.push([TRAV, 3 + (R() * 4 | 0)]); left -= Math.max(0, a); at += Math.max(0, a); g++; } if (left) { out.push([c, left]); at += left; } }
    if (g < groups || out[0][0] === TRAV) continue;
    // departures the known solution has made when the first travellers get there
    const P = prepare({ ...base, q: out });
    const seen = []; { const S2 = initial(P); let n = 0; out: for (const id of base.sol) for (const e of send(P, S2, id) || []) { if (e.t === 'depart') n = e.departed; if (e.t === 'gate') { seen.push(n); break out; } } } if (!seen.length || seen[0] < 2) continue;
    const gate = k ? seen[0] - (R() * 2 | 0) : 2, l = { ...base, q: out, gate }; if (gate < 1 || !verify(l)) continue;
    const r = winRate(l, 300), e = Math.abs(r - want); if (e < err) { err = e; best = l; best.r = +r.toFixed(2); } if (err < .01) break;
  }
  if (!best) throw new Error('no travellers for level ' + (i + 1));
  best.hard = best.r < .22 ? 2 : best.r < .42 ? 1 : 0; L[i] = best;
  console.log(i + 1, 'was', r0.toFixed(2), 'now', best.r, 'gate', best.gate, 'travellers', best.q.filter((a) => a[0] === TRAV).map((a) => a[1]).join('+'));
}
writeFileSync(F, JSON.stringify(L));
