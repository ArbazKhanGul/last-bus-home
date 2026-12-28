import * as THREE from 'three';

// HDR scene -> 5 level dual-filter bloom -> tone map + colour grade in one full-screen pass.
const VS = `out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;
const mat = (fs, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms,
  vertexShader: `precision highp float; in vec3 position; ${VS}`, fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; ${fs}` });

const LEVELS = 5;

export class Pipeline {
  constructor(renderer) {
    this.r = renderer;
    this.scale = 1; this.samples = 4; this.bloomOn = true;
    this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad);
    this.down = mat(`uniform sampler2D t; uniform vec2 px; uniform float cut;
      void main(){ vec3 c = texture(t,vUv).rgb*4.;
        c += texture(t,vUv+px*vec2(1,1)).rgb + texture(t,vUv+px*vec2(-1,1)).rgb + texture(t,vUv+px*vec2(1,-1)).rgb + texture(t,vUv+px*vec2(-1,-1)).rgb;
        c /= 8.; if(cut>0.){ c = min(c, vec3(14.)); float l = max(c.r,max(c.g,c.b)); float k = clamp(l-cut+.4,0.,.8); k = k*k/1.6; c *= max(k,l-cut)/max(l,1e-4); }
        o = vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
    this.up = mat(`uniform sampler2D t; uniform vec2 px; uniform float k;
      void main(){ vec3 c = vec3(0); 
        c += texture(t,vUv+px*vec2(-2,0)).rgb+texture(t,vUv+px*vec2(2,0)).rgb+texture(t,vUv+px*vec2(0,2)).rgb+texture(t,vUv+px*vec2(0,-2)).rgb;
        c += 2.*(texture(t,vUv+px*vec2(1,1)).rgb+texture(t,vUv+px*vec2(-1,1)).rgb+texture(t,vUv+px*vec2(1,-1)).rgb+texture(t,vUv+px*vec2(-1,-1)).rgb);
        o = vec4(c/12.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.grade = {
      tScene: { value: null }, tBloom: { value: null }, bloom: { value: .5 }, exposure: { value: 1 },
      lift: { value: new THREE.Vector3() }, gamma: { value: new THREE.Vector3(1, 1, 1) }, gain: { value: new THREE.Vector3(1, 1, 1) },
      shadowTint: { value: new THREE.Color(0, 0, 0) }, highTint: { value: new THREE.Color(1, 1, 1) },
      sat: { value: 1 }, contrast: { value: 1 }, vig: { value: .3 }, time: { value: 0 }, fade: { value: 0 }, aspect: { value: 1 },
    };
    this.final = mat(`uniform sampler2D tScene,tBloom; uniform float bloom,exposure,sat,contrast,vig,time,fade,aspect; uniform vec3 lift,gamma,gain,shadowTint,highTint;
      vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec3 c = texture(tScene,vUv).rgb; c += texture(tBloom,vUv).rgb*bloom;
        c = film(c*exposure*.72);
        c = pow(c, vec3(1./2.2));
        // split toning: colour the shadows and highlights separately, then lift / gamma / gain
        float l = dot(c,vec3(.2126,.7152,.0722));
        c += shadowTint*(1.-l)*(1.-l)*.5; c *= mix(vec3(1.),highTint,l);
        c = pow(max(c*gain+lift*(1.-c),0.), 1./gamma);
        c = (c-.5)*contrast+.5; l = dot(c,vec3(.2126,.7152,.0722)); c = mix(vec3(l),c,sat);
        vec2 q = (vUv-.5)*vec2(min(aspect*1.5,1.),1.); c *= 1.-vig*smoothstep(.12,.62,dot(q,q)*1.7);
        c += (h(vUv*913.+fract(time))-.5)*.018;
        o = vec4(mix(clamp(c,0.,1.),vec3(.02,.025,.045),fade),1.); }`, this.grade);
  }
  setSize(w, h) {
    const W = Math.max(2, Math.round(w * this.scale)), H = Math.max(2, Math.round(h * this.scale));
    this.dispose(); this.W = W; this.H = H;
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples });
    this.mips = [];
    if (this.bloomOn) for (let i = 0, a = W >> 1, b = H >> 1; i < LEVELS && a > 3 && b > 3; i++, a >>= 1, b >>= 1)
      this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.grade.aspect.value = W / H;
  }
  dispose() { this.rt?.dispose(); this.mips?.forEach((m) => m.dispose()); }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    r.autoClear = false;
    let src = this.rt;
    if (this.bloomOn) {
      this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.cut.value = i ? 0 : 1.05; this.pass(this.down, m); src = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(.5 / m.width, .5 / m.height); this.up.uniforms.k.value = .9; this.pass(this.up, this.mips[i - 1]); }
    }
    this.grade.tScene.value = this.rt.texture; this.grade.tBloom.value = this.bloomOn && this.mips[0] ? this.mips[0].texture : null;
    this.pass(this.final, null);
    r.autoClear = true;
  }
}
