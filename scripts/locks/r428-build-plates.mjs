/**
 * r428 lotus-mushroom-void — plates (sharp only). A blue-skinned woman whose head is a lotus over mushroom caps, oil-slick
 * body with a black void in the chest, blue sky over an oil-slick ground. Hero = the void centre T (halo override).
 * Generic sections copied from scripts/locks/r427-build-plates.mjs (r425 recipe family, docs/video-os/01-CREATE-OS.md §3.2).
 * Isaac final v9 (2026-12-03, "최종본으로 찍어 … Indianness Summer … 첨부터"). The sky is the r398-palette night field; rings leave the void.
 * flow-field.png comes from prepare (hero halo@0.5008,0.7986:150/1700).
 *   node scripts/locks/r428-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const [, , wdArg] = process.argv;
const WD = path.resolve(wdArg ?? "out/manual-runs/r428-lotus-mushroom-void");
const DIR = path.join(WD, "layers");
mkdirSync(path.join(WD, "tools"), { recursive: true });
const T = [817, 2326];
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

// ── envelopes (normalised, traced on 0.02 grids) ──
// figEnv is exact where the ground is oil slick (cap at the left edge, left stem, shoulders, arms) and generous where it is plain blue sky
const figEnv = await poly([[0.30,0.10],[0.50,0.085],[0.62,0.085],[0.78,0.12],[0.88,0.17],[0.90,0.24],[0.88,0.29],[1.0,0.33],[1.0,0.47],[0.985,0.56],[0.80,0.60],[0.80,0.655],[0.832,0.695],[0.8356,0.753],[0.8254,0.81],[0.812,0.867],[0.808,0.924],[0.812,1.0],[0.1855,1.0],[0.189,0.924],[0.192,0.867],[0.189,0.814],[0.182,0.753],[0.181,0.695],[0.189,0.6725],[0.209,0.657],[0.24,0.648],[0.21,0.62],[0.195,0.55],[0.19,0.462],[0.10,0.466],[0.0,0.462],[0.0,0.43],[0.04,0.395],[0.10,0.368],[0.18,0.352],[0.20,0.34],[0.07,0.295],[0.06,0.25],[0.10,0.20],[0.12,0.15],[0.20,0.12]]);
const faceEnv = await poly([[0.475,0.447],[0.50,0.4455],[0.62,0.4455],[0.626,0.467],[0.655,0.479],[0.647,0.503],[0.63,0.513],[0.616,0.527],[0.595,0.544],[0.588,0.558],[0.588,0.597],[0.60,0.612],[0.605,0.625],[0.42,0.625],[0.4155,0.618],[0.4366,0.5966],[0.435,0.561],[0.426,0.5456],[0.4015,0.53],[0.389,0.512],[0.38,0.485],[0.37,0.479],[0.43,0.462]]);
const neckStem = await line([[0.522,0.557],[0.528,0.60],[0.535,0.63]], 0.019);
const lotusEnv = await poly([[0.05,0.26],[0.12,0.14],[0.30,0.09],[0.62,0.08],[0.80,0.12],[0.90,0.19],[0.90,0.27],[0.86,0.305],[0.70,0.312],[0.575,0.343],[0.51,0.345],[0.51,0.40],[0.50,0.44],[0.455,0.44],[0.462,0.345],[0.37,0.345],[0.23,0.335],[0.08,0.29]]);
const bodyEnv = await poly([[0.0,0.67],[0.18,0.66],[0.24,0.648],[0.30,0.655],[0.42,0.66],[0.60,0.66],[0.70,0.652],[0.76,0.652],[0.83,0.67],[1.0,0.67],[1.0,1.0],[0.0,1.0]]);

// ── parts ──
const bigParts = (hard, minA) => keepParts(hard, (a) => a >= minA);
const med7 = await sharp(src, raw3).median(7).raw().toBuffer();
const sky = new Float32Array(n);
for (let i = 0; i < n; i++) { const r = med7[i * 3] / 255, g = med7[i * 3 + 1] / 255, b = med7[i * 3 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let hh = 0; if (mx > mn) { if (mx === r) hh = 60 * (((g - b) / (mx - mn) + 6) % 6); else if (mx === g) hh = 60 * ((b - r) / (mx - mn) + 2); else hh = 60 * ((r - g) / (mx - mn) + 4); }
  sky[i] = hh >= 185 && hh <= 216 && (mx - mn) / Math.max(mx, 1e-5) > 0.8 && mx > 0.7 ? 1 : 0; }
// sky inside the envelope: only above the shoulders, never on the face (the skin is the sky's blue), and only as large pieces
const SKYMIN = env("SKYMIN", 5000);
const skyIn = bigParts(Float32Array.from({ length: n }, (_, i) => (sky[i] && faceEnv[i] < 0.5 && bodyEnv[i] < 0.5 ? 1 : 0)), SKYMIN);
const figHard = bigParts(map(figEnv, (v, i) => (v > 0.5 && !skyIn[i] ? 1 : 0)), 3000);
const faceHard = map(faceEnv, (v, i) => (v > 0.5 && figHard[i] && neckStem[i] < 0.5 ? 1 : 0));
const lotusHard = map(lotusEnv, (v, i) => (v > 0.5 && figHard[i] ? 1 : 0));
const bodyHard = map(bodyEnv, (v, i) => (v > 0.5 && figHard[i] ? 1 : 0));
const mushHard = map(figHard, (v, i) => (v && !faceHard[i] && !lotusHard[i] && !bodyHard[i] ? 1 : 0));

// r428 v7: threshold .45 (no dilation) — at .12 a rim of sky rode on every figure edge and read as a cyan outline
const soft = async (hard) => blurF(map(await blurF(hard, 2.2), (v) => (v > env("SOFT_T", 0.6) ? 1 : 0)), 3);
const faceA = await soft(faceHard), lotusA = await soft(lotusHard), bodyAll = await soft(bodyHard), mushA = await soft(mushHard);
const TR0 = env("TR0", 260), TR1 = env("TR1", 420);
const touchW = Float32Array.from({ length: n }, (_, i) => 1 - ss(TR0, TR1, Math.hypot(X(i) - T[0], (Y(i) - T[1]) * 0.85)));
const touchA = map(bodyAll, (v, i) => v * touchW[i]);
const bodyA = map(bodyAll, (v, i) => v * (1 - touchW[i]));
await withAlpha(src, bodyA, "body-hold.png");
await withAlpha(src, touchA, "void-touch.png");
await withAlpha(src, lotusA, "lotus-hold.png");
await withAlpha(src, mushA, "mush-hold.png");
await withAlpha(src, faceA, "face-hold.png");

// ── bg-under: every figure (dilated) filled by its nearest outside pixel — L0 travels, no figure may ghost ──
const figureAll = figHard;
const figureWide = map(await blurF(figureAll, 8), (v) => ss(0.03, 0.35, v));
const nearest = new Int32Array(n).fill(-1);
for (let i = 0; i < n; i++) if (figureWide[i] < 0.02) nearest[i] = i;
const d2 = (i, j) => { const dx = (i % w) - (j % w), dy = ((i / w) | 0) - ((j / w) | 0); return dx * dx + dy * dy; };
const relax = (i, q) => { const j = nearest[q]; if (j < 0) return; if (nearest[i] < 0 || d2(i, j) < d2(i, nearest[i])) nearest[i] = j; };
for (let pass = 0; pass < 2; pass++) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x > 0) relax(i, i - 1); if (y > 0) { relax(i, i - w); if (x > 0) relax(i, i - w - 1); if (x < w - 1) relax(i, i - w + 1); } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) relax(i, i + 1); if (y < h - 1) { relax(i, i + w); if (x < w - 1) relax(i, i + w + 1); if (x > 0) relax(i, i + w - 1); } }
}
const srcMed = await sharp(src, raw3).median(env("UMED", 3)).raw().toBuffer(); // r427: the mosaic cells are the ground; median 9 melted them into liquid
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
const RMAX = env("RMAX", 99999), FMAX = env("FMAX", 1), LIFT = env("LIFT", 0.25), FSIG = env("FSIG", 14), FLO = env("FLO", 2), FHI = env("FHI", 3), EDGE = env("EDGE", 0.6);
const underV = Float32Array.from({ length: n }, (_, i) => Math.max(under[i * 3], under[i * 3 + 1], under[i * 3 + 2]) / 255);
const vField = await blurF(underV, FSIG);
// r427: the night field sits only on the dark-brown inner sunburst ring (warm hue, mid value) — never on the blue ring or the red ground
const brownHard = new Float32Array(n);
{ const ub0 = await sharp(under, raw3).blur(10).raw().toBuffer();
  for (let i = 0; i < n; i++) { const r = ub0[i * 3] / 255, g = ub0[i * 3 + 1] / 255, b = ub0[i * 3 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); const s = mx ? (mx - mn) / mx : 0;
    let hh = 0; if (mx > mn) { if (mx === r) hh = 60 * (((g - b) / (mx - mn) + 6) % 6); else if (mx === g) hh = 60 * ((b - r) / (mx - mn) + 2); else hh = 60 * ((r - g) / (mx - mn) + 4); }
    // r428 v7: everything above the slick ground is field (green / white cloud specks left holes in the pattern); lower down only sky-blue is
    brownHard[i] = Math.max(1 - ss(0.40 * h, 0.47 * h, Y(i)), ss(170, 185, hh) * (1 - ss(222, 235, hh)) * ss(0.5, 0.7, s)); } }
const brownW = await blurF(brownHard, 12);
const fieldAlpha = map(vField, (v, i) => FMAX * brownW[i] * (1 - ss(FLO, FHI, v * (1 + EDGE * (marble[i] - 0.5)))));
const lifted = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { const [r, g, bl] = under.subarray(i * 3, i * 3 + 3); const m = Math.max(r, g, bl, 1) / 255, target = LIFT + (1 - LIFT) * m;
  const k = (env("FDARK", 1) * target) / m; lifted.set([r, g, bl].map((c) => Math.min(255, Math.round(Math.max(c, 1) * k))), i * 3); }
await withAlpha(await sharp(lifted, raw3).blur(4).raw().toBuffer(), fieldAlpha, "field-layer.png");

const [cx, cy] = T;
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
const dist = Float32Array.from({ length: n }, (_, i) => Math.hypot(X(i) - cx, Y(i) - cy));
const ramp = map(dist, (v) => v / far);
// r428 v6: rings leave the void — the ramp leads, the marble only bends them
const fieldPhase = await blurF(map(ramp, (v, i) => 1 - (env("PRAMP", 0.72) * v + (1 - env("PRAMP", 0.72)) * marble[i])), 10);
await gray(equaliseOver(fieldPhase, fieldAlpha)).blur(6).png().toFile(path.join(DIR, "phase-field.png"));
// r426 v2: equalising over the thin halos packed paletteC 4/6/4 into hairline contours; the raw ramp + marble keeps bands wide and leaving the eye
await gray(fieldPhase).blur(10).png().toFile(path.join(DIR, "phase-field-wide.png"));
await writeFlow((i) => { const dx = X(i) - cx, dy = Y(i) - cy, len = Math.max(1e-5, Math.hypot(dx, dy)); return [dx / len, dy / len, 0.9]; }, "flow-beam.png");
await writeFlow((i) => { const dx = X(i) - cx, dy = Y(i) - cy, len = Math.max(1e-5, Math.hypot(dx, dy)), ux = dx / len, uy = dy / len;
  const th = ((75 * Math.PI) / 180) * Math.sin((2 * Math.PI * (len + 160 * (marble[i] - 0.5))) / 420), c = Math.cos(th), s = Math.sin(th);
  return [ux * c - uy * s, ux * s + uy * c, 0.9]; }, "flow-halo-counter-smooth.png");

// ── L0 phases ──
// r427: the pupil sits in the upper third, so the raw ramp is skewed to far values (pumpShare .24) — equalise over the ground
const bgW0 = map(figureWide, (v) => 1 - v);
await gray(equaliseOver(map(ramp, (v, i) => 0.72 * v + 0.28 * marble[i]), bgW0)).blur(6).png().toFile(path.join(DIR, "eq-phase-halo.png"));
const underLuma = await channel(sharp(under, raw3).greyscale().blur(16));
const bgW = map(figureWide, (v) => 1 - v);
await gray(equaliseOver(map(ramp, (v, i) => 0.45 * v + 0.35 * marble2[i] + 0.2 * underLuma[i]), bgW)).blur(6).png().toFile(path.join(DIR, "phase-bg.png"));

// ── held parts: fine = ramp + own shading (σ 6), macro = own shading σ 24 / ramp; the touched part = distance to the void ──
const lumaS5 = await blurF(luma, 5), lumaS6 = await blurF(luma, 6), lumaS24 = await blurF(luma, 24);
const fine = (a) => gray(equaliseOver(map(ramp, (v, i) => 0.5 * v + 0.5 * lumaS6[i]), a)).blur(2);
for (const [name, a, macro] of [["body", bodyA, ramp], ["lotus", lotusA, lumaS24], ["mush", mushA, ramp], ["face", faceA, lumaS24]]) {
  await fine(a).png().toFile(path.join(DIR, "phase-" + name + "-luma.png"));
  await gray(equaliseOver(macro, a)).blur(4).png().toFile(path.join(DIR, "phase-" + name + ".png")); }
const touchRamp = map(dist, (v) => clamp01(v / TR1));
await gray(equaliseOver(map(touchRamp, (v, i) => 0.6 * v + 0.4 * lumaS5[i]), touchA)).blur(2).png().toFile(path.join(DIR, "phase-void.png"));

{ const dbg = Buffer.alloc(n * 3);
  const cols = [[bodyA, [255, 0, 255]], [touchA, [255, 255, 0]], [lotusA, [255, 255, 255]], [mushA, [0, 255, 0]], [faceA, [255, 128, 0]]];
  for (let i = 0; i < n; i++) { let c = [src[i * 3] * 0.45, src[i * 3 + 1] * 0.45, src[i * 3 + 2] * 0.45];
    for (const [a, col] of cols) if (a[i] > 0.02) c = c.map((v, k) => v * (1 - 0.55 * a[i]) + col[k] * 0.55 * a[i]);
    dbg.set(c.map((v) => Math.round(v)), i * 3); }
  await sharp(dbg, raw3).resize(Math.round(w / 2), Math.round(h / 2)).png().toFile(path.join(WD, "tools", "debug-parts.png")); }
const share = (m) => (m.reduce((a, c) => a + c, 0) / n).toFixed(3);
console.log(JSON.stringify({ share: { body: share(bodyA), touch: share(touchA), lotus: share(lotusA), mush: share(mushA), face: share(faceA), bg: share(bgW) } }));

// ── warm ground (red / orange / tan) on its own prism (r426 v7b role) ──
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
