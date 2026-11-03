/**
 * r405 multi-eye cats: four surreal cats (cyan, lavender over red, purple with five eyes, calico with eight) in a blue
 * bin on a dark night field. Hero = form (the purple cat's eye cluster), no hold.
 * - phase-mix-soft: prepare's phase-mix blurred σ 8. The golden ran prism phaseScale 5.8 on the raw plate and drew
 *   rainbow contour stripes over every cat and the bin (r400 polish: fine phase plates × prism read 자글자글).
 * - phase-mix-eq: phase-mix-soft equalised. 68% of phase-mix sits in its middle three tenths, so glowWave on it pumped
 *   the frame as one block (v2 pumpShare .301).
 * - phase-edge-eq: prepare's phase-edge has 47% of its pixels in the lowest tenth, so the glow waves pumped the frame
 *   as one block (pumpShare .211). Histogram-equalised (04 §4).
 * - phase-luma-s4: source luma blurred σ 4, equalised (r383 approved prism plate: bands follow each cat's own shading,
 *   not edge-distance rings around every silhouette). phase-luma-s8 = σ 8: at σ 4 the fur grain turned into
 *   per-pixel rainbow speckle under phaseScale 4.5 (r400 자글자글).
 * Sketch set after "너무 구려" on v7 + golden (a whole-frame in-place prism reads as a plastic recolour, r221 class):
 * - figure-hold: source pixels × a traced envelope of the four cats and the bin, feathered 6 px, a hole at every eye
 *   (the hero is never held).
 * - field-layer: the night field (foliage, gravel) with its value lifted (0.5 + 0.5 V) so a palette reads on it (r399).
 * - phase-field: domain-warped fbm marble + distance from the purple cat's eye cluster, equalised over the field.
 * - flow-beam: radial out of the eye cluster.
 * - phase-ring / flow-ring-counter: an unclamped radial ramp from the eye cluster to the far corner, and the same
 *   radial flow flipped in alternating 110 px bands (r325 counterflow), 28% scaffold flow mixed in.
 * - phase-eyes / flow-eyes: smooth-min distance to the 17 eyes (k 40 px), equalised; flow points away from it.
 *   node scripts/locks/r405-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r405-multi-eye-cats"), "layers");

const equalise = (plate) => {
  const cdf = new Float64Array(256);
  for (const v of plate) cdf[v]++;
  for (let v = 1; v < 256; v++) cdf[v] += cdf[v - 1];
  return Buffer.from(plate.map((v) => Math.round((255 * cdf[v]) / plate.length)));
};
const { data: edge, info } = await sharp(path.join(DIR, "phase-edge.png")).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
const raw = { raw: { width: info.width, height: info.height, channels: 1 } };
await sharp(equalise(edge), raw).png().toFile(path.join(DIR, "phase-edge-eq.png"));
for (const sigma of [4, 8]) {
  const luma = await sharp(path.join(DIR, "source.png")).removeAlpha().toColourspace("b-w").blur(sigma).extractChannel(0).raw().toBuffer();
  await sharp(equalise(luma), raw).png().toFile(path.join(DIR, `phase-luma-s${sigma}.png`));
}
const mixSoft = await sharp(path.join(DIR, "phase-mix.png")).blur(8).extractChannel(0).raw().toBuffer();
await sharp(mixSoft, raw).png().toFile(path.join(DIR, "phase-mix-soft.png"));
await sharp(equalise(mixSoft), raw).png().toFile(path.join(DIR, "phase-mix-eq.png"));

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const { width: w, height: h } = info;
const n = w * h;
const CLUSTER = [0.5, 0.375];
const EYES = [
  [0.134, 0.152], [0.289, 0.152], [0.713, 0.188], [0.849, 0.2],
  [0.45, 0.342], [0.535, 0.341], [0.5, 0.378], [0.438, 0.405], [0.568, 0.405],
  [0.432, 0.638], [0.559, 0.638], [0.432, 0.679], [0.559, 0.679], [0.432, 0.715], [0.559, 0.715], [0.432, 0.76], [0.559, 0.76],
];
const EYE_R = 0.03 * w;
// clockwise from the cyan cat's left ear: its head, the purple cat's crown spike, the lavender cat's head, the red
// body, the bin's right rim and side, the bin's floor, the bin's left side, the cyan cat's left flank
const ENVELOPE = [
  [0.02, 0.046], [0.09, 0.085], [0.2, 0.092], [0.3, 0.078], [0.395, 0.042], [0.413, 0.075], [0.405, 0.11], [0.415, 0.19], [0.43, 0.26],
  [0.462, 0.29], [0.5, 0.222], [0.538, 0.29], [0.58, 0.28], [0.61, 0.22], [0.62, 0.14], [0.635, 0.065], [0.7, 0.105],
  [0.85, 0.11], [0.988, 0.088], [0.985, 0.17], [0.96, 0.24], [0.95, 0.3], [0.96, 0.4], [0.96, 0.47], [0.99, 0.5],
  [0.97, 0.7], [0.95, 0.85], [0.93, 1], [0.07, 1], [0.04, 0.85], [0, 0.6], [0, 0.3], [0.01, 0.12],
];
const channel = async (img) => {
  const { data, info: ci } = await img.raw().toBuffer({ resolveWithObject: true });
  return Float32Array.from({ length: n }, (_, i) => data[i * ci.channels] / 255);
};
const gray = (f) => sharp(Buffer.from(Uint8Array.from(f, (v) => Math.round(255 * clamp01(v)))), raw);
const withAlpha = async (rgb, alpha, file) => {
  const px = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    px.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
    px[i * 4 + 3] = Math.round(255 * clamp01(alpha[i]));
  }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file));
};
const equaliseOver = (f, weight) => {
  const hist = new Float64Array(256);
  for (let i = 0; i < n; i++) hist[Math.round(clamp01(f[i]) * 255)] += weight ? weight[i] : 1;
  let acc = 0;
  const cdf = Float64Array.from(hist, (v) => (acc += v));
  return Float32Array.from(f, (v) => cdf[Math.round(clamp01(v) * 255)] / acc);
};
const writeFlow = async (dirAt, file) => {
  const flow = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const [dx, dy, coh] = dirAt(i);
    flow.set([Math.round(255 * clamp01(0.5 + 0.5 * dx)), Math.round(255 * clamp01(0.5 + 0.5 * dy)), Math.round(255 * coh), 255], i * 4);
  }
  await sharp(flow, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file));
};

const src = await sharp(path.join(DIR, "source.png")).removeAlpha().raw().toBuffer();
const pts = ENVELOPE.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="black"/><polygon points="${pts}" fill="white"/></svg>`;
const env = await channel(sharp(Buffer.from(svg)).blur(6));
const envWide = await channel(gray(env).blur(14));
const eyeDist = (i) => Math.min(...EYES.map(([ex, ey]) => Math.hypot((i % w) - ex * w, ((i / w) | 0) - ey * h)));
const hold = Float32Array.from(env, (v, i) => v * smoothstep(0.9 * EYE_R, 1.5 * EYE_R, eyeDist(i)));
await withAlpha(src, hold, "figure-hold.png");

const lifted = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) {
  const [r, g, b] = src.subarray(i * 3, i * 3 + 3);
  const k = (0.5 + 0.5 * Math.max(r, g, b, 1) / 255) / (Math.max(r, g, b, 1) / 255);
  lifted.set([r, g, b].map((c) => Math.min(255, Math.round(c * k))), i * 3);
}
// field colour only: a mask-weighted blur (lifted × (1 − env) / (1 − env)) fills the band under the figure's rim, so the
// palette never repaints a blurred, lifted copy of a cat's ear (sB ghost rim)
const outside = Float32Array.from(env, (v) => 1 - v);
const premul = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) premul[i * 3 + c] = Math.round(lifted[i * 3 + c] * outside[i]);
const num = await sharp(premul, { raw: { width: w, height: h, channels: 3 } }).blur(16).raw().toBuffer();
const den = await channel(gray(outside).blur(16));
const filled = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) filled[i * 3 + c] = outside[i] > 0.98 ? lifted[i * 3 + c] : Math.min(255, Math.round(num[i * 3 + c] / Math.max(den[i], 0.02)));
const liftedSoft = await sharp(filled, { raw: { width: w, height: h, channels: 3 } }).blur(4).raw().toBuffer();
// the palette runs a little under the figure so the feathered rim never shows unpainted field
const fieldAlpha = Float32Array.from(envWide, (v) => 1 - smoothstep(0.55, 0.9, v));
await withAlpha(liftedSoft, fieldAlpha, "field-layer.png");

// domain-warped fbm (iq): ink/agate marbling with uneven band widths (r399 phase-sky)
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y) => {
  let f = 0, amp = 0.5;
  for (let o = 0; o < 3; o++, amp *= 0.5, x *= 2.03, y *= 2.03) f += amp * vnoise(x, y);
  return f;
};
const MW = Math.round(w / 8), MH = Math.round(h / 8);
const marbleQ = new Float32Array(MW * MH);
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
  const px = (x / MW) * 2, py = (y / MW) * 2;
  const qx = fbm(px + 1.7, py + 9.2), qy = fbm(px + 8.3, py + 2.8);
  const rx = fbm(px + 2.5 * qx + 1.2, py + 2.5 * qy + 3.4), ry = fbm(px + 2.5 * qx + 0.9, py + 2.5 * qy + 6.1);
  marbleQ[y * MW + x] = fbm(px + 2.5 * rx, py + 2.5 * ry);
}
const mLo = Math.min(...marbleQ), mHi = Math.max(...marbleQ);
const marble = await channel(sharp(Buffer.from(Uint8Array.from(marbleQ, (v) => Math.round((255 * (v - mLo)) / (mHi - mLo)))), { raw: { width: MW, height: MH, channels: 1 } }).resize(w, h, { kernel: "cubic" }));
const [cx, cy] = [CLUSTER[0] * w, CLUSTER[1] * h];
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
const ring = Float32Array.from({ length: n }, (_, i) => Math.hypot((i % w) - cx, ((i / w) | 0) - cy) / far);
// inverted so a positive colorCycle carries the contours outward from the cluster
const fieldPhase = await channel(gray(Float32Array.from(ring, (v, i) => 1 - (0.5 * v + 0.5 * marble[i]))).blur(10));
await gray(equaliseOver(fieldPhase, fieldAlpha)).blur(6).png().toFile(path.join(DIR, "phase-field.png"));
await gray(ring).png().toFile(path.join(DIR, "phase-ring.png"));

const scaffold = await sharp(path.join(DIR, "flow-field.png")).ensureAlpha().raw().toBuffer();
const radialDir = (i, ox, oy) => {
  const dx = (i % w) - ox, dy = ((i / w) | 0) - oy, len = Math.max(1e-5, Math.hypot(dx, dy));
  return [dx / len, dy / len, len];
};
await writeFlow((i) => [...radialDir(i, cx, cy).slice(0, 2), 0.9], "flow-beam.png");
const BAND = 110;
await writeFlow((i) => {
  const [rx, ry, len] = radialDir(i, cx, cy);
  const flip = Math.floor(len / BAND) % 2 === 0 ? 1 : -1;
  const sx = (scaffold[i * 4] / 255) * 2 - 1, sy = (scaffold[i * 4 + 1] / 255) * 2 - 1;
  const dx = rx * flip * 0.72 + sx * 0.28, dy = ry * flip * 0.72 + sy * 0.28, l = Math.max(1e-5, Math.hypot(dx, dy));
  return [dx / l, dy / l, 0.96];
}, "flow-ring-counter.png");

// smooth-min distance to the eyes (log-sum-exp, k 40 px): rings from neighbouring eyes merge without a hard crease
const K = 40;
const eyeField = new Float32Array(n);
const eyeFlow = new Float32Array(n * 2);
for (let i = 0; i < n; i++) {
  const x = i % w, y = (i / w) | 0;
  let s = 0, gx = 0, gy = 0, dMin = Infinity;
  const ds = EYES.map(([ex, ey]) => Math.hypot(x - ex * w, y - ey * h));
  for (const d of ds) dMin = Math.min(dMin, d);
  EYES.forEach(([ex, ey], e) => {
    const wgt = Math.exp(-(ds[e] - dMin) / K), d = Math.max(1e-5, ds[e]);
    s += wgt;
    gx += (wgt * (x - ex * w)) / d;
    gy += (wgt * (y - ey * h)) / d;
  });
  eyeField[i] = dMin - K * Math.log(s);
  const gl = Math.max(1e-5, Math.hypot(gx, gy));
  eyeFlow[i * 2] = gx / gl;
  eyeFlow[i * 2 + 1] = gy / gl;
}
const eMax = Math.max(...eyeField.filter((_, i) => i % 97 === 0));
await gray(equaliseOver(Float32Array.from(eyeField, (v) => clamp01(v / eMax)))).blur(4).png().toFile(path.join(DIR, "phase-eyes.png"));
await writeFlow((i) => [eyeFlow[i * 2], eyeFlow[i * 2 + 1], 0.9], "flow-eyes.png");

const dbg = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) dbg.set([Math.round(255 * hold[i]), 0, Math.round(255 * fieldAlpha[i])], i * 3);
await sharp(dbg, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "debug-masks.png"));
const at = (a, nx, ny) => a[Math.round(ny * (h - 1)) * w + Math.round(nx * (w - 1))].toFixed(2);
console.log("hold", ["hero", at(hold, ...CLUSTER), "eye", at(hold, 0.5, 0.378), "purpleFace", at(hold, 0.5, 0.45), "bin", at(hold, 0.5, 0.93), "foliage", at(hold, 0.5, 0.1), "gravel", at(hold, 0.02, 0.95)].join(" "));
console.log("field", ["foliage", at(fieldAlpha, 0.5, 0.1), "gap", at(fieldAlpha, 0.45, 0.2), "gravel", at(fieldAlpha, 0.98, 0.8), "cat", at(fieldAlpha, 0.2, 0.4)].join(" "));
