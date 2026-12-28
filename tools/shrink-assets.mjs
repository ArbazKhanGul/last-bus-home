// HDRIs are only used for image based lighting, so 512x256 is plenty. Writes flat RGBE.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FloatType } from 'three';
for (const f of readdirSync('public/env')) {
  const b = readFileSync('public/env/' + f); if (b.length < 700000) continue;
  const h = new HDRLoader().setDataType(FloatType).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const W = 512, H = 256, k = h.width / W, out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = [0, 0, 0]; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) for (let q = 0; q < 3; q++) c[q] += h.data[((y * k + j) * h.width + x * k + i) * 4 + q] / (k * k);
    const m = Math.max(...c), o = (y * W + x) * 4; if (m > 1e-32) { const e = Math.ceil(Math.log2(m)), s = 256 / 2 ** e; for (let q = 0; q < 3; q++) out[o + q] = Math.min(255, c[q] * s); out[o + 3] = e + 128; }
  }
  writeFileSync('public/env/' + f, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`), out])); console.log(f, b.length, '->', out.length);
}
