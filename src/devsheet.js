// Dev only: renders levels into one contact sheet.
export async function sheet(lv, moves = 3, cols = 3, extra) {
  const d = window.dbg; d.auto = false; d.stage.auto = false; document.getElementById('sheet')?.remove(); const cv = document.getElementById('gl'), W = innerWidth, H = innerHeight, rows = Math.ceil(lv.length / cols), out = document.createElement('canvas'); out.width = W * cols; out.height = H * rows; const x = out.getContext('2d'), st = d.stage.render;
  const run = (s) => { d.stage.render = function (dt) { this.t += dt; this.fx.update(dt); }; for (let i = 0; i < s * 30; i++) d.step(1 / 30); d.stage.render = st; };
  for (let k = 0; k < lv.length; k++) { await d.ui.go(lv[k]); run(3); for (const id of d.game.lvl.sol.slice(0, moves)) { d.game.sendView(d.game.views[id]); run(.6); } run(.3); await new Promise((r) => setTimeout(r, 60)); if (extra) { extra(d); } d.stage.pipe.grade.fade.value = 0; d.step(1 / 30); x.drawImage(cv, (k % cols) * W, ((k / cols) | 0) * H, W, H); }
  out.id = 'sheet'; out.style = `position:fixed;inset:0;z-index:99;width:${W * cols}px;height:${H * rows}px`; document.body.append(out);
  const tri = {}; d.stage.scene.traverse((o) => { if (o.isMesh && o.visible) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1); if (n > 6000) tri[(o.isInstancedMesh ? 'inst' + o.count : 'mesh') + '_' + o.id] = Math.round(n); } });
  return { calls: d.stage.r.info.render.calls, tris: d.stage.r.info.render.triangles, play: d.stage.play, tri };
}
