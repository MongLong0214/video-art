/**
 * r399 hand-buddha mudra: an engraved Buddha bust inside a giant raised hand, against a striped sunset gradient.
 * Route = r398 (figure held in place, field coloured only by a palette layer), with the sky as the field.
 * The engraving (≈8 px hatch) is never displaced: every movement on the figure is colour in place.
 * - figure-hold: hand + bust as source pixels = hatch density (|∇luma| at full res, then 1/4 res) > threshold,
 *   closed, small holes filled (the sky window under the bent finger stays sky), largest blob only.
 *   A ~5 px hole stays at the urna: the hero is never held.
 * - sky-layer: the sky with its value lifted (0.5 + 0.5 V) so the navy bottom still carries the palette.
 * - phase-sky: marbled, multi-scale (domain-warped fbm) + the sky's own row stripes + a faint pull to the urna,
 *   equalised over the sky. v1's pure distance rings read "너무 인위적이고 단순해".
 * - flow-beam: radial out of the urna (sky and source layers ride it).
 *   node scripts/locks/r399-build-plates.mjs [work-dir] [threshold=22] [warpWeight=0.5] [stripeWeight=0.3] [phaseBlur=10]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg, thrArg = "22", warpArg = "0.5", stripeArg = "0.3", phaseBlurArg = "10"] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r399-hand-buddha-mudra"), "layers");
const THR = Number(thrArg);
const WARP_W = Number(warpArg);
const STRIPE_W = Number(stripeArg);
const CXN = 0.493;
const CYN = 0.416;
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

const src = await sharp(path.join(DIR, "source.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = src.info;
const n = w * h;
const cx = CXN * w;
const cy = CYN * h;
const maxDim = Math.max(w, h);

// hatch density: the sky is a smooth gradient (|∇| ≈ 0–1), the engraving 70–110
const luma = await sharp(path.join(DIR, "source.png")).removeAlpha().toColourspace("b-w").raw().toBuffer();
const grad = new Uint8Array(n);
for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
  const i = y * w + x;
  grad[i] = Math.min(255, Math.abs(luma[i + 1] - luma[i - 1]) + Math.abs(luma[i + w] - luma[i - w]));
}
const S = 4, qw = Math.round(w / S), qh = Math.round(h / S), qn = qw * qh;
const dens = await sharp(Buffer.from(grad), { raw: { width: w, height: h, channels: 1 } }).resize(qw, qh, { kernel: "cubic" }).blur(3).extractChannel(0).raw().toBuffer();
let m = Uint8Array.from(dens, (v) => (v > THR ? 1 : 0));
const pass = (a, R, horiz, useMin) => {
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
const dilate = (a, R) => pass(pass(a, R, true, false), R, false, false);
const erode = (a, R) => pass(pass(a, R, true, true), R, false, true);
m = dilate(erode(erode(dilate(m, 3), 3), 2), 2);
// components of value v (4-connected), largest first
const components = (a, v) => {
  const lab = new Int32Array(qn).fill(-1);
  const comps = [];
  for (let s = 0; s < qn; s++) {
    if (a[s] !== v || lab[s] >= 0) continue;
    const id = comps.length, stack = [s], px = [];
    lab[s] = id;
    while (stack.length) {
      const i = stack.pop();
      px.push(i);
      const x = i % qw, y = (i / qw) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < qw - 1 ? i + 1 : -1, y > 0 ? i - qw : -1, y < qh - 1 ? i + qw : -1]) {
        if (j >= 0 && a[j] === v && lab[j] < 0) { lab[j] = id; stack.push(j); }
      }
    }
    comps.push(px);
  }
  return comps.sort((p, q) => q.length - p.length);
};
for (const px of components(m, 0)) if (px.length < 1500) for (const i of px) m[i] = 1;
const keep = new Uint8Array(qn);
for (const i of components(m, 1)[0]) keep[i] = 1;
// hug the hand's rim so no band of source sky stays held around it
const qm = Buffer.from(Uint8Array.from(erode(keep, 1), (v) => v * 255));
const fig = await channel(sharp(qm, { raw: { width: qw, height: qh, channels: 1 } }).resize(w, h, { kernel: "lanczos3" }).blur(3), n);
const figWide = await channel(gray(fig, w, h).blur(12), n);

const sky = Buffer.alloc(n * 3);
// stripes = per-row luma of the sky only (a blur of the whole frame leaks the figure into the rim)
const rowSum = new Float64Array(h), rowW = new Float64Array(h);
for (let i = 0; i < n; i++) {
  const wgt = 1 - figWide[i], y = (i / w) | 0;
  rowSum[y] += wgt * luma[i];
  rowW[y] += wgt;
}
const rowL = Float64Array.from(rowSum, (v, y) => (rowW[y] > 1 ? v / rowW[y] : NaN));
for (let y = 1; y < h; y++) if (Number.isNaN(rowL[y])) rowL[y] = rowL[y - 1];
for (let y = h - 2; y >= 0; y--) if (Number.isNaN(rowL[y])) rowL[y] = rowL[y + 1];
// the poster's stripe edges are hard steps: soften them so no straight contour line bunches along a row
const RS = 48;
const rowS = Float64Array.from(rowL, (_, y) => {
  let a = 0, wsum = 0;
  for (let k = -2 * RS; k <= 2 * RS; k++) {
    const yy = Math.min(h - 1, Math.max(0, y + k)), g = Math.exp(-(k * k) / (2 * RS * RS));
    a += g * rowL[yy];
    wsum += g;
  }
  return a / wsum;
});
const lo = Math.min(...rowS), hi = Math.max(...rowS);
// domain-warped fbm (iq): ink/agate marbling with uneven band widths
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
let mLo = Infinity, mHi = -Infinity;
for (const v of marbleQ) { mLo = Math.min(mLo, v); mHi = Math.max(mHi, v); }
const marble = await channel(gray(Float32Array.from(marbleQ, (v) => (v - mLo) / (mHi - mLo)), MW, MH).resize(w, h, { kernel: "cubic" }), n);
const phase = new Float32Array(n);
const flow = Buffer.alloc(n * 4);
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const r = src.data[i * 3], g = src.data[i * 3 + 1], b = src.data[i * 3 + 2];
    const v = Math.max(r, g, b, 1) / 255;
    const k = (0.5 + 0.5 * v) / v;
    sky.set([Math.min(255, Math.round(r * k)), Math.min(255, Math.round(g * k)), Math.min(255, Math.round(b * k))], i * 3);
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.max(1e-5, Math.hypot(dx, dy));
    // inverted so a positive colorCycle carries the contours outward from the urna
    const dist = Math.min(1, len / maxDim / 0.75);
    phase[i] = 1 - ((1 - WARP_W - STRIPE_W) * dist + WARP_W * marble[i] + STRIPE_W * (rowS[y] - lo) / (hi - lo));
    flow.set([Math.round(255 * clamp01(0.5 + 0.5 * (dx / len))), Math.round(255 * clamp01(0.5 + 0.5 * (dy / len))), Math.round(255 * 0.9), 255], i * 4);
  }
}
await sharp(flow, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, "flow-beam.png"));

const withAlpha = async (rgb, alpha, file) => {
  const px = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    px.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
    px[i * 4 + 3] = Math.round(255 * clamp01(alpha[i]));
  }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file));
};
const urnaHole = (i) => 1 - smoothstep(0.5, 1.2, Math.hypot((i % w) - cx, ((i / w) | 0) - cy) / 5);
const hold = Float32Array.from(fig, (v, i) => v * (1 - urnaHole(i)));
await withAlpha(src.data, hold, "figure-hold.png");
// the palette runs a little under the figure so the feathered rim never shows unpainted sky
const skyAlpha = Float32Array.from(figWide, (v) => 1 - smoothstep(0.55, 0.9, v));
const skyBlur = await sharp(sky, { raw: { width: w, height: h, channels: 3 } }).blur(4).raw().toBuffer();
await withAlpha(skyBlur, skyAlpha, "sky-layer.png");

// equalised over the sky so every palette colour holds an equal share at every instant (r385 pump fix)
const phaseSoft = await channel(gray(phase, w, h).blur(Number(phaseBlurArg)), n);
const hist = new Float64Array(256);
for (let i = 0; i < n; i++) hist[Math.round(phaseSoft[i] * 255)] += skyAlpha[i];
const cdf = new Float64Array(256);
let acc = 0;
for (let v = 0; v < 256; v++) cdf[v] = acc += hist[v];
const phaseEq = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) phaseEq[i * 3] = phaseEq[i * 3 + 1] = phaseEq[i * 3 + 2] = Math.round((255 * cdf[Math.round(phaseSoft[i] * 255)]) / acc);
await sharp(phaseEq, { raw: { width: w, height: h, channels: 3 } }).blur(6).png().toFile(path.join(DIR, "phase-sky.png"));

const dbg = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) dbg.set([Math.round(255 * hold[i]), 0, Math.round(255 * skyAlpha[i])], i * 3);
await sharp(dbg, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "debug-masks.png"));
const at = (a, nx, ny) => a[Math.round(ny * (h - 1)) * w + Math.round(nx * (w - 1))].toFixed(2);
console.log("hold", ["urna", at(hold, CXN, CYN), "face", at(hold, 0.5, 0.47), "palm", at(hold, 0.2, 0.4), "finger", at(hold, 0.3, 0.08), "chest", at(hold, 0.5, 0.75), "window", at(hold, 0.72, 0.4), "sky", at(hold, 0.85, 0.1)].join(" "));
console.log("sky", ["window", at(skyAlpha, 0.72, 0.4), "top", at(skyAlpha, 0.5, 0.02), "bottom-left", at(skyAlpha, 0.04, 0.88), "palm", at(skyAlpha, 0.2, 0.4)].join(" "), { threshold: THR, warpWeight: WARP_W, stripeWeight: STRIPE_W });
