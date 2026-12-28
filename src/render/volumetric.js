import * as THREE from 'three';

// Light cones that are actually marched: each fragment walks 9 steps through the cone volume
// in local space and accumulates scattered light through drifting mist.
export class Beams {
  constructor(noise, max = 64) {
    const g = new THREE.CylinderGeometry(.06, 1, 1, 20, 1, false); g.translate(0, -.5, 0);
    this.u = { uNoise: { value: noise }, uTime: { value: 0 }, uK: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 iCol; varying vec3 vP, vC; varying vec4 vCol; varying vec3 vWp; void main(){ mat4 m = modelMatrix*instanceMatrix; vP = position; vC = (inverse(m)*vec4(cameraPosition,1.)).xyz; vCol = iCol; vec4 w = m*vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vP, vC; varying vec4 vCol; varying vec3 vWp; uniform sampler2D uNoise; uniform float uTime,uK;
        void main(){ vec3 d = normalize(vP-vC); float a = 0.; float len = min(2.2, 2.*max(.12,-vP.y)+.35); float st = len/9.; vec3 p = vP+d*st*.5;
          for(int i=0;i<9;i++){ float y = -p.y; if(y>0. && y<1.){ float R = mix(.06,1.,y); float r = length(p.xz)/R; float e = 1.-smoothstep(0.,1.,r); a += e*e/(.12+y*y*2.6)*(1.-y*y)*st; } p += d*st; }
          float n = texture2D(uNoise, vWp.xz*.11+vec2(uTime*.013,vWp.y*.2-uTime*.02)).r*.9+texture2D(uNoise, vWp.xy*.23-uTime*.02).g*.6;
          gl_FragColor = vec4(vCol.rgb*vCol.a*a*uK*(.35+.85*n),1.); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, max); this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('iCol', this.col);
    this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 5; this.fixed = 0; this.n = 0;
    this.o = new THREE.Object3D(); this.q = new THREE.Vector3(0, -1, 0);
  }
  /** from: apex, dir: unit direction, len, radius */
  add(from, dir, len, rad, color, k) {
    if (this.n >= this.col.count) return;
    const o = this.o; o.position.copy(from); o.quaternion.setFromUnitVectors(this.q, dir); o.scale.set(rad, len, rad); o.updateMatrix();
    this.mesh.setMatrixAt(this.n, o.matrix); this.col.setXYZW(this.n, color.r, color.g, color.b, k); this.n++;
  }
  begin() { this.n = this.fixed; }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.col.needsUpdate = true; }
}
