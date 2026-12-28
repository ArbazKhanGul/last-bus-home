import * as THREE from 'three';

const tl = new THREE.TextureLoader();
export function pbr(name, repeat, aniso = 4) {
  const f = (k, srgb) => { const t = tl.load(`tex/${name}_${k}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: f('diff', true), normalMap: f('nor_gl'), roughnessMap: f('arm') };
}

export function noiseTexture(n = 256) {
  const d = new Uint8Array(n * n * 4), oct = (seed, base) => {
    const layers = []; let s = seed;
    const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 374761393 | 0) >>> 0) / 4294967296;
    for (let f = base; f <= base * 8; f *= 2) layers.push([f, Float32Array.from({ length: f * f }, rnd)]);
    return (x, y) => { let v = 0, a = .5, t = 0; for (const [f, g] of layers) { const u = x / n * f, w = y / n * f, i = u | 0, j = w | 0, sm = (k) => k * k * (3 - 2 * k), p = sm(u - i), q = sm(w - j), G = (a, b) => g[(b % f) * f + (a % f)]; v += a * ((G(i, j) * (1 - p) + G(i + 1, j) * p) * (1 - q) + (G(i, j + 1) * (1 - p) + G(i + 1, j + 1) * p) * q); t += a; a *= .5; } return v / t; };
  };
  const A = oct(11, 4), B = oct(97, 8), Cn = oct(333, 16);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = A(x, y) * 255; d[i + 1] = B(x, y) * 255; d[i + 2] = Cn(x, y) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Asphalt that owns a real planar reflection: the scene is re-rendered from a mirrored camera. */
export class Ground {
  constructor(noise) {
    this.on = true; this.res = .45;
    this.u = {
      tRefl: { value: null }, mRefl: { value: new THREE.Matrix4() }, uNoise: { value: noise }, uMarks: { value: null }, uBounds: { value: new THREE.Vector4(-10, -16, 20, 28) },
      uWet: { value: .5 }, uPud: { value: .4 }, uRain: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 }, uReflK: { value: 1 },
      uLamp: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uLampC: { value: new THREE.Color(1, .7, .4) },
    };
    this.mat = new THREE.MeshStandardMaterial({ ...pbr('asphalt_04', 20), color: '#8c8f99', normalScale: new THREE.Vector2(.9, .9) });
    this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec4 vR; uniform mat4 mRefl;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wp4 = modelMatrix*vec4(transformed,1.); vW = wp4.xyz; vR = mRefl*wp4;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec4 vR; uniform sampler2D tRefl,uNoise,uMarks; uniform vec4 uBounds,uLamp[8]; uniform vec3 uLampC;
        uniform float uWet,uPud,uRain,uSnow,uTime,uReflK; float pud, snowM; vec2 rip;
        vec2 ripple(vec2 p){ vec2 a = vec2(0.); for(int k=0;k<2;k++){ vec2 q = p*(1.7+float(k)*.9)+float(k)*7.3; vec2 c = floor(q); vec2 f = fract(q)-.5;
          float r1 = fract(sin(dot(c,vec2(127.1,311.7)))*43758.5); float t = fract(uTime*1.1+r1); float d = length(f); float w = sin((d-t*.5)*46.)*smoothstep(.09,0.,abs(d-t*.5))*(1.-t); a += f/max(d,.02)*w; } return a; }`)
        .replace('#include <color_fragment>', `
          vec2 w2 = vW.xz; vec3 nz = texture2D(uNoise,w2*.045).rgb; float n1 = nz.r*.62+texture2D(uNoise,w2*.17+.37).g*.38;
          pud = smoothstep(1.-uPud, 1.-uPud+.07, n1);
          diffuseColor.rgb *= (.75+.6*nz.g)*mix(1.,.55,uWet);
          vec2 mu = (w2-uBounds.xy)/uBounds.zw; vec4 mk = texture2D(uMarks, vec2(mu.x,1.-mu.y));
          float wear = smoothstep(.12,.5,texture2D(uNoise,w2*.6).b+.18); 
          diffuseColor.rgb = mix(diffuseColor.rgb, mk.rgb*mix(1.,.8,uWet), mk.a*wear);
          snowM = uSnow*smoothstep(.36,.62,n1+.12*texture2D(uNoise,w2*.5).b)*(1.-.75*mk.a);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40,.47,.60), snowM); pud *= 1.-snowM;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(mix(roughnessFactor,.34,uWet*.75), .05, pud); roughnessFactor = mix(roughnessFactor,.8,snowM);`)
        .replace('#include <normal_fragment_maps>', `vec3 flatN = normal;
          #include <normal_fragment_maps>
          normal = normalize(mix(normal, flatN, max(pud, uWet*.35))); rip = uRain>0. ? ripple(vW.xz)*uRain*(.25+.75*pud) : vec2(0.);
          normal = normalize(normal+vec3(rip.x,0.,rip.y)*.25);`)
        .replace('#include <opaque_fragment>', `
          float pool = 0.; for(int i=0;i<8;i++){ vec2 d = vW.xz-uLamp[i].xy; pool += uLamp[i].w/(1.+dot(d,d)*uLamp[i].z); }
          outgoingLight += diffuseColor.rgb*uLampC*pool;
          vec3 vn = normal-flatN; vec2 ru = vR.xy/vR.w + vn.xy*mix(.10,.03,pud) + rip*.02;
          vec3 rf = textureLod(tRefl, ru, mix(3.6,.6,pud)).rgb;
          float cosV = saturate(dot(normalize(vViewPosition), normal)); float fr = .35+.65*pow(1.-cosV,3.);
          outgoingLight = mix(outgoingLight, rf, clamp((uWet*.34+pud*.8)*fr*1.7*uReflK*(1.-snowM*.9),0.,.9));
          #include <opaque_fragment>`);
    };
    const g = new THREE.PlaneGeometry(70, 70); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.receiveShadow = true;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.u.tRefl.value = this.rt.texture;
    this.vc = new THREE.PerspectiveCamera(); this.vc.layers.set(0);
  }
  setSize(w, h) { this.rt.setSize(Math.max(4, Math.round(w * this.res)), Math.max(4, Math.round(h * this.res))); }
  reflect(r, scene, cam) {
    this.u.uReflK.value = this.on ? 1 : 0;
    if (!this.on) return;
    const v = this.vc; cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    v.position.set(e[12], -e[13], e[14]);
    v.up.set(e[4], -e[5], e[6]); v.lookAt(e[12] - e[8], -(e[13] - e[9]), e[14] - e[10]);
    v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    this.u.mRefl.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const vis = this.mesh.visible; this.mesh.visible = false;
    const bg = scene.background; if (this.sky) scene.background = this.sky; r.setRenderTarget(this.rt); r.clear(); r.render(scene, v); r.setRenderTarget(null); scene.background = bg;
    this.mesh.visible = vis;
  }
}
