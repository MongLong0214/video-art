/**
 * r426 lotus-eye-palm — plates (sharp only). Thangka hand with an eye in the palm holding a lotus, on a mottled blue
 * ground with dark-brown halos and red-orange at the bottom. Hero = the palm pupil T (halo override). Every phase and
 * flow starts at T. Recipe family: docs/video-os/01-CREATE-OS.md §3.2 r425 row (generic section copied from
 * scripts/locks/r425-build-plates.mjs, re-derived for this source).
 * Source-specific masks: colour (median 5) inside hand-traced envelopes → hand-hold (eye cut out softly) · eye-touch
 *   (covers T on purpose, not named hold) · lotus-hold (petals + pod) · stem-hold (stem + pod, green) · cuff-hold.
 * Isaac final v7b (2026-12-01, "최종본 뽑고 … Astrix - He.art … 4분30초 부분 나레이션 시작될때부터 합쳐").
 *   bg-warm = the warm ground (OKLab hue < 115 or > 340, chroma ss .012–.035) on its own prism so it never goes olive.
 *   node scripts/locks/r426-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const WD = path.resolve(wdArg ?? "out/manual-runs/r426-lotus-eye-palm");
const DIR = path.join(WD, "layers");
const T = [698, 2020];
const env = (k, d) => (process.env[k] !== undefined ? Number(process.env[k]) : d);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ss = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const { data: src, info } = await sharp(path.join(DIR, "source.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info; const n = w * h;
const raw = { raw: { width: w, height: h, channels: 1 } }, raw3 = { raw: { width: w, height: h, channels: 3 } };
const channel = async (img) => { const { data, info: ci } = await img.raw().toBuffer({ resolveWithObject: true }); return Float32Array.from({ length: n }, (_, i) => data[i * ci.channels] / 255); };
const gray = (f) => sharp(Buffer.from(Uint8Array.from(f, (v) => Math.round(255 * clamp01(v)))), raw);
const blurF = (f, s) => channel(gray(f).blur(s));
const map = (f, fn) => Float32Array.from(f, fn);
const withAlpha = async (rgb, alpha, file) => { const px = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) { px.set(rgb.subarray(i * 3, i * 3 + 3), i * 4); px[i * 4 + 3] = Math.round(255 * clamp01(alpha[i])); }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file)); };
const equaliseOver = (f, weight) => { const hist = new Float64Array(256);
  for (let i = 0; i < n; i++) hist[Math.round(clamp01(f[i]) * 255)] += weight ? weight[i] : 1;
  let acc = 0; const cdf = Float64Array.from(hist, (v) => (acc += v));
  return Float32Array.from(f, (v) => cdf[Math.round(clamp01(v) * 255)] / acc); };
const writeFlow = async (dirAt, file) => { const flow = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) { const [dx, dy, coh] = dirAt(i); flow.set([Math.round(255 * clamp01(0.5 + 0.5 * dx)), Math.round(255 * clamp01(0.5 + 0.5 * dy)), Math.round(255 * coh), 255], i * 4); }
  await sharp(flow, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file)); };
const X = (i) => i % w, Y = (i) => (i / w) | 0;
const flood = (seedIdx, pass) => { const seen = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  for (const i of seedIdx) if (!seen[i] && pass(i)) { seen[i] = 1; q[qt++] = i; }
  while (qh < qt) { const i = q[qh++], x = i % w;
    if (x > 0 && !seen[i - 1] && pass(i - 1)) { seen[i - 1] = 1; q[qt++] = i - 1; }
    if (x < w - 1 && !seen[i + 1] && pass(i + 1)) { seen[i + 1] = 1; q[qt++] = i + 1; }
    if (i >= w && !seen[i - w] && pass(i - w)) { seen[i - w] = 1; q[qt++] = i - w; }
    if (i < n - w && !seen[i + w] && pass(i + w)) { seen[i + w] = 1; q[qt++] = i + w; } }
  return seen; };
const keepParts = (hard, keep) => { const label = new Int32Array(n), q = new Int32Array(n), out = new Float32Array(n);
  for (let s = 0; s < n; s++) { if (!hard[s] || label[s]) continue; let qh = 0, qt = 0; label[s] = 1; q[qt++] = s;
    while (qh < qt) { const i = q[qh++], x = i % w;
      if (x > 0 && hard[i - 1] && !label[i - 1]) { label[i - 1] = 1; q[qt++] = i - 1; }
      if (x < w - 1 && hard[i + 1] && !label[i + 1]) { label[i + 1] = 1; q[qt++] = i + 1; }
      if (i >= w && hard[i - w] && !label[i - w]) { label[i - w] = 1; q[qt++] = i - w; }
      if (i < n - w && hard[i + w] && !label[i + w]) { label[i + w] = 1; q[qt++] = i + w; } }
    if (keep(qt)) for (let k = 0; k < qt; k++) out[q[k]] = 1; }
  return out; };
const border = []; for (let x = 0; x < w; x++) border.push(x, n - w + x); for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
// holes = everything the border cannot reach without crossing the part
const fillHoles = (hard) => { const out = flood(border, (i) => !hard[i]); return Float32Array.from({ length: n }, (_, i) => (out[i] ? 0 : 1)); };
const svgMask = async (body) => channel(sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><rect width="100%" height="100%" fill="black"/>' + body + "</svg>")).flatten({ background: "#000" }).greyscale());
const P = (pts) => pts.map(([x, y]) => (x * w).toFixed(1) + "," + (y * h).toFixed(1)).join(" ");
const poly = (pts) => svgMask('<polygon points="' + P(pts) + '" fill="white"/>');
const line = (pts, halfW) => svgMask('<polyline points="' + P(pts) + '" fill="none" stroke="white" stroke-width="' + 2 * halfW * w + '" stroke-linecap="round" stroke-linejoin="round"/>');

// ── colour classes on median 5 (the print is a halftone; single dots must not decide a class) ──
const med = await sharp(src, raw3).median(5).raw().toBuffer();
const V = new Float32Array(n), S = new Float32Array(n), H = new Float32Array(n), luma = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const r = med[i * 3] / 255, g = med[i * 3 + 1] / 255, b = med[i * 3 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  V[i] = mx; S[i] = mx ? (mx - mn) / mx : 0;
  let hh = 0; if (mx > mn) { if (mx === r) hh = 60 * (((g - b) / (mx - mn) + 6) % 6); else if (mx === g) hh = 60 * ((b - r) / (mx - mn) + 2); else hh = 60 * ((r - g) / (mx - mn) + 4); }
  H[i] = hh;
  luma[i] = (0.2126 * src[i * 3] + 0.7152 * src[i * 3 + 1] + 0.0722 * src[i * 3 + 2]) / 255;
}
const VMIN = env("VMIN", 0.42);
const blue = (i) => H[i] >= 180 && H[i] <= 252 && S[i] > 0.3;
// the halo beside the stem is dark olive-brown: green must be green-dominant and lit
const green = (i) => H[i] >= 55 && H[i] <= 170 && S[i] > 0.3 && V[i] > 0.3 && med[i * 3 + 1] >= med[i * 3] + 10;
const bright = (i) => V[i] > VMIN && !blue(i);

// ── envelopes (normalised, traced in the dark halo on 0.02 grids) ──
const lotusEnv = await poly([[0.30, 0.14], [0.36, 0.105], [0.44, 0.05], [0.52, 0.03], [0.60, 0.025], [0.68, 0.035], [0.76, 0.045], [0.83, 0.095], [0.88, 0.14], [0.94, 0.16], [0.94, 0.195], [0.90, 0.22], [0.885, 0.25], [0.875, 0.30], [0.80, 0.315], [0.70, 0.305], [0.64, 0.31], [0.615, 0.35], [0.57, 0.36], [0.53, 0.335], [0.47, 0.32], [0.42, 0.305], [0.33, 0.31], [0.30, 0.285], [0.295, 0.24], [0.30, 0.20]]);
// stem centre line measured on 0.01 grids (width ≈ .029 w); spots that bite the edge are covered by the core tube
const STEM = [[0.611, 0.33], [0.6115, 0.40], [0.6115, 0.45], [0.6135, 0.50], [0.6145, 0.55], [0.6155, 0.60], [0.613, 0.70], [0.615, 0.75], [0.621, 0.80], [0.633, 0.85], [0.648, 0.90], [0.663, 0.94], [0.678, 0.965], [0.688, 0.975]];
const stemEnv = await line(STEM, 0.019), stemCore = await line(STEM, 0.013);
const podEnv = await svgMask('<ellipse cx="' + 0.6 * w + '" cy="' + 0.174 * h + '" rx="' + 0.085 * w + '" ry="' + 0.05 * h + '" fill="white"/>');
const handEnv = await poly([[0.10, 0.47], [0.17, 0.47], [0.26, 0.43], [0.42, 0.375], [0.51, 0.375], [0.53, 0.42], [0.585, 0.49], [0.645, 0.485], [0.71, 0.50], [0.755, 0.55], [0.758, 0.62], [0.75, 0.68], [0.735, 0.72], [0.722, 0.75], [0.71, 0.78], [0.695, 0.80], [0.68, 0.82], [0.66, 0.845], [0.64, 0.862], [0.615, 0.877], [0.59, 0.89], [0.578, 0.91], [0.572, 0.928], [0.50, 0.93], [0.40, 0.885], [0.35, 0.855], [0.29, 0.845], [0.235, 0.80], [0.19, 0.72], [0.14, 0.68], [0.115, 0.60]]);
const cuffEnv = await poly([[0.0, 0.978], [0.05, 0.966], [0.10, 0.956], [0.15, 0.946], [0.2, 0.922], [0.26, 0.893], [0.30, 0.868], [0.345, 0.843], [0.375, 0.842], [0.40, 0.865], [0.44, 0.895], [0.50, 0.915], [0.56, 0.92], [0.578, 0.926], [0.572, 0.942], [0.552, 0.957], [0.53, 0.971], [0.50, 0.986], [0.475, 1.0], [0.0, 1.0]]);
const eyeEnv = await poly([[0.292, 0.702], [0.31, 0.684], [0.335, 0.668], [0.37, 0.657], [0.41, 0.650], [0.45, 0.649], [0.49, 0.653], [0.525, 0.664], [0.552, 0.68], [0.575, 0.699], [0.588, 0.713], [0.565, 0.72], [0.535, 0.735], [0.495, 0.747], [0.445, 0.753], [0.395, 0.75], [0.355, 0.74], [0.322, 0.724]]);

// ── parts ──
const largest = (hard) => { let best = 0; keepParts(hard, (a) => { if (a > best) best = a; return false; }); return keepParts(hard, (a) => a === best); };
const bigParts = (hard, minA) => keepParts(hard, (a) => a >= minA);
const stemHard = fillHoles(bigParts(map(stemEnv, (v, i) => (v > 0.5 && (green(i) || stemCore[i] > 0.5) ? 1 : 0)), 4000));
const podHard = fillHoles(largest(map(podEnv, (v, i) => (v > 0.5 && lotusEnv[i] > 0.5 && green(i) ? 1 : 0))));
const greenHard = map(stemHard, (v, i) => Math.max(v, podHard[i]));
const lotusHard = fillHoles(bigParts(map(lotusEnv, (v, i) => (v > 0.5 && (bright(i) || greenHard[i]) ? 1 : 0)), 3000));
const cuffHard = fillHoles(bigParts(map(cuffEnv, (v, i) => (v > 0.5 && V[i] > 0.3 ? 1 : 0)), 3000));
// holes are filled on the hand alone (the stem would close the pocket under the curled finger), then the stem is laid under the stem layer
// connectivity is taken with the stem in (one hand; bright ground spots in the envelope stay separate), then the stem is
// taken out before the holes are filled (with it in, the pocket under the curled finger closes)
const handComp = largest(map(handEnv, (v, i) => (v > 0.5 && bright(i) && !cuffHard[i] ? 1 : 0)));
const handOnly = fillHoles(map(handComp, (v, i) => (v && !green(i) && !stemHard[i] ? 1 : 0)));
const handHard = map(handOnly, (v, i) => Math.max(v, handEnv[i] > 0.5 ? stemHard[i] : 0));
const eyeW = await blurF(eyeEnv, 10);

const soft = async (hard) => blurF(map(await blurF(hard, 2.2), (v) => (v > 0.12 ? 1 : 0)), 3);
const handAll = await soft(handHard), lotusA = await soft(lotusHard), greenA = await soft(greenHard), cuffA = await soft(cuffHard);
const eyeA = map(handAll, (v, i) => v * eyeW[i]);
const handA = map(handAll, (v, i) => v * (1 - eyeW[i]));
await withAlpha(src, handA, "hand-hold.png");
await withAlpha(src, eyeA, "eye-touch.png");
await withAlpha(src, lotusA, "lotus-hold.png");
await withAlpha(src, greenA, "stem-hold.png");
await withAlpha(src, cuffA, "cuff-hold.png");

// ── bg-under: every figure (dilated) filled by its nearest outside pixel — L0 travels, no figure may ghost ──
const figureAll = map(handHard, (v, i) => Math.max(v, lotusHard[i], greenHard[i], cuffHard[i]));
const figureWide = map(await blurF(figureAll, 8), (v) => ss(0.03, 0.35, v));
const nearest = new Int32Array(n).fill(-1);
for (let i = 0; i < n; i++) if (figureWide[i] < 0.02) nearest[i] = i;
const d2 = (i, j) => { const dx = (i % w) - (j % w), dy = ((i / w) | 0) - ((j / w) | 0); return dx * dx + dy * dy; };
const relax = (i, q) => { const j = nearest[q]; if (j < 0) return; if (nearest[i] < 0 || d2(i, j) < d2(i, nearest[i])) nearest[i] = j; };
for (let pass = 0; pass < 2; pass++) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x > 0) relax(i, i - 1); if (y > 0) { relax(i, i - w); if (x > 0) relax(i, i - w - 1); if (x < w - 1) relax(i, i - w + 1); } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) relax(i, i + 1); if (y < h - 1) { relax(i, i + w); if (x < w - 1) relax(i, i + w + 1); if (x > 0) relax(i, i + w - 1); } }
}
const srcMed = await sharp(src, raw3).median(9).raw().toBuffer();
const nearestRgb = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { const j = nearest[i] < 0 ? i : nearest[i]; nearestRgb.set(srcMed.subarray(j * 3, j * 3 + 3), i * 3); }
const nearestSoft = await sharp(nearestRgb, raw3).blur(14).raw().toBuffer();
const under = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) under[i * 3 + c] = Math.round(srcMed[i * 3 + c] + (nearestSoft[i * 3 + c] - srcMed[i * 3 + c]) * figureWide[i]);
await sharp(under, raw3).png().toFile(path.join(DIR, "bg-under.png"));

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y) => { let f = 0, amp = 0.5; for (let o = 0; o < 3; o++, amp *= 0.5, x *= 2.03, y *= 2.03) f += amp * vnoise(x, y); return f; };
const MW = Math.round(w / 8), MH = Math.round(h / 8);
const marbleAt = async (ox, oy) => { const q = new Float32Array(MW * MH); let lo = 1e9, hi = -1e9;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const px = (x / MW) * 2 + ox, py = (y / MW) * 2 + oy;
    const qx = fbm(px + 1.7, py + 9.2), qy = fbm(px + 8.3, py + 2.8);
    const rx = fbm(px + 2.5 * qx + 1.2, py + 2.5 * qy + 3.4), ry = fbm(px + 2.5 * qx + 0.9, py + 2.5 * qy + 6.1);
    const v = fbm(px + 2.5 * rx, py + 2.5 * ry); q[y * MW + x] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  return channel(sharp(Buffer.from(Uint8Array.from(q, (v) => Math.round((255 * (v - lo)) / (hi - lo)))), { raw: { width: MW, height: MH, channels: 1 } }).resize(w, h, { kernel: "cubic" })); };
const marble = await marbleAt(0, 0), marble2 = await marbleAt(5.3, 1.1);

// ── night field on the dark-brown halos: value-lifted under, alpha = the dark ground, threshold riding the marble ──
const LIFT = env("LIFT", 0.25), FSIG = env("FSIG", 14), FLO = env("FLO", 0.16), FHI = env("FHI", 0.36), EDGE = env("EDGE", 1.2);
const underV = Float32Array.from({ length: n }, (_, i) => Math.max(under[i * 3], under[i * 3 + 1], under[i * 3 + 2]) / 255);
const vField = await blurF(underV, FSIG);
const fieldAlpha = map(vField, (v, i) => 1 - ss(FLO, FHI, v * (1 + EDGE * (marble[i] - 0.5))));
const lifted = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { const [r, g, bl] = under.subarray(i * 3, i * 3 + 3); const m = Math.max(r, g, bl, 1) / 255, target = LIFT + (1 - LIFT) * m;
  const k = target / m; lifted.set([r, g, bl].map((c) => Math.min(255, Math.round(Math.max(c, 1) * k))), i * 3); }
await withAlpha(await sharp(lifted, raw3).blur(4).raw().toBuffer(), fieldAlpha, "field-layer.png");

const [cx, cy] = T;
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
const dist = Float32Array.from({ length: n }, (_, i) => Math.hypot(X(i) - cx, Y(i) - cy));
const ramp = map(dist, (v) => v / far);
const fieldPhase = await blurF(map(ramp, (v, i) => 1 - (0.5 * v + 0.5 * marble[i])), 10);
await gray(equaliseOver(fieldPhase, fieldAlpha)).blur(6).png().toFile(path.join(DIR, "phase-field.png"));
// r426 v2: equalising over the thin halos packed paletteC 4/6/4 into hairline contours; the raw ramp + marble keeps bands wide and leaving the eye
await gray(fieldPhase).blur(10).png().toFile(path.join(DIR, "phase-field-wide.png"));
await writeFlow((i) => { const dx = X(i) - cx, dy = Y(i) - cy, len = Math.max(1e-5, Math.hypot(dx, dy)); return [dx / len, dy / len, 0.9]; }, "flow-beam.png");
await writeFlow((i) => { const dx = X(i) - cx, dy = Y(i) - cy, len = Math.max(1e-5, Math.hypot(dx, dy)), ux = dx / len, uy = dy / len;
  const th = ((75 * Math.PI) / 180) * Math.sin((2 * Math.PI * (len + 160 * (marble[i] - 0.5))) / 420), c = Math.cos(th), s = Math.sin(th);
  return [ux * c - uy * s, ux * s + uy * c, 0.9]; }, "flow-halo-counter-smooth.png");

// ── L0 phases ──
await gray(map(ramp, (v, i) => 0.72 * v + 0.28 * marble[i])).blur(6).png().toFile(path.join(DIR, "eq-phase-halo.png"));
const underLuma = await channel(sharp(under, raw3).greyscale().blur(16));
const bgW = map(figureWide, (v) => 1 - v);
await gray(equaliseOver(map(ramp, (v, i) => 0.45 * v + 0.35 * marble2[i] + 0.2 * underLuma[i]), bgW)).blur(6).png().toFile(path.join(DIR, "phase-bg.png"));

// ── held parts: fine = ramp + own shading (σ 6), macro = own shading σ 24 / ramp; the eye = distance to the pupil ──
const lumaS5 = await blurF(luma, 5), lumaS6 = await blurF(luma, 6), lumaS24 = await blurF(luma, 24);
const fine = (a) => gray(equaliseOver(map(ramp, (v, i) => 0.5 * v + 0.5 * lumaS6[i]), a)).blur(2);
await fine(handA).png().toFile(path.join(DIR, "phase-hand-luma.png"));
await gray(equaliseOver(ramp, handA)).blur(4).png().toFile(path.join(DIR, "phase-hand.png"));
await fine(lotusA).png().toFile(path.join(DIR, "phase-lotus-luma.png"));
await gray(equaliseOver(lumaS24, lotusA)).blur(4).png().toFile(path.join(DIR, "phase-lotus.png"));
await fine(greenA).png().toFile(path.join(DIR, "phase-stem-luma.png"));
await gray(equaliseOver(ramp, greenA)).blur(4).png().toFile(path.join(DIR, "phase-stem.png"));
await gray(equaliseOver(ramp, cuffA)).blur(4).png().toFile(path.join(DIR, "phase-cuff.png"));
await fine(cuffA).png().toFile(path.join(DIR, "phase-cuff-luma.png"));
const EYE_R = env("EYE_R", 260);
const eyeRamp = map(dist, (v) => clamp01(v / EYE_R));
await gray(equaliseOver(map(eyeRamp, (v, i) => 0.6 * v + 0.4 * lumaS5[i]), eyeA)).blur(2).png().toFile(path.join(DIR, "phase-eye.png"));

// ── debug overlay (half res) ──
{ const dbg = Buffer.alloc(n * 3);
  const cols = [[fieldAlpha, [0, 255, 255]], [handA, [255, 0, 255]], [eyeA, [255, 255, 0]], [lotusA, [255, 255, 255]], [greenA, [0, 255, 0]], [cuffA, [255, 128, 0]]];
  for (let i = 0; i < n; i++) { let c = [src[i * 3] * 0.45, src[i * 3 + 1] * 0.45, src[i * 3 + 2] * 0.45];
    for (const [a, col] of cols) if (a[i] > 0.02) c = c.map((v, k) => v * (1 - 0.55 * a[i]) + col[k] * 0.55 * a[i]);
    dbg.set(c.map((v) => Math.round(v)), i * 3); }
  await sharp(dbg, raw3).resize(Math.round(w / 2), Math.round(h / 2)).png().toFile(path.join(WD, "tools", "debug-parts.png")); }

const share = (m) => (m.reduce((a, c) => a + c, 0) / n).toFixed(3);
const at = (a, [x, y]) => a[y * w + x].toFixed(2);
console.log(JSON.stringify({ share: { hand: share(handA), eye: share(eyeA), lotus: share(lotusA), green: share(greenA), cuff: share(cuffA), field: share(fieldAlpha), bg: share(bgW) },
  atT: { hand: at(handA, T), eye: at(eyeA, T), field: at(fieldAlpha, T) } }));

// ── r426 v3: warm ground (red / orange / brown, bottom right) gets its own prism — the r425 swing pushed brown into olive and lime ──
{
  const ub = await sharp(under, raw3).blur(6).raw().toBuffer();
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const warmHard = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = lin(ub[i * 3]), g = lin(ub[i * 3 + 1]), b = lin(ub[i * 3 + 2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const hue = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360, ch = Math.hypot(A, B);
    warmHard[i] = (hue < 115 || hue > 340) ? ss(0.012, 0.035, ch) : 0; }
  const warmA = map(await blurF(warmHard, 24), (v) => ss(0.3, 0.6, v));
  await withAlpha(under, warmA, "bg-warm.png");
  let acc = 0; for (let i = 0; i < n; i++) acc += warmA[i];
  console.log(JSON.stringify({ warmShare: (acc / n).toFixed(3) }));
}
