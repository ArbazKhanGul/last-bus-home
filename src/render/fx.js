import * as THREE from 'three';

/** Rain or snow in one instanced draw, animated on the GPU. */
export class Weather {
  constructor(n = 900) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; this.n = n;
    this.u = { t: { value: 0 }, snow: { value: 0 }, k: { value: 1 }, fall: { value: 0 }, fc: { value: new THREE.Color() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 seed; uniform float t,snow,fall; varying vec2 q; varying float a; void main(){ q = position.xy; float sp = mix(9.+seed.w*4., .7+seed.w*.6, snow); float y = 9.*fract(seed.y - t*sp/9.);
        vec3 c = vec3((seed.x-.5)*17., y, (seed.z-.62)*26.); c.x += snow*sin(t*.8+seed.w*30.)*.5 + (1.-snow)*y*.06; vec4 v = viewMatrix*vec4(c,1.);
        vec4 v2 = viewMatrix*vec4(c+vec3(.03,.55,0.),1.); if(snow>.5){ v.xy += (position.xy-vec2(0.,.5))*vec2(1.,2.)*(.025+.03*seed.w)*mix(vec2(1.),vec2(2.1,1.5*(.35+.65*abs(sin(t*(2.+seed.w*3.)+seed.x*40.)))),fall); } else { v = mix(v,v2,position.y); v.x += position.x*.009; } a = .35+.65*seed.w; gl_Position = projectionMatrix*v; }`,
      fragmentShader: `varying vec2 q; varying float a; uniform float snow,k,fall; uniform vec3 fc; void main(){ if(fall>.5){ if(length(vec2(q.x*1.2,q.y*2.-1.))>1.) discard; gl_FragColor = vec4(fc*(.55+.6*a),.95); return; } float d = snow>.5 ? smoothstep(1.,.2,length(vec2(q.x,q.y*2.-1.))) : (1.-abs(q.x))*q.y*(1.-q.y)*2.2; gl_FragColor = vec4(mix(vec3(.55,.65,.9),vec3(1.),snow)*d*a*k*mix(.5,.85,snow),1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 9;
  }
  set(rain, snow, density = 1, fall) { if (fall) snow = fall[1]; this.u.fall.value = fall ? 1 : 0; if (fall) this.u.fc.value.set(fall[0]); const b = fall ? THREE.NormalBlending : THREE.AdditiveBlending; if (this.mesh.material.blending !== b) { this.mesh.material.blending = b; this.mesh.material.needsUpdate = true; } this.mesh.visible = rain + snow > 0; this.u.snow.value = snow ? 1 : 0; this.u.k.value = Math.max(rain, snow); this.mesh.geometry.instanceCount = Math.round(this.n * density * (fall ? .16 : snow ? .55 : Math.max(.4, rain))); }
}
/** Two drifting layers of ground mist. */
export class Mist {
  constructor(noise) {
    this.u = { n: { value: noise }, t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color() } }; this.group = new THREE.Group();
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'varying vec3 w; uniform sampler2D n; uniform float t,k; uniform vec3 c; void main(){ float a = texture2D(n,w.xz*.035+vec2(t*.008,w.y*.3)).r*texture2D(n,w.xz*.08-vec2(t*.013,t*.004)).g; float e = smoothstep(2.,8.,length(w.xz*vec2(1.,.62))); gl_FragColor = vec4(c, clamp(a*2.2-.25,0.,1.)*k*(.25+.75*e)); }' });
    for (const y of [.5, 1.35]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(50, 50).rotateX(-Math.PI / 2), m); q.position.y = y; q.layers.set(1); q.renderOrder = 4; this.group.add(q); }
  }
}
/** Pooled burst particles: exhaust puffs, sparks, confetti, fireworks. */
export class Particles {
  constructor(max = 700) {
    this.max = max; this.p = []; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('a', this.a); g.setAttribute('b', this.b); this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 a,b; varying vec2 q; varying vec4 c; void main(){ q = position.xy; c = b; vec4 v = viewMatrix*vec4(a.xyz,1.); v.xy += position.xy*a.w; gl_Position = projectionMatrix*v; }',
      fragmentShader: 'varying vec2 q; varying vec4 c; void main(){ float d = length(q); if(d>1.) discard; float s = 1.-d*d; if(c.a>=0.) gl_FragColor = vec4(c.rgb*s*s*c.a,s*s*c.a); else gl_FragColor = vec4(c.rgb*s*s*-c.a,0.); }' }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = 8;
  }
  emit(o) { if (this.p.length < this.max) this.p.push({ g: 0, drag: .9, grow: 0, glow: false, ...o, age: 0 }); }
  update(dt) {
    let n = 0; const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt; if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); } }
    for (const p of P) { const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y = Math.max(.03, p.y + p.vy * dt); p.z += p.vz * dt; p.size += p.grow * dt; const k = 1 - p.age / p.life; this.a.setXYZW(n, p.x, p.y, p.z, p.size * (p.glow ? .4 + .6 * k : 1)); this.b.setXYZW(n, p.r, p.gg, p.b, (p.glow ? -1 : 1) * k * (p.alpha ?? 1)); n++; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; this.a.needsUpdate = this.b.needsUpdate = true;
  }
}
