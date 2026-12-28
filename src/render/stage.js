import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Pipeline } from './pipeline.js';
import { Ground, noiseTexture } from './ground.js';
import { Beams } from './volumetric.js';
import { City } from './city.js';
import { Vehicles } from './vehicles.js';
import { People } from './people.js';
import { Weather, Mist, Particles } from './fx.js';
import { lights, detail } from './attr.js';
import { THEMES } from './themes.js';
import { PLACES } from './places.js';

export const TIERS = {
  min: { px: 1.2, msaa: 0, refl: 0, shadow: 512, every: 4, bloom: false, weather: .2, mist: false }, // for the weakest phones: sharp picture, no glow pass, shadows redrawn every third picture
  low: { px: 1.5, msaa: 2, refl: 0, shadow: 1024, every: 3, bloom: true, weather: .4, mist: false },
  medium: { px: 1.75, msaa: 2, refl: .3, shadow: 1024, every: 2, bloom: true, weather: .7, mist: true },
  high: { px: 2, msaa: 4, refl: .5, shadow: 2048, bloom: true, weather: 1, mist: true },
};

export class Stage {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(32, 1, 1, 90); this.cam.layers.enable(1);
    this.noise = noiseTexture(); this.pipe = new Pipeline(r); this.ground = new Ground(this.noise); this.beams = new Beams(this.noise); this.city = new City(this.scene, this.beams);
    this.veh = new Vehicles(); this.people = new People(); this.weather = new Weather(); this.mist = new Mist(this.noise); this.fx = new Particles();
    this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true; this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .025; this.sun.shadow.radius = 2.2;
    this.hemi = new THREE.HemisphereLight();
    this.scene.add(this.ground.mesh, this.beams.mesh, this.veh.group, this.people.group, this.weather.mesh, this.mist.group, this.fx.mesh, this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.FogExp2(0, .01); this.pm = new THREE.PMREMGenerator(r); this.envs = {}; this.t = 0; this.shake = 0; this.mode = 'play'; this.blend = 0; this.auto = true; this.dyn = 1;
    this.setTier('low'); // start small: a weak phone must not have to make the biggest pictures first
  }
  /** Builds all shader programs in the background, so the first picture does not hold the page. */
  async prep() { try { this.r.setRenderTarget(this.pipe.rt); await this.r.compileAsync(this.scene, this.cam); } catch {} this.r.setRenderTarget(null); }
  setTier(n, fit) {
    this.tier = n; const q = TIERS[n]; this.pipe.samples = q.msaa; this.pipe.bloomOn = q.bloom; this.ground.on = q.refl > 0; this.ground.res = q.refl || .1; this.mist.group.visible = q.mist; this.density = q.weather;
    if (this.sun.shadow.mapSize.x !== q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.resize(fit); if (this.T) this.weather.set(this.T.rain, this.T.snow, this.density, this.T.fall);
  }
  /** The canvas keeps its size while quality is adjusted; only the pictures behind it change. Some Android WebViews stop showing new frames after a canvas is resized in play. */
  resize(fit) {
    const w = innerWidth, h = innerHeight; if (!w || !h) return; const full = Math.min(devicePixelRatio || 1, TIERS[this.tier].px), px = full * this.dyn;
    if (fit || this.cw !== w || this.ch !== h) { this.cw = w; this.ch = h; const A = Math.round(w * full), B = Math.round(h * full), c = this.r.domElement; if (c.width !== A || c.height !== B) { this.r.setPixelRatio(1); this.r.setSize(A, B, false); } } this.pipe.setSize(w * px, h * px); this.ground.setSize(w * px, h * px);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.L) this.frame();
  }
  async env(name) {
    if (this.envs[name]) return this.envs[name];
    const t = await new HDRLoader().loadAsync(`env/${name}.hdr`); t.mapping = THREE.EquirectangularReflectionMapping; const e = this.pm.fromEquirectangular(t).texture; t.dispose();
    if (this.lite) { const old = this.envs; this.envs = {}; setTimeout(() => Object.values(old).forEach((o) => o.dispose()), 2500); } // low-RAM phones keep one sky in memory, not five
    return (this.envs[name] = e);
  }
  async load(P, L, theme, seed) {
    const T = THEMES[theme]; const env = await this.env(T.env); this.T = T; this.L = L; const s = this.scene;
    s.environment = env; s.environmentIntensity = T.envK; s.environmentRotation.y = theme * 1.3; s.fog.color.set(T.fog).multiplyScalar(.6); s.fog.density = T.fogD * .55; s.background = new THREE.Color(T.fog).multiplyScalar(.5);
    this.sun.color.set(T.sun); this.sun.intensity = T.sunK; const c = new THREE.Vector3(0, 0, -3); this.sun.target.position.copy(c); this.sun.position.set(...T.dir).normalize().multiplyScalar(26).add(c);
    const k = this.sun.shadow.camera; k.left = -9.5; k.right = 9.5; k.top = 13; k.bottom = -13; k.near = 4; k.far = 52; k.updateProjectionMatrix();
    this.hemi.color.set(T.sky); this.hemi.groundColor.set(T.gnd); this.hemi.intensity = T.hemi; lights.value = .35 + .65 * T.night;
    this.ground.sky = new THREE.Color(T.sky).multiplyScalar(.05 + .045 * T.sunK); const g = this.ground.u; g.uWet.value = T.wet; g.uPud.value = T.pud; g.uRain.value = T.rain; g.uSnow.value = T.snow;
    this.mist.u.k.value = T.mist; this.mist.u.c.value.set(T.fog); this.weather.set(T.rain, T.snow, this.density, T.fall); this.people.umbrellas = T.rain > .3; this.people.kit(PLACES[T.id].kit);
    const u = this.pipe.grade; u.exposure.value = T.exp; u.bloom.value = T.bloom; u.lift.value.set(...T.lift); u.gamma.value.set(...T.gamma); u.gain.value.set(...T.gain); u.shadowTint.value.set(T.sh); u.highTint.value.set(T.hi); u.sat.value = T.sat; u.contrast.value = T.con;
    this.city.build(P, L, T, this.ground, seed); this.peekHold = false; this.peekT = 0; this.pk = 0; this.frame(); this.fx.p.length = 0;
  }
  /** Fit the playfield between the HUD bars whatever the screen shape. */
  frame() {
    const L = this.L, c = this.cam, tilt = .985, pts = []; const top = this.insetTop ?? .15, bot = this.insetBot ?? .105;
    for (const x of [-1, 1]) pts.push([x * (L.XR + .72), 0, L.ZR + .7], [x * (L.XR + .72), 0, L.zBay], [x * Math.max(L.qHalf + .2, L.XR + .5), .8, L.zPave - (L.gt ? 2.9 : 1.75)]);
    let z = -3, d = 40; const v = new THREE.Vector3();
    for (let i = 0; i < 40; i++) {
      c.position.set(0, Math.sin(tilt) * d, z + Math.cos(tilt) * d); c.lookAt(0, 0, z); c.updateMatrixWorld(); let mx = 0, y0 = 9, y1 = -9;
      for (const p of pts) { v.set(...p).project(c); mx = Math.max(mx, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      const s = Math.max(mx / .985, (y1 - y0) / (2 - 2 * (top + bot))); d *= 1 + (s - 1) * .7; const want = bot - top; z += (want - (y0 + y1) / 2) * d * .2;
    }
    this.play = { d, z, tilt };
  }
  camera(dt) {
    const c = this.cam, p = this.play; if (!p) return; this.blend += ((this.mode === 'play' ? 1 : 0) - this.blend) * (1 - Math.exp(-dt * 3.2)); const e = this.blend, t = this.t, L = this.L;
    if (this.mode === 'cine' || this.mode === 'garage') { // chase camera for replays, turntable for the garage
      const g = this.mode === 'garage', f = this.focus, F = (this._f ??= new THREE.Vector3()), P = (this._p ??= new THREE.Vector3()), k = 1 - Math.exp(-dt * 2.2); F.lerp(g ? P.set(.3, .4, .3) : P.set(f ? f.x : 0, f ? f.y * .8 + .4 : .4, f ? f.z : -2), this.cut ? 1 : k); const a = g ? Math.PI + Math.sin(t * .3) * .5 + .5 : .55 + Math.sin(t * .16) * .8, d = g ? 14.5 : 9.5; P.set(F.x + Math.sin(a) * d, g ? 7.2 : 5.6, F.z + Math.cos(a) * d); c.position.lerp(P, this.cut ? 1 : k * .8); this.cut = false; c.lookAt(F.x, F.y - (g ? 1.9 : 0), F.z); c.updateMatrixWorld(); this.blend = 0; return;
    }
    // menu: slow low-angle pass over the lot. play: fixed readable view.
    const a = Math.sin(t * .11) * .5, mx = Math.sin(a) * 15, mz = L.HH * .2 + Math.cos(a) * 15, my = 8.2 + Math.sin(t * .17) * .8;
    const px = Math.sin(t * .23) * .12, sh = this.shake; this.shake *= Math.exp(-dt * 7);
    c.position.set(mx + (px - mx) * e, my + (Math.sin(p.tilt) * p.d - my) * e, mz + (p.z + Math.cos(p.tilt) * p.d - mz) * e);
    // airport and station: look up the street at the plane or train when a level starts and when it is won
    this.peekT = Math.max(0, (this.peekT || 0) - dt); const pk = this.pk = (this.pk || 0) + ((this.peekT > 0 || this.peekHold ? 1 : 0) - (this.pk || 0)) * (1 - Math.exp(-dt * 2.4)), pz = pk * e * p.d * .17; c.position.z -= pz * .8;
    c.position.x += Math.sin(t * 71) * sh * .12; c.position.y += Math.sin(t * 83) * sh * .1; c.lookAt(0, (1 - e) * .4, (p.z) * e + (1 - e) * -2.4 - pz * 1.5); c.updateMatrixWorld();
  }
  render(dt) {
    this.t += dt; const t = this.t; this.ground.u.uTime.value = this.beams.u.uTime.value = this.weather.u.t.value = this.mist.u.t.value = this.pipe.grade.time.value = t; this.beams.end(); this.city.update(t); this.fx.update(dt); this.r.info.reset();
    // shadows are refreshed once, then shared by the reflection and the main view
    const sm = this.r.shadowMap, ev = TIERS[this.tier].every || 1; this.fn = (this.fn || 0) + 1; sm.autoUpdate = this.fn % ev === 0; if (this.tier === 'min') this.beams.mesh.visible = false; else this.beams.mesh.visible = true; const far = this.mode === 'play' && this.blend > .8; detail(true, far); this.ground.reflect(this.r, this.scene, this.cam); if (this.ground.on) sm.autoUpdate = false; detail(false, far); this.pipe.render(this.scene, this.cam); sm.autoUpdate = true;
    if (this.auto) this.adapt();
  }
  /** Measures this phone once: a few pictures at medium quality, then picks the level it can run smoothly. */
  bench() {
    const g = this.r.getContext(), p = new Uint8Array(4), one = () => { this.render(.016); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p); }, auto = this.auto; this.auto = false; this.dyn = 1; this.setTier('medium', true); for (let i = 0; i < 6; i++) one();
    const T = []; for (let i = 0; i < 7; i++) { const t = performance.now(); one(); T.push(performance.now() - t); } const ms = T.sort((a, b) => a - b)[3]; this.auto = auto; return { ms, tier: ms < 9 ? 'high' : ms < 17 ? 'medium' : ms < 30 ? 'low' : 'min' };
  }
  /** Keep it smooth on weak phones: trade resolution first, then drop a tier. */
  adapt() {
    const now = performance.now(), real = now - (this.lastT || now); this.lastT = now; if (document.hidden || real <= 0 || real > 1000) return; // real time: the game clock is capped, so it hides how slow a phone is
    this.acc = (this.acc || 0) + real; this.fr = (this.fr || 0) + 1; if (this.fr < 24 && this.acc < 1500) return; const ms = this.acc / this.fr; this.acc = this.fr = 0; if ((this.warm = (this.warm || 0) + 1) < 2) return;
    // A drop that did not help means the limit is elsewhere (battery saver, 30 Hz cap): put quality back and stop. Not when it is plainly too slow.
    if (this.prev) { const p = this.prev; this.prev = null; if (ms > p.ms * .93 && ms < 40) { this.flat = (this.flat || 0) + 1; if (this.flat >= 2) { this.auto = false; this.dyn = p.dyn; this.setTier(p.tier); return; } } else this.flat = 0; }
    if (ms <= 24) return; const was = { ms, dyn: this.dyn, tier: this.tier }, order = ['high', 'medium', 'low', 'min'], i = order.indexOf(this.tier), down = (k) => { this.dyn = 1; this.prev = was; this.setTier(order[Math.min(3, i + k)]); this.onTier?.(this.tier); };
    if (ms > 45 && i < 3) return down(ms > 70 ? 3 : 2); // far too slow: go down several levels at once
    if (this.dyn > .9) this.dyn = .85; else if (i < 3) return down(1); else if (this.dyn > .8) this.dyn = .75; else return;
    this.prev = was; this.resize();
  }
  project(x, y, z, o = {}) { const v = (this._v ??= new THREE.Vector3()).set(x, y, z).project(this.cam); o.x = (v.x * .5 + .5) * innerWidth; o.y = (-v.y * .5 + .5) * innerHeight; return o; }
  pick(cx, cy, y = .45) { const v = (this._w ??= new THREE.Vector3()).set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2, .5).unproject(this.cam).sub(this.cam.position); const k = (y - this.cam.position.y) / v.y; return { x: this.cam.position.x + v.x * k, z: this.cam.position.z + v.z * k }; }
}
