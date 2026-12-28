import '@fontsource-variable/overpass'; import '@fontsource-variable/doto'; import './style.css';
import { Stage } from './render/stage.js'; import { Game } from './game.js'; import { UI } from './ui.js'; import { unlock, suspend } from './audio.js';

async function boot() {
  // Logo first: the 3D set-up holds the page for a while, so let the logo be drawn before it starts. index.html shows a plain moving bar (#pre) until this script has loaded.
  const ui = new UI(); document.getElementById('pre')?.remove(); await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 450)); setTimeout(r, 900); });
  await Promise.all([document.fonts.load('900 40px "Overpass Variable"'), document.fonts.load('900 40px "Doto Variable"')]).catch(() => {});
  const T = (window.bootT = [['logo', Math.round(performance.now())]]), mark = (n) => T.push([n, Math.round(performance.now())]), say = (t) => { const e = document.querySelector('.ltxt'); if (e) e.textContent = t; return new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); }); }; // lets the loading bar be drawn between the heavy steps
  await say('Building the city'); const canvas = document.getElementById('gl'), stage = new Stage(canvas); mark('stage'); await say('Parking the buses'); const game = new Game(stage, ui); mark('game');
  ui.stage = stage; ui.game = game;
  ui.onQuality = (q) => { stage.auto = q === 'auto'; stage.dyn = 1; stage.warm = 0; stage.prev = null; stage.flat = 0; const mem = navigator.deviceMemory || 8, weak = (navigator.hardwareConcurrency || 8) <= 4 || mem <= 3; stage.lite = mem <= 3; stage.setTier(q === 'auto' ? (ui.save.tier || (mem <= 2 ? 'min' : 'low')) : q, ui.cur !== 'hud'); };
  stage.onTier = (t) => { ui.save.tier = t; ui.store?.(); }; // a phone that needed a lower level starts there next time
  ui.apply(); addEventListener('resize', () => stage.resize());
  canvas.addEventListener('pointerdown', (e) => { unlock(); if (ui.cur === 'hud') game.tap(e.clientX, e.clientY); }); document.addEventListener('pointerdown', unlock, { capture: true });
  document.addEventListener('visibilitychange', () => suspend(document.hidden)); document.addEventListener('contextmenu', (e) => e.preventDefault()); window.onBack = () => ui.back();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 300); });
  await game.start(ui.finished ? 0 : ui.level); mark('level'); await say('Almost there'); await stage.prep(); mark('shaders'); stage.render(.016); mark('first picture'); ui.screen('home');
  // first start: after the menu has settled, measure this phone once and pick the quality level it can run smoothly
  if (!ui.save.tier && ui.save.quality === 'auto') setTimeout(() => { if (ui.cur !== 'home' || document.hidden) return; const b = stage.bench(); ui.save.tier = b.tier; ui.save.benchMs = Math.round(b.ms); ui.store?.(); ui.onQuality(ui.save.quality); }, 2500); game.seen = null; ui.busy = false; // loaded behind the menu: the arrival still plays on the first Play
  let last = performance.now();
  const step = (dt) => { game.update(dt); stage.camera(dt); ui.overlay(game, stage); stage.render(dt); };
  if (import.meta.env.DEV) { window.dbg = { stage, game, ui, step, auto: !location.search.includes("still") }; window.testAll = (await import("./devtest.js")).testAll; window.sheet = (await import("./devsheet.js")).sheet; }
  stage.r.setAnimationLoop((t) => { const dt = Math.min(.05, Math.max(.001, (t - last) / 1000)); last = t; if (import.meta.env.DEV && !window.dbg.auto) return; step(dt); });
  requestAnimationFrame(() => { const l = document.querySelector('.load'); l.classList.add('off'); setTimeout(() => l.remove(), 600); });
}
boot().catch((e) => { console.error(e); const l = document.querySelector('.load'); if (l) l.innerHTML = "<p style=\"padding:30px;font-weight:700;font-size:20px;text-align:center\">This phone does not support WebGL 2, which the game needs.</p>"; });
