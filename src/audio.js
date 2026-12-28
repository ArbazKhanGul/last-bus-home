// Everything is synthesised here, so there are no sound files to license or ship.
let ac, master, mus, amb, verb, noiseB, brownB, place = 'oldtown', ambOn = '', newBus, ambBus, mNext = 0; export const audio = { sfx: true, music: true, style: 'city', scene: 'auto' };
const now = () => ac.currentTime, rnd = (a, b) => a + Math.random() * (b - a);
export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch { return; }
  const comp = ac.createDynamicsCompressor(), G = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }; comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(ac.destination);
  // short street reverb: early slaps off the buildings, then a soft tail
  const n = ac.sampleRate * 1.3 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const u = i / n; lp += ((Math.random() * 2 - 1) - lp) * (.65 - .5 * u); d[i] = lp * Math.pow(1 - u, 3.2) * (i < 600 ? 0 : 1); } for (const ms of [19, 31, 47]) d[(ms + c * 4) * ac.sampleRate / 1000 | 0] += .6; }
  verb = ac.createConvolver(); verb.buffer = ir; verb.connect(G(.3, comp)); master = G(.6, comp); master.connect(verb); newBus = () => { const g = G(0, comp); g.connect(G(.5, verb)); return g; }; mus = newBus(); ambBus = () => G(0, comp); amb = ambBus();
  const buf = (f) => { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); f(d); return b; };
  noiseB = buf((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }); brownB = buf((d) => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * .06) * .985; d[i] = v * 2.2; } });
  music(); setInterval(ambience, 400);
}
export function suspend(v) { if (ac) v ? ac.suspend() : ac.resume(); }
const pan = (p, out) => { if (!p) return out; const n = ac.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(out); return n; };
function env(t0, len, g, a) { const e = ac.createGain(); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(g, t0 + a); e.gain.exponentialRampToValueAtTime(.0006, t0 + len); return e; }
function tone(f, t0, len, { type = 'sine', g = .2, to, a = .005, out = master, p = 0, lp } = {}) { if (f > 20000) return; const o = ac.createOscillator(), e = env(t0, len, g, a); o.type = type; o.frequency.setValueAtTime(f, t0); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + len); let n = o; if (lp) { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lp; o.connect(b); n = b; } n.connect(e).connect(pan(p, out)); o.start(t0); o.stop(t0 + len + .02); }
function hiss(t0, len, f, g, to, q = 1, { p = 0, a, out = master, type = 'bandpass', src = noiseB } = {}) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), e = env(t0, len, g, a ?? len * .15); s.buffer = src; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t0); if (to) b.frequency.exponentialRampToValueAtTime(to, t0 + len); s.connect(b).connect(e).connect(pan(p, out)); s.start(t0, Math.random() * 1.5); s.stop(t0 + len + .02); }
/** Mallet voice: fundamental, a bright partial and the tick of the stick. */
function bell(f, t, g = .16, len = .5, out = master, p = 0) { tone(f, t, len, { g, p, out }); tone(f * 3.98, t, len * .28, { g: g * .28, p, out }); tone(f * 9.6, t, .04, { g: g * .1, p, out }); }
/** Engine: detuned firing pulses through a throttle filter, plus intake noise. */
function engine(t, l, p, len = 1.15) {
  const f = l === 4 ? 34 : l === 3 ? 46 : 62, b = ac.createBiquadFilter(), e = env(t, len, l === 4 ? .3 : .22, .07); b.type = 'lowpass'; b.Q.value = 2.5; b.frequency.setValueAtTime(180, t); b.frequency.linearRampToValueAtTime(l === 4 ? 620 : 900, t + len * .35); b.frequency.linearRampToValueAtTime(240, t + len); b.connect(e).connect(pan(p, master));
  for (const [m, ty] of [[1, 'sawtooth'], [1.007, 'sawtooth'], [2.01, 'square'], [.5, 'triangle']]) { const o = ac.createOscillator(), g = ac.createGain(); g.gain.value = ty === 'square' ? .16 : .4; o.type = ty; o.frequency.setValueAtTime(f * m, t); o.frequency.linearRampToValueAtTime(f * m * 2.1, t + len * .38); o.frequency.linearRampToValueAtTime(f * m * 1.35, t + len * .46); o.frequency.linearRampToValueAtTime(f * m * 1.9, t + len); o.connect(g).connect(b); o.start(t); o.stop(t + len + .02); }
  hiss(t, len, 420, .09, 1300, .8, { p }); hiss(t + .15, len * .9, 900, .035, 500, .6, { p });
}
const SC = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];
const S = {
  tap: (t) => { hiss(t, .03, 2600, .16, 0, 2, { a: .001 }); tone(330, t, .07, { g: .16, to: 520 }); }, ui: (t) => { hiss(t, .022, 3400, .12, 0, 2, { a: .001 }); tone(620, t, .06, { g: .12, to: 830 }); },
  go: engine,
  dock: (t, l, p) => { hiss(t, .16, 2600, .05, 1500, 5, { p }); tone(70, t + .05, .14, { g: .16, to: 45, p }); if (l > 2) { hiss(t + .12, .5, 5200, l === 4 ? .15 : .08, 2400, .5, { p, a: .01, type: 'highpass' }); bell(988, t + .42, .06, .3, master, p); bell(784, t + .56, .06, .4, master, p); } },
  bump: (t, l, p) => { tone(105, t, .16, { g: .4, to: 42, p }); hiss(t, .12, 700, .4, 200, .8, { p, a: .002 }); hiss(t, .05, 3800, .15, 0, 1.5, { p, a: .001 }); const f = l === 4 ? 233 : l === 3 ? 311 : 392; tone(520, t + .02, .24, { g: .08, to: 170, p }); for (const [d, k, u] of [[.12, .09, 1], [.25, .09, 1], [.38, .22, 1.335]]) for (const m of [1, 1.26]) tone(f * u * m, t + d, k, { type: 'sawtooth', g: .065, lp: 1700, a: .012, p }); },
  // the vehicle that was hit answers: two falling notes, lower for bigger vehicles
  honk: (t, l, p) => { const f = l === 4 ? 175 : l === 3 ? 233 : 294; for (const [d, k, u] of [[.7, .12, 1], [.86, .34, .84]]) for (const m of [1, 1.2]) tone(f * u * m, t + d, k, { type: 'sawtooth', g: .055, lp: 1300, a: .02, p }); },
  board: (t, n, p) => { hiss(t, .06, 240, .3, 120, 1, { p, a: .003 }); bell(SC[Math.min(9, n - 1)], t, .13, .28, master, p); },
  full: (t, n, p) => { hiss(t, .22, 900, .12, 300, 1, { p }); tone(80, t + .16, .1, { g: .25, to: 50, p }); [784, 987.8, 1318.5].forEach((f, i) => bell(f, t + .05 + i * .07, .13, .6, master, p)); },
  no: (t) => { tone(196, t, .11, { type: 'triangle', g: .2 }); tone(155, t + .1, .2, { type: 'triangle', g: .2 }); }, undo: (t) => { hiss(t, .28, 2400, .1, 400, 1.2); tone(740, t, .24, { type: 'triangle', g: .12, to: 280 }); }, hint: (t) => [659, 880, 1319, 1760].forEach((f, i) => bell(f, t + i * .07, .11, .6)),
  win: (t) => { [[523, 659, 784], [587, 740, 880], [659, 784, 988, 1319]].forEach((c, k) => c.forEach((f) => { tone(f, t + k * .19, k === 2 ? 1.5 : .3, { type: 'sawtooth', g: .055, lp: 2600, a: .02 }); tone(f / 2, t + k * .19, k === 2 ? 1.4 : .3, { type: 'triangle', g: .07, a: .02 }); })); for (let i = 0; i < 9; i++) bell(SC[(i * 2) % 10] * (i > 4 ? 2 : 1), t + .45 + i * .075, .07, .7, master, (i % 2 - .5) * .9); for (let i = 0; i < 46; i++) hiss(t + .35 + Math.random() * 1.7, .03, rnd(900, 2300), rnd(.03, .1), 0, 1.6, { a: .001, p: rnd(-.9, .9) }); }, // brass and applause
  fail: (t) => [392, 370, 330, 262].forEach((f, i) => tone(f, t + i * .2, i === 3 ? .8 : .26, { type: 'sawtooth', g: .085, lp: 1100, a: .03 })), star: (t, n) => { bell(SC[3 + n * 2], t, .22, .8); bell(SC[3 + n * 2] * 1.5, t + .05, .12, .8); }, combo: (t, n) => { for (let i = 0; i < 3; i++) bell(SC[Math.min(9, n + i * 2)], t + .1 + i * .07, .14, .5); }, gate: (t) => { hiss(t, .7, 300, .2, 110, 3); tone(74, t, .6, { type: 'sawtooth', g: .07, lp: 300, to: 48 }); tone(150, t + .62, .12, { g: .25, to: 60 }); }, jetoff: (t) => { hiss(t + .3, 4, 260, .22, 2600, .7); hiss(t + .3, 4, 1400, .07, 5200, 1.2); tone(70, t + .3, 3.6, { type: 'sawtooth', g: .05, to: 190, lp: 500, a: .5 }); }, choo: (t) => { for (const m of [1, 1.19]) tone(520 * m, t, .85, { type: 'square', g: .045, lp: 1500, a: .04 }); let x = t + .9; for (let i = 0; i < 7; i++) { hiss(x, .17, 520, .15, 240, 1.4); x += .44 - i * .04; } }, coin: (t, n = 0) => { bell(1480 + n * 50, t, .08, .16); bell(2217 + n * 50, t + .05, .08, .3); },
  whoosh: (t) => { hiss(t, .6, 220, .24, 1500, .7); engine(t, 4, 0, .8); },
  heli: (t, n, p = 0) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), am = ac.createGain(), lfo = ac.createOscillator(), d = ac.createGain(), e = ac.createGain(); s.buffer = brownB; s.loop = true; b.type = 'lowpass'; b.frequency.setValueAtTime(340, t); b.frequency.linearRampToValueAtTime(900, t + 1); b.frequency.linearRampToValueAtTime(380, t + 2.7); am.gain.value = .5; lfo.type = 'sawtooth'; lfo.frequency.value = 15; d.gain.value = .5; lfo.connect(d).connect(am.gain); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + .7); e.gain.setValueAtTime(1, t + 1.5); e.gain.linearRampToValueAtTime(0, t + 2.7); s.connect(b).connect(am).connect(e).connect(pan(p, master)); s.start(t); lfo.start(t); s.stop(t + 2.8); lfo.stop(t + 2.8); tone(310, t, 2.6, { type: 'sawtooth', g: .014, to: 380, a: .7, lp: 1500, p }); },
  fire: (t) => { const p = rnd(-.8, .8); tone(120, t, .4, { g: .3, to: 34, p }); hiss(t, .5, 1100, .2, 160, .5, { p, a: .003 }); for (let i = 0; i < 12; i++) hiss(t + .18 + Math.random() * .6, .02, rnd(3000, 7000), .07, 0, 2, { p: p + rnd(-.3, .3), a: .001 }); },
};
/** x = world x of the source, for stereo placement. */
export function play(n, arg, x = 0) { if (ac && audio.sfx && ac.state === 'running') S[n](now(), arg, x / 7); }

