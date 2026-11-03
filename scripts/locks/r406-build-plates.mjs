/**
 * r406 open-skull third eye: a man pulls his scalp open; a cyan wireframe globe and a ray dome rise out of the skull on
 * a black starfield. Isaac asked for a third eye inside the head, so `r406-build-third-eye-source.mjs` paints one at the
 * globe centre before prepare. Hero = halo @ the eye (override), rays already leave the skull from that point.
 * Route = r405 b8 (approved): figure = in-place prism (L0), night field coloured by the r398 mixed palette marble (L1),
 * plus the r386 hero light: a clone of L0 whose alpha is the source's own glow path (globe + dome + rays + eye) carrying
 * one outward glow band from the eye (L2).
 * - phase-mix-eq / phase-edge-eq / phase-luma-s4 / s8: as r405 (equalised, 04 §4 pump guard).
 * - env: luminous figure envelope = source luma blurred σ 24 above a threshold, closed; the starfield stays outside.
 * - field-layer: the starfield value-lifted (0.3 + 0.7 V; r405's 0.5 + 0.5 V put meanL +6 over a black sky), RGB filled
 *   under the figure rim by a mask-weighted blur.
 * - phase-field: 1 − (0.5 · distance from the eye + 0.5 · domain-warped fbm marble), equalised over the field.
 * - flow-beam: radial out of the eye.
 * - glow-path: source × (env above the skull opening), the only place the outward band travels.
 *   node scripts/locks/r406-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r406-open-skull-third-eye"), "layers");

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
const EYE = [0.5025, 0.378];
const SKULL_OPENING = 0.432;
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
// the starfield is near-black with point stars; σ 24 dissolves the stars, the threshold keeps every lit surface
const lumaBlur = await channel(sharp(path.join(DIR, "source.png")).removeAlpha().toColourspace("b-w").blur(24));
const envHard = Float32Array.from(lumaBlur, (v) => smoothstep(0.075, 0.13, v));
// closing: dilate (blur + low threshold) then erode (blur + high threshold) fills the dark folds inside the body
const dil = await channel(gray(envHard).blur(30));
const closed = await channel(gray(Float32Array.from(dil, (v) => smoothstep(0.2, 0.35, v))).blur(30));
const env = await channel(gray(Float32Array.from(closed, (v, i) => Math.max(envHard[i], smoothstep(0.62, 0.78, v)))).blur(6));
const envWide = await channel(gray(env).blur(14));

const lifted = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) {
  const [r, g, b] = src.subarray(i * 3, i * 3 + 3);
  const k = (0.3 + 0.7 * Math.max(r, g, b, 1) / 255) / (Math.max(r, g, b, 1) / 255);
  lifted.set([r, g, b].map((c) => Math.min(255, Math.round(c * k))), i * 3);
}
const outside = Float32Array.from(env, (v) => 1 - v);
const premul = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) premul[i * 3 + c] = Math.round(lifted[i * 3 + c] * outside[i]);
const num = await sharp(premul, { raw: { width: w, height: h, channels: 3 } }).blur(16).raw().toBuffer();
const den = await channel(gray(outside).blur(16));
const filled = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) filled[i * 3 + c] = outside[i] > 0.98 ? lifted[i * 3 + c] : Math.min(255, Math.round(num[i * 3 + c] / Math.max(den[i], 0.02)));
const liftedSoft = await sharp(filled, { raw: { width: w, height: h, channels: 3 } }).blur(4).raw().toBuffer();
// the two starfield gaps between fingers and cheeks (y ≈ .53) are too small for marble: they read as stray dots
const gapBand = (ny) => smoothstep(0.44, 0.45, ny) * (1 - smoothstep(0.585, 0.595, ny));
const fieldAlpha = Float32Array.from(envWide, (v, i) => (1 - smoothstep(0.55, 0.9, v)) * (1 - gapBand(((i / w) | 0) / h)));
await withAlpha(liftedSoft, fieldAlpha, "field-layer.png");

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
const [cx, cy] = [EYE[0] * w, EYE[1] * h];
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
const ring = Float32Array.from({ length: n }, (_, i) => Math.hypot((i % w) - cx, ((i / w) | 0) - cy) / far);
const fieldPhase = await channel(gray(Float32Array.from(ring, (v, i) => 1 - (0.5 * v + 0.5 * marble[i]))).blur(10));
await gray(equaliseOver(fieldPhase, fieldAlpha)).blur(6).png().toFile(path.join(DIR, "phase-field.png"));

const radialDir = (i) => {
  const dx = (i % w) - cx, dy = ((i / w) | 0) - cy, len = Math.max(1e-5, Math.hypot(dx, dy));
  return [dx / len, dy / len];
};
await writeFlow((i) => [...radialDir(i), 0.9], "flow-beam.png");

// the cut follows the scalp rim between the hands and drops to the hands' tops outside it (fingers reach y ≈ .41)
const cutAt = (nx) => SKULL_OPENING - 0.03 * (smoothstep(0.24, 0.2, nx) + smoothstep(0.76, 0.8, nx));
const glowPath = Float32Array.from(env, (v, i) => {
  const c = cutAt((i % w) / w);
  return v * (1 - smoothstep(c - 0.012, c, ((i / w) | 0) / h));
});
await withAlpha(src, glowPath, "glow-path.png");

const dbg = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) dbg.set([Math.round(255 * env[i]), Math.round(255 * glowPath[i]), Math.round(255 * fieldAlpha[i])], i * 3);
await sharp(dbg, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "debug-masks.png"));
const at = (a, nx, ny) => a[Math.round(ny * (h - 1)) * w + Math.round(nx * (w - 1))].toFixed(2);
console.log("env", ["eye", at(env, ...EYE), "dome", at(env, 0.5, 0.2), "sky", at(env, 0.08, 0.06), "skyMid", at(env, 0.05, 0.6), "chest", at(env, 0.5, 0.9), "shadow", at(env, 0.25, 0.85)].join(" "));
console.log("glow", ["eye", at(glowPath, ...EYE), "ray", at(glowPath, 0.3, 0.17), "face", at(glowPath, 0.5, 0.55)].join(" "));
console.log("field", ["sky", at(fieldAlpha, 0.08, 0.06), "skyMid", at(fieldAlpha, 0.05, 0.6), "face", at(fieldAlpha, 0.5, 0.55)].join(" "));

// r404 route (v2): rings travel out of the eye over the whole frame on L0, the man below the skull opening is held in
// his own colours (L1). eq-phase-halo = the radial ramp from the eye, unclamped to the far corner (prepare's phase-halo
// stops at rOuter 760 px, so everything past it would pump as one block, r404 p25).
const ramp = Float32Array.from({ length: n }, (_, i) => Math.hypot((i % w) - cx, ((i / w) | 0) - cy) / far);
await gray(ramp).png().toFile(path.join(DIR, "eq-phase-halo.png"));
// the finger–cheek starfield gaps join the hold, else L0 lights them as two dark-red dots
const figure = Float32Array.from(env, (v, i) => Math.max(v, gapBand(((i / w) | 0) / h)) - glowPath[i]);
await withAlpha(src, figure, "figure-hold.png");
const figureLuma = await channel(sharp(path.join(DIR, "source.png")).removeAlpha().toColourspace("b-w").blur(24));
await gray(equaliseOver(figureLuma, figure)).blur(4).png().toFile(path.join(DIR, "phase-figure.png"));
console.log("figure", ["eye", at(figure, ...EYE), "face", at(figure, 0.5, 0.6), "hand", at(figure, 0.12, 0.5), "chest", at(figure, 0.5, 0.9), "sky", at(figure, 0.05, 0.05)].join(" "));

// v5: the galaxy inside the face (blue / violet / teal dust, B or G above R) leaves the hold and stays on L0, so the
// rings from the eye run through the cosmos in his face while the copper skin keeps its own colour.
const cool = Float32Array.from({ length: n }, (_, i) => {
  const [r, g, b] = src.subarray(i * 3, i * 3 + 3);
  return Math.max(0, b - r, g - r) / 255;
});
const coolBlur = await channel(gray(cool).blur(30));
const FACE = [0.5, 0.6, 0.2, 0.17];
const faceEllipse = (i) => {
  const dx = ((i % w) / w - FACE[0]) / FACE[2], dy = (((i / w) | 0) / h - FACE[1]) / FACE[3];
  return 1 - smoothstep(0.85, 1.05, Math.hypot(dx, dy));
};
const galaxyHard = Float32Array.from(coolBlur, (v, i) => smoothstep(0.035, 0.085, v) * faceEllipse(i));
const galaxy = await channel(gray(galaxyHard).blur(12));
const figureSkin = Float32Array.from(figure, (v, i) => v * (1 - galaxy[i]));
await withAlpha(src, figureSkin, "figure-skin-hold.png");
console.log("galaxy", ["cheek", at(galaxy, 0.6, 0.65), "nose", at(galaxy, 0.5, 0.6), "lip", at(galaxy, 0.5, 0.72), "forehead", at(galaxy, 0.5, 0.48), "brow", at(galaxy, 0.4, 0.56), "hand", at(galaxy, 0.15, 0.5)].join(" "));
