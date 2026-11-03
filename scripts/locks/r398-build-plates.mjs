/**
 * r398 x-ray third eye (native PNG of r341's picture): an opal x-ray figure lifts its face, a rainbow fountain leaves
 * the third eye, arcs over and falls as a curtain behind the amanita it holds. Route = 01 §3.2 dark-field figure-vivid
 * (r385 · r386): figure held, field coloured only by a palette layer, hero light = one glow band on the fountain.
 * - figure-hold: body, hands, amanita as source pixels = traced envelope × bright (luma opening, holes filled).
 *   A ~5 px hole stays at the third eye: the hero is never held.
 * - spray: the fountain outside the figure (bright or non-blue saturated streaks) as field-lift pixels, for the glow clone.
^ * - flow-beam: the streaks' own orientation (session flow-field) signed away from the third eye; radial in the dark
 *   field; weak structure flow on the body.
 * - phase-beam: distance from the third eye.
 * - field-lift / hold-lift / cloud-layer / phase-field-bg: r385 field plates, the fountain kept off the palette.
 *   node scripts/locks/r398-build-plates.mjs [work-dir] [gain=1.4] [slope=6] [distWeight=0.5] [phaseBlur=8]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg, gainArg = "1.4", slopeArg = "6", distArg = "0.5", phaseBlurArg = "8"] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r398-xray-third-eye"), "layers");
const GAIN = Number(gainArg);
const DIST_W = Number(distArg);
const CXN = 0.605;
const CYN = 0.206;
// figure + amanita, clockwise from the brow; the forehead edge sits under the fountain's base, the face side follows the profile
const ENVELOPE = [
  [0.528, 0.216], [0.56, 0.214], [0.595, 0.21], [0.62, 0.203], [0.645, 0.194], [0.67, 0.187], [0.72, 0.181], [0.78, 0.18],
  [0.86, 0.205], [0.93, 0.25], [0.965, 0.31], [0.955, 0.365], [0.92, 0.395], [1, 0.43], [1, 1], [0.7, 1], [0.66, 0.95],
  [0.5, 0.935], [0.4, 0.93], [0.36, 0.86], [0.31, 0.7], [0.29, 0.625], [0.12, 0.62], [0, 0.565], [0, 0.475],
  // platter rim, stem and cap traced: the fountain's curtain behind them is as bright as the figure
  [0.06, 0.47], [0.13, 0.47], [0.2, 0.473], [0.25, 0.478], [0.258, 0.45], [0.266, 0.434], [0.23, 0.429], [0.2, 0.422],
  [0.172, 0.413], [0.168, 0.405], [0.185, 0.394], [0.215, 0.381], [0.25, 0.374], [0.285, 0.371], [0.32, 0.374],
  [0.355, 0.384], [0.385, 0.397], [0.404, 0.413], [0.403, 0.425], [0.37, 0.429], [0.335, 0.432], [0.302, 0.434],
  [0.296, 0.455], [0.29, 0.477], [0.33, 0.481], [0.38, 0.484], [0.42, 0.489], [0.44, 0.497], [0.45, 0.51], [0.48, 0.505],
  [0.49, 0.45], [0.495, 0.37], [0.445, 0.315], [0.425, 0.29], [0.435, 0.265], [0.47, 0.243], [0.5, 0.225],
];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const channel = async (img, n) => {
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = data[i * info.channels] / 255;
  return out;
};
const gray = (f, w, h) => sharp(Buffer.from(Uint8Array.from(f, (v) => Math.round(255 * clamp01(v)))), { raw: { width: w, height: h, channels: 1 } });
const hsv = (r, g, b) => {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  let hue = 0;
  if (d > 0) hue = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return { hue, s: mx ? d / mx : 0 };
};

const src = await sharp(path.join(DIR, "source.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const struct = await sharp(path.join(DIR, "flow-field.png")).removeAlpha().raw().toBuffer();
const { width: w, height: h } = src.info;
const n = w * h;
const cx = CXN * w;
const cy = CYN * h;
const maxDim = Math.max(w, h);

const pts = ENVELOPE.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");
const svg = Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#000"/><polygon points="${pts}" fill="#fff"/></svg>`);
const envPng = await sharp(svg).greyscale().png().toBuffer();
const env = await channel(sharp(envPng).blur(4), n);

// bright mask at 1/4 res: luma > 0.4 (the field is 0.14–0.3, the fountain 0.33–0.48), opening radius 3, holes filled
const S = 4, qw = Math.round(w / S), qh = Math.round(h / S), qn = qw * qh, R = 3;
const q = await sharp(path.join(DIR, "source.png")).resize(qw, qh).removeAlpha().blur(0.8).raw().toBuffer();
const qEnv = await sharp(envPng).resize(qw, qh).extractChannel(0).raw().toBuffer();
let m = new Uint8Array(qn);
for (let i = 0; i < qn; i++) m[i] = qEnv[i] > 127 && (0.299 * q[i * 3] + 0.587 * q[i * 3 + 1] + 0.114 * q[i * 3 + 2]) / 255 > 0.4 ? 1 : 0;
const pass = (a, horiz, useMin) => {
  const o = new Uint8Array(qn);
  for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) {
    let v = useMin ? 1 : 0;
    for (let k = -R; k <= R; k++) {
      const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
      const s = xx < 0 || yy < 0 || xx >= qw || yy >= qh ? v : a[yy * qw + xx];
      v = useMin ? Math.min(v, s) : Math.max(v, s);
    }
    o[y * qw + x] = v;
  }
  return o;
};
m = pass(pass(pass(pass(m, true, true), false, true), true, false), false, false);
const outside = new Uint8Array(qn);
const stack = [];
for (let x = 0; x < qw; x++) stack.push(x, (qh - 1) * qw + x);
for (let y = 0; y < qh; y++) stack.push(y * qw, y * qw + qw - 1);
while (stack.length) {
  const i = stack.pop();
  if (outside[i] || m[i]) continue;
  outside[i] = 1;
  const x = i % qw, y = (i / qw) | 0;
  if (x > 0) stack.push(i - 1);
  if (x < qw - 1) stack.push(i + 1);
  if (y > 0) stack.push(i - qw);
  if (y < qh - 1) stack.push(i + qw);
}
const qm = Buffer.alloc(qn);
for (let i = 0; i < qn; i++) qm[i] = outside[i] || qEnv[i] < 128 ? 0 : 255;
const bright = await channel(sharp(qm, { raw: { width: qw, height: qh, channels: 1 } }).resize(w, h, { kernel: "lanczos3" }).blur(3), n);
const body = Float32Array.from(bright, (v, i) => v * env[i]);
const holdWide = await channel(gray(body, w, h).blur(20), n);
const bodyWide = await channel(gray(body, w, h).blur(24), n);

// the fountain: outside the figure, above the platter, bright or a saturated non-blue streak
const blurred = await sharp(path.join(DIR, "source.png")).removeAlpha().blur(3).raw().toBuffer();
const sprayRaw = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const r = blurred[i * 3] / 255, g = blurred[i * 3 + 1] / 255, b = blurred[i * 3 + 2] / 255;
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const { hue, s } = hsv(r, g, b);
  const streak = Math.max(smoothstep(0.27, 0.36, l), smoothstep(0.4, 0.55, s) * (hue < 185 || hue > 250 ? 1 : 0) * smoothstep(0.15, 0.25, l));
  sprayRaw[i] = streak * (1 - smoothstep(0.56, 0.62, ((i / w) | 0) / h)) * (1 - Math.min(1, holdWide[i] * 1.5));
}
const spray = await channel(gray(sprayRaw, w, h).blur(6), n);
const sprayWide = await channel(gray(sprayRaw, w, h).blur(16), n);

const holdBlur = await channel(gray(body, w, h).blur(6), n);
const clahe = await sharp(path.join(DIR, "source.png")).removeAlpha().clahe({ width: 96, height: 96, maxSlope: Number(slopeArg) }).raw().toBuffer();
const lumaBand = await channel(sharp(clahe, { raw: { width: w, height: h, channels: 3 } }).greyscale().blur(10).normalise(), n);
const field = Buffer.alloc(n * 3);
const phase = new Float32Array(n);
const flow = Buffer.alloc(n * 4);
const beam = Buffer.alloc(n * 4);
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const bg = (1 - holdBlur[i]) * (1 - spray[i]);
    for (let c = 0; c < 3; c++) {
      const s = src.data[i * 3 + c];
      field[i * 3 + c] = Math.round(s + (Math.min(255, clahe[i * 3 + c] * GAIN) - s) * bg);
    }
    const dx0 = x - cx;
    const dy0 = y - cy;
    const len = Math.max(1e-5, Math.hypot(dx0, dy0));
    const dist = len / maxDim;
    phase[i] = (1 - DIST_W) * lumaBand[i] + DIST_W * Math.min(1, dist / 0.9);
    // streak orientation, signed so it always points away from the third eye
    let tx = (struct[i * 3] / 255) * 2 - 1;
    let ty = (struct[i * 3 + 1] / 255) * 2 - 1;
    if (tx * dx0 + ty * dy0 < 0) {
      tx = -tx;
      ty = -ty;
    }
    const radialW = smoothstep(0.012, 0.07, dist);
    const radialAmt = (0.35 + 0.6 * radialW) * (1 - 0.85 * bodyWide[i]);
    let dx = (dx0 / len) * radialAmt + tx * (1 - radialAmt);
    let dy = (dy0 / len) * radialAmt + ty * (1 - radialAmt);
    const sw = sprayWide[i];
    dx = dx * (1 - sw) + tx * sw;
    dy = dy * (1 - sw) + ty * sw;
    const fl = Math.max(1e-5, Math.hypot(dx, dy));
    const coh = (0.35 + 0.61 * radialW * (1 - bodyWide[i])) * (1 - sw) + 0.9 * sw;
    const o = i * 4;
    flow.set([Math.round(255 * clamp01(0.5 + 0.5 * (dx / fl))), Math.round(255 * clamp01(0.5 + 0.5 * (dy / fl))), Math.round(255 * clamp01(coh)), 255], o);
    const g = Math.round(255 * clamp01(dist / 0.6));
    beam.set([g, g, g, 255], o);
  }
}
await sharp(flow, { raw: { width: w, height: h, channels: 4 } }).blur(1.2).png().toFile(path.join(DIR, "flow-beam.png"));
await sharp(beam, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, "phase-beam.png"));
await sharp(field, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "field-lift.png"));

const withAlpha = async (rgb, alpha, file) => {
  const px = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    px.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
    px[i * 4 + 3] = Math.round(255 * clamp01(alpha[i]));
  }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file));
};
const nexusHole = (i) => 1 - smoothstep(0.5, 1.2, Math.hypot((i % w) - cx, ((i / w) | 0) - cy) / 5);
const hold = Float32Array.from(body, (v, i) => v * (1 - nexusHole(i)));
await withAlpha(src.data, hold, "figure-hold.png");
await withAlpha(field, hold, "hold-lift.png");
await withAlpha(field, spray, "spray.png");
const fieldSoft = await channel(sharp(field, { raw: { width: w, height: h, channels: 3 } }).greyscale().blur(4), n);
const cloud = Float32Array.from(fieldSoft, (l, i) => (1 - Math.min(1, holdWide[i] * 2)) * (1 - sprayWide[i]) * smoothstep(0.0, 0.12, l));
// blurred: the source's dark field carries upscaler blocks that the palette's contour loops turn into stairs
const fieldBlur = await sharp(field, { raw: { width: w, height: h, channels: 3 } }).blur(6).raw().toBuffer();
await withAlpha(fieldBlur, cloud, "cloud-layer.png");

// equalised over the clouds so every palette colour holds an equal share of the field at every instant (r385 pump fix)
const phaseSoft = await channel(gray(phase, w, h).blur(Number(phaseBlurArg)), n);
const hist = new Float64Array(256);
for (let i = 0; i < n; i++) hist[Math.round(phaseSoft[i] * 255)] += cloud[i];
const cdf = new Float64Array(256);
let acc = 0;
for (let v = 0; v < 256; v++) cdf[v] = acc += hist[v];
const phaseEq = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) phaseEq[i * 3] = phaseEq[i * 3 + 1] = phaseEq[i * 3 + 2] = Math.round((255 * cdf[Math.round(phaseSoft[i] * 255)]) / acc);
// re-blurred: equalising a flat dark patch stretches a few 8-bit levels into hard steps that 12 palette loops turn into stairs
await sharp(phaseEq, { raw: { width: w, height: h, channels: 3 } }).blur(6).png().toFile(path.join(DIR, "phase-field-bg.png"));

const dbg = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) dbg.set([Math.round(255 * hold[i]), Math.round(255 * spray[i]), Math.round(255 * cloud[i])], i * 3);
await sharp(dbg, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "debug-masks.png"));
const at = (a, nx, ny) => a[Math.round(ny * (h - 1)) * w + Math.round(nx * (w - 1))].toFixed(2);
console.log("hold", ["nexus", at(hold, CXN, CYN), "face", at(hold, 0.55, 0.27), "skull", at(hold, 0.75, 0.25), "cap", at(hold, 0.28, 0.38), "hand", at(hold, 0.3, 0.53), "spray", at(hold, 0.3, 0.2), "bg", at(hold, 0.1, 0.75)].join(" "));
console.log("spray", ["arc", at(spray, 0.3, 0.2), "curtain", at(spray, 0.12, 0.42), "bg", at(spray, 0.1, 0.75)].join(" "), "cloud", ["bg", at(cloud, 0.1, 0.75), "top", at(cloud, 0.5, 0.02)].join(" "), { gain: GAIN, slope: Number(slopeArg), distWeight: DIST_W });