// ---- Background sounds. 'auto' follows the place; the player can also pick one scene for every level, or none.
export const setPlace = (id) => { place = id; };
export const SCENES = [['auto', 'Auto'], ['city', 'City'], ['rain', 'Rain'], ['sea', 'Sea'], ['birds', 'Birds'], ['wind', 'Wind'], ['night', 'Night'], ['cafe', 'Café'], ['train', 'Train'], ['off', 'Off']];
const OF = { oldtown: 'city', school: 'school', neon: 'rain', snow: 'wind', hospital: 'city', factory: 'plant', blossom: 'birds', beach: 'sea', university: 'birds', carnival: 'fair', airport: 'jet', station: 'train', castle: 'wind', desert: 'desert', harbour: 'port', dino: 'night', stadium: 'stadium', farm: 'farm', fire: 'city', space: 'space', volcano: 'lava' };
// Steady layers: [white or brown noise, or a tone in Hz | filter, frequency, Q | level | swell speed in Hz, swell depth]. Most energy sits above 500 Hz, where phone speakers work.
const LAYERS = {
  city: [['b', 'bandpass', 210, .5, .035, .09, .014], ['b', 'bandpass', 950, .6, .05, .07, .025]], rain: [['w', 'highpass', 2200, .3, .019, .3, .004], ['w', 'bandpass', 850, .5, .03, .13, .01]],
  sea: [['w', 'bandpass', 620, .4, .06, .1, .052], ['w', 'highpass', 2600, .3, .009, .1, .0085]], birds: [['w', 'bandpass', 1500, .3, .011, .12, .006]],
  wind: [['w', 'bandpass', 640, 5, .11, .13, .08], ['w', 'bandpass', 1150, 9, .06, .21, .055]], night: [['w', 'bandpass', 2600, .4, .005, .1, .002]],
  cafe: [['b', 'bandpass', 620, .9, .055, 3.1, .018], ['b', 'bandpass', 1300, 1.4, .06, 4.3, .028]], train: [['b', 'bandpass', 190, .7, .045, .2, .013], ['b', 'bandpass', 1100, .5, .055, .16, .016]],
  plant: [['b', 'bandpass', 150, 1.2, .06, 1.9, .03], ['w', 'bandpass', 900, 2.5, .055, 1.9, .04], [240, '', 0, 0, .006, 1.9, .003]], jet: [['b', 'bandpass', 320, .5, .045, .07, .022], ['w', 'bandpass', 1900, 1.6, .025, .06, .018]],
  stadium: [['w', 'bandpass', 780, .7, .05, .17, .03]], space: [[523, '', 0, 0, .009, .1, .008], [659, '', 0, 0, .007, .137, .006], [784.6, '', 0, 0, .006, .083, .005], ['w', 'bandpass', 1700, 3, .012, .05, .008]], lava: [['b', 'bandpass', 130, .8, .09, .31, .05], ['w', 'bandpass', 700, .8, .028, .4, .016]],
}; for (const [k, v] of [['school', 'birds'], ['farm', 'birds'], ['fair', 'cafe'], ['port', 'sea'], ['desert', 'wind']]) LAYERS[k] = LAYERS[v];
const LEVEL = { birds: 2.4, school: 2.2, farm: 2.2, night: 2.6, stadium: 1.4, wind: 1.3, rain: 1.2, sea: .8, port: .8, space: .7 }; // evens out the scenes: all sit close to the music
let bed = [], tick = 0;
const chance = (p) => Math.random() < p, horn = (t, f, len, g, p) => { for (const m of [1, 1.26]) tone(f * m, t, len, { type: 'sawtooth', g, lp: 1400, a: .02, out: amb, p }); };
const bird = (t) => { const f = rnd(2300, 4100), p = rnd(-.9, .9), n = 2 + Math.random() * 5 | 0, up = chance(.5), g = rnd(.012, .034); for (let i = 0; i < n; i++) tone(f * rnd(.94, 1.08), t + i * .12, .09, { g, to: f * (up ? rnd(1.15, 1.45) : rnd(.7, .85)), out: amb, p }); };
const gull = (t) => { const p = rnd(-.8, .8), n = 2 + Math.random() * 3 | 0; for (let i = 0; i < n; i++) tone(rnd(1350, 1500), t + i * .34, .3, { type: 'triangle', g: .026, to: 880, a: .05, lp: 3000, out: amb, p }); };
const pass = (t) => { const p = chance(.5) ? 1 : -1; hiss(t, 2.4, 500, .08, 900, .6, { out: amb, a: 1.1, p: p * .6 }); hiss(t + .9, 1.8, 900, .05, 420, .6, { out: amb, a: .3, p: -p * .6 }); };
// What happens now and then, called every 0.4 s with the number of the tick.
const EVENTS = {
  city: (t) => { if (chance(.1)) pass(t); if (chance(.022)) { const p = rnd(-.8, .8), f = rnd(300, 420); horn(t, f, .16, .014, p); if (chance(.6)) horn(t + .24, f, .3, .014, p); } if (chance(.02)) bird(t); },
  rain: (t) => { for (let i = 0; i < 4; i++) { const f = rnd(1400, 3600); tone(f, t + Math.random() * .4, .035, { g: rnd(.006, .022), to: f * .6, a: .002, out: amb, p: rnd(-.9, .9) }); } if (chance(.012)) { hiss(t, 3.6, 260, .3, 90, .6, { out: amb, a: .5, src: brownB, p: rnd(-.5, .5) }); hiss(t, 2.2, 700, .05, 300, .6, { out: amb, a: .3 }); } },
  sea: (t) => { if (chance(.05)) gull(t); }, birds: (t) => { if (chance(.4)) bird(t); if (chance(.02)) for (const d of [0, .36]) tone(d ? 590 : 740, t + d, .28, { g: .03, a: .04, out: amb, p: .5 }); }, wind: (t) => { if (chance(.07)) hiss(t, 2.8, 600, .07, 1300, 7, { out: amb, a: 1.2, p: rnd(-.8, .8) }); },
  night: (t, n) => { for (const [f, p, m] of [[4150, -.6, 2], [4620, .6, 3]]) if (n % m) for (let i = 0; i < 3; i++) tone(f, t + i * .06, .045, { g: .017, a: .01, out: amb, p }); if (chance(.05)) for (let i = 0; i < 3; i++) tone(620, t + i * .2, .13, { type: 'square', g: .009, to: 480, lp: 1200, a: .02, out: amb, p: -.3 }); if (chance(.018)) for (const [d, l] of [[0, .22], [.42, .5]]) tone(430, t + d, l, { g: .04, to: 390, a: .06, out: amb, p: .7 }); },
  cafe: (t) => { if (chance(.2)) { const p = rnd(-.8, .8); bell(rnd(1900, 3100), t, .012, .16, amb, p); if (chance(.5)) bell(rnd(1900, 3100), t + .12, .009, .14, amb, p); } if (chance(.22)) { const f = rnd(150, 260), p = rnd(-.7, .7); for (let i = 0; i < 4; i++) tone(f * rnd(.9, 1.25), t + i * .15, .13, { type: 'sawtooth', g: .012, lp: 900, a: .03, out: amb, p }); } if (chance(.02)) hiss(t, 1.7, 3200, .035, 4600, .8, { out: amb, a: .3, p: .6 }); },
  train: (t, n) => { if (n % 3 === 0) for (const d of [0, .13]) { hiss(t + d, .07, 760, .15, 380, 1.6, { out: amb, a: .003, p: -.2 }); tone(150, t + d, .07, { g: .05, to: 80, out: amb }); } if (n % 70 === 20) [784, 659, 523].forEach((f, i) => bell(f, t + i * .4, .035, 1.1, amb, .3)); if (chance(.008)) horn(t, 370, 1, .014, -.6); },
  plant: (t, n) => { if (n % 5 === 0) { bell(410, t, .035, .5, amb, -.6); hiss(t + .5, .5, 4200, .03, 2000, .6, { out: amb, p: .6 }); } if (n % 4 === 2) tone(170, t, .12, { type: 'square', g: .03, to: 90, lp: 900, out: amb, p: .3 }); },
  jet: (t, n) => { if (n % 60 === 10) [659, 523].forEach((f, i) => bell(f, t + i * .45, .04, 1.2, amb, .2)); if (chance(.02)) hiss(t, 5, 420, .1, 1700, .8, { out: amb, a: 2.2, p: rnd(-.6, .6) }); },
  stadium: (t) => { if (chance(.06)) hiss(t, 2, 800, .09, 1400, .5, { out: amb, a: .6, p: rnd(-.6, .6) }); if (chance(.2)) for (let i = 0; i < 6; i++) hiss(t + Math.random() * .4, .03, rnd(1000, 2200), .03, 0, 1.6, { out: amb, a: .001, p: rnd(-.9, .9) }); },
  space: (t) => { if (chance(.12)) { const f = SC[Math.random() * 10 | 0], p = rnd(-.9, .9); for (let i = 0; i < 3; i++) tone(f, t + i * .13, .09, { g: .013 / (i + 1), out: amb, p }); } }, lava: (t) => { if (chance(.3)) { const f = rnd(180, 380); tone(f, t, .16, { g: .045, to: f * 2.1, a: .02, out: amb, p: rnd(-.8, .8) }); } if (chance(.05)) hiss(t, 1.8, 420, .13, 130, .8, { out: amb, a: .4 }); },
  school: (t, n) => { if (chance(.2)) bird(t); if (chance(.12)) { const f = rnd(620, 900), p = rnd(-.8, .8); tone(f, t, .22, { type: 'triangle', g: .016, to: f * 1.35, a: .04, out: amb, p }); tone(f * 1.2, t + .26, .2, { type: 'triangle', g: .013, to: f * .9, a: .04, out: amb, p }); } if (n % 90 === 40) for (let i = 0; i < 9; i++) bell(1200, t + i * .07, .02, .12, amb, .3); },
  farm: (t) => { if (chance(.2)) bird(t); if (chance(.03)) tone(rnd(190, 230), t, .9, { type: 'sawtooth', g: .035, to: 150, lp: 1000, a: .1, out: amb, p: rnd(-.8, .8) }); if (chance(.07)) for (let i = 0; i < 3; i++) tone(rnd(760, 900), t + i * .17, .08, { type: 'square', g: .009, to: 600, lp: 2200, a: .01, out: amb, p: -.5 }); },
  fair: (t) => { if (chance(.34)) bell(SC[Math.random() * 10 | 0], t, .028, .4, amb, rnd(-.8, .8)); if (chance(.05)) hiss(t, 1.8, 900, .06, 1500, .6, { out: amb, a: .5 }); }, port: (t) => { if (chance(.04)) gull(t); if (chance(.014)) for (const m of [1, 1.5, 3]) tone(98 * m, t, 1.7, { type: 'sawtooth', g: .024, lp: 900, a: .15, out: amb, p: .4 }); }, desert: (t) => { if (chance(.02)) tone(1900, t, 1.1, { g: .018, to: 1150, a: .1, out: amb, p: rnd(-.7, .7) }); },
};
/** Change of background: cross-fade at once, so a choice in Settings is heard straight away. */
export function ambience() {
  if (!ac || ac.state !== 'running') return; const id = audio.scene === 'auto' ? OF[place] || 'city' : audio.scene, T = now();
  if (ambOn !== id) { ambOn = id; tick = 0; const old = amb; old.gain.cancelScheduledValues(T); old.gain.setTargetAtTime(0, T, .25); for (const o of bed) o.stop(T + 1.6); setTimeout(() => old.disconnect(), 7000); bed = []; amb = ambBus();
    for (const [src, type, f, q, v, rate, dep] of LAYERS[id] || []) { const g = ac.createGain(), l = ac.createOscillator(), d = ac.createGain(); let s; if (typeof src === 'number') { s = ac.createOscillator(); s.frequency.value = src; s.connect(g); } else { s = ac.createBufferSource(); s.buffer = src === 'w' ? noiseB : brownB; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); } g.gain.value = v; l.frequency.value = rate; d.gain.value = dep; l.connect(d).connect(g.gain); g.connect(amb); s.start(); l.start(); bed.push(s, l); }
    amb.gain.setTargetAtTime(LEVEL[id] || 1, T, .4); return; }
  EVENTS[id]?.(T + .05, tick++);
}
// ---- Music: warm electric piano, soft bass and brushes. Key, tempo and groove follow the place.
const KEYS = { oldtown: [0, 84], school: [3, 96], neon: [-2, 92], snow: [5, 72], hospital: [2, 78], factory: [-3, 90], blossom: [7, 80], beach: [0, 98], university: [-5, 82], carnival: [4, 104], airport: [1, 86], station: [4, 90], castle: [6, 74], desert: [-4, 88], harbour: [3, 82], dino: [5, 94], stadium: [2, 106], farm: [7, 92], fire: [-1, 98], space: [-2, 76], volcano: [-5, 100] };
const PROG = [[[0, 4, 7, 11, 14], [9, 12, 16, 19, 23], [5, 9, 12, 16, 19], [7, 12, 14, 17, 21]], [[0, 4, 7, 11, 14], [4, 7, 11, 14, 19], [5, 9, 12, 16, 21], [7, 11, 14, 17, 21]], [[9, 12, 16, 19, 23], [5, 9, 12, 16, 19], [0, 4, 7, 11, 16], [7, 11, 14, 19, 21]]], PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
export const TUNES = [['city', 'City'], ['lofi', 'Lo-fi'], ['pop', 'Pop'], ['arcade', 'Arcade'], ['calm', 'Calm']];
/** Change of music style: fade the old band out on its own bus and start the new one at once. */
export function restyle() { if (!ac || !newBus) return; const old = mus; old.gain.cancelScheduledValues(now()); old.gain.setTargetAtTime(0, now(), .07); setTimeout(() => old.disconnect(), 5000); mus = newBus(); mNext = 0; }
function music() {
  let bar = 0, mel = 3; const hz = (n) => 220 * 2 ** ((n - 9) / 12), ep = (n, t, len, g, p) => { tone(hz(n), t, len, { g, a: .008, out: mus, p }); tone(hz(n) * 2, t, len * .5, { g: g * .3, a: .004, out: mus, p }); tone(hz(n) * 14, t, .05, { g: g * .06, out: mus, p }); };
  const pad = (n, t, len, g, p) => tone(hz(n), t, len, { type: 'triangle', g, a: .06, lp: 1100, out: mus, p }), sq = (n, t, len, g, p = 0) => tone(hz(n), t, len, { type: 'square', g, a: .004, lp: 2600, out: mus, p });
  const kick = (t, g = .2) => tone(95, t, .16, { g, to: 42, out: mus }), snare = (t, g = .05) => hiss(t, .13, 1900, g, 900, .7, { out: mus, a: .002 }), hat = (t, g = .02) => hiss(t, .05, 7500, g, 0, .7, { out: mus, a: .002, type: 'highpass', p: .2 });
  setInterval(() => {
    if (!ac || ac.state !== 'running') return; mus.gain.setTargetAtTime(audio.music ? .85 : 0, now(), .3); if (!audio.music) { mNext = 0; return; } if (mNext < now()) mNext = now() + .05;
    while (mNext < now() + .7) {
      const st = audio.style, [key, bpm] = KEYS[place] || KEYS.oldtown, b = 60 / (bpm * ({ lofi: .8, pop: 1.12, arcade: 1.15, calm: .82 }[st] || 1)), t = mNext, c = PROG[(bar >> 3) % 3][bar & 3].map((n) => n + key), sw = b * (st === 'lofi' ? .15 : .08), calm = st === 'calm' || (st === 'city' && (place === 'snow' || place === 'castle' || place === 'hospital'));
      const root = c[0] - 12 - (c[0] - key > 6 ? 12 : 0), bass = (q, o, l, g = .15) => tone(hz(root + o), t + q * b, l * b, { type: 'triangle', g, a: .012, lp: 600, out: mus });
      const tune = (pr, f) => { for (let i = 0; i < 8; i++) if (Math.random() < pr) { mel = Math.max(0, Math.min(7, mel + (Math.random() * 5 | 0) - 2)); f(PENTA[mel] + key + 12, t + i * b / 2 + (i & 1 ? sw : 0)); } };
      if (st === 'lofi') { // slow, soft and swung
        c.slice(1).forEach((n, i) => pad(n, t + i * .02, b * 3.8, .05, (i - 1.5) * .3)); if (bar & 1) c.slice(2).forEach((n, i) => ep(n, t + b * 2.5 + sw + i * .015, b * 1.2, .026, (i - 1) * .3));
        bass(0, 0, 2.2, .17); bass(2.5, 7, 1.2, .13); kick(t, .18); kick(t + b * 2.5 + sw, .13); snare(t + b, .034); snare(t + b * 3, .034); for (let i = 0; i < 8; i++) hat(t + i * b / 2 + (i & 1 ? sw : 0), i & 1 ? .008 : .014);
        if (bar & 2) tune(.3, (n, at) => bell(hz(n), at, .028, .9, mus, -.2));
      } else if (st === 'pop') { // four on the floor, bouncing chords, tune all the time
        for (let i = 0; i < 4; i++) { kick(t + i * b, .2); hat(t + (i + .5) * b, .026); if (i & 1) snare(t + i * b, .055); c.slice(1, 4).forEach((n, j) => ep(n, t + (i + .5) * b + j * .006, b * .42, .04, (j - 1) * .3)); }
        for (let i = 0; i < 8; i++) bass(i / 2, i % 4 === 3 ? 12 : 0, .42, .13); tune(.5, (n, at) => bell(hz(n), at, .034, .6, mus, .25));
      } else if (st === 'arcade') { // chip-style arpeggios
        for (let i = 0; i < 16; i++) sq(c[1 + (i % 4)] + (i % 8 > 3 ? 12 : 0), t + i * b / 4, b * .2, .015, i & 1 ? .3 : -.3);
        for (let i = 0; i < 8; i++) tone(hz(root + (i & 1 ? 12 : 0)), t + i * b / 2, b * .4, { type: 'square', g: .038, lp: 500, a: .004, out: mus });
        for (let i = 0; i < 4; i++) { kick(t + i * b, .17); hat(t + (i + .5) * b, .018); if (i & 1) snare(t + i * b, .045); } if ((bar >> 1) & 1) tune(.45, (n, at) => sq(n + 12, at, b * .45, .024));
      } else { // city piano (default) and calm
        c.slice(1).forEach((n, i) => { ep(n, t + i * .012, b * 2.6, .05, (i - 1.5) * .25); if (!calm) ep(n, t + b * 2.5 + sw + i * .01, b * 1.2, .036, (i - 1.5) * .25); });
        for (const [q, o, l] of calm ? [[0, 0, 3]] : [[0, 0, 1.3], [1.5, 0, .4], [2, 7, .9], [3.5, 12, .4]]) bass(q, o, l);
        if (!calm) for (let i = 0; i < 8; i++) { hat(t + i * b / 2 + (i & 1 ? sw : 0), i & 1 ? .016 : .026); if (i % 4 === 2) snare(t + i * b / 2); if (i % 4 === 0) kick(t + i * b / 2); }
        if ((bar >> 2) & 1 || calm) tune(calm ? .32 : .46, (n, at) => bell(hz(n), at, .035, .7, mus, .3));
      }
      mNext += b * 4; bar++;
    }
  }, 200);
}
export const haptics = { on: true };
export function buzz(ms) { if (!haptics.on) return; try { window.Native ? window.Native.vibrate(ms) : navigator.vibrate?.(ms); } catch {} }
