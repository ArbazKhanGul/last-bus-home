import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Every prop is one merged geometry with its PBR values baked per vertex, so a whole bus
// (paint, glass, rubber, chrome, lamps) is a single instanced draw call.
export const lights = { value: 1 }; // global multiplier for lamps, windows and signs

export function part(geo, m = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (m.crease) g = toCreasedNormals(g, m.crease);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const n = g.attributes.position.count, c = new THREE.Color(m.color ?? 0xffffff), e = new THREE.Color(m.glow ?? 0).multiplyScalar(m.glowK ?? 1);
  const col = new Float32Array(n * 3), mt = new Float32Array(n * 3), gl = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); mt.set([m.paint ?? 0, m.rough ?? .6, m.metal ?? 0], i * 3); gl.set([e.r, e.g, e.b], i * 3); }
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mt, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 3));
  return g;
}
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };
export const rbox = (w, h, d, r = .05, s = 1) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s);
/** Parts are stored largest first, so a pass can stop early and skip trim too small for it to show. */
export function merge(l) {
  const v = new THREE.Vector3(), z = l.map((g) => { g.computeBoundingBox(); return [g.boundingBox.getSize(v).length(), g]; }).sort((a, b) => b[0] - a[0]);
  const m = mergeGeometries(z.map((q) => q[1]), false); let n = 0; m.userData.cuts = z.map(([d, g]) => [d, (n += g.attributes.position.count)]); return m;
}
export const lods = [];
/** Draw only parts at least `size` across (0 = everything). far = shadow and reflection passes. */
export function detail(far, on) {
  for (const m of lods) {
    if (m.pair) { m.geometry = m.pair[far || on ? 1 : 0]; continue; } // people swap to a lighter model
    const c = m.geometry.userData.cuts, s = far ? (on ? .7 : m.far) : on ? m.near : 0; let n = c[0][1]; for (const [d, k] of c) { if (d < s) break; n = k; } m.geometry.setDrawRange(0, n);
  }
}

export function attrMaterial({ coat = 0, vertex, head = '', extra = '', fragHead = '', uniforms, color = '', rough = '', metal = '' } = {}) {
  const M = coat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M(coat ? { clearcoat: coat, clearcoatRoughness: .06 } : {});
  m.onBeforeCompile = (s) => {
    s.uniforms.uLights = lights; if (uniforms) Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aCol, aMat, aGlow; attribute vec4 iTint; varying vec3 vCol, vMat, vGlow; varying float vHi; ${head}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = mix(aCol, iTint.rgb, aMat.x); vMat = aMat; vGlow = aGlow; vHi = iTint.a; ${vertex || ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCol, vMat, vGlow; varying float vHi; uniform float uLights; ${fragHead}`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = vCol; ${color}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vMat.y; ${rough}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.z; ${metal}`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = vGlow*uLights*(1.-step(vHi,-.5));
        totalEmissiveRadiance += vCol*vMat.x*(.07+.9*max(vHi,0.)); ${extra}`);
    if (coat) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat *= step(.5, vMat.x+step(vMat.y,.12));`);
  };
  m.customProgramCacheKey = () => `attr${coat}|${head}|${vertex}|${extra}`;
  return m;
}

/** InstancedMesh plus an rgb tint and a highlight value per instance. */
export function instanced(geo, material, max, { cast = true, receive = true, far = 0, near = 0 } = {}) {
  const m = new THREE.InstancedMesh(geo.clone(), material, max);
  m.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(1), 4);
  for (let i = 0; i < max; i++) m.tint.setW(i, 0);
  m.geometry.setAttribute('iTint', m.tint);
  if (far) { m.geometry.userData.cuts = geo.userData.cuts; m.far = far; m.near = near; lods.push(m); }
  m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = receive; m.count = 0;
  return m;
}
const O = new THREE.Object3D(), C = new THREE.Color();
export function place(m, list) {
  list.forEach(([x, y, z, ry = 0, s = 1, tint], i) => {
    O.position.set(x, y, z); O.rotation.set(0, ry, 0); O.scale.setScalar(s); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
    if (tint !== undefined) { C.set(tint); m.tint.setXYZ(i, C.r, C.g, C.b); }
  });
  m.count = list.length; m.instanceMatrix.needsUpdate = true; m.tint.needsUpdate = true;
  return m;
}
