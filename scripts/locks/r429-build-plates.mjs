/**
 * r429 buddha-tongue-kiss — plates (sharp only). Airbrushed dark-blue buddha licking a pale woman's lips; pink ground.
 * Hero = the touch (halo override halo@0.4289,0.5975:60/1700). Generic sections from scripts/locks/r426-build-plates.mjs.
 * Isaac final v8 (2026-12-04): the whole buddha head is held still in the source blue (value-lifted, de-grained); colour motion
 * only outside a feathered face ellipse (buddha-rim), the r398-palette field stays in the woman's hair.
 * flow-field.png comes from prepare.
 *   node scripts/locks/r429-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const [, , wdArg] = process.argv;
const WD = path.resolve(wdArg ?? "out/manual-runs/r429-buddha-tongue-kiss");
const DIR = path.join(WD, "layers");
const T = [700, 1740];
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

// ── parts (the picture is airbrushed: every edge is a soft value ramp, so alphas come from blurred value, not from traced outlines) ──
const largest = (hard) => { let best = 0; keepParts(hard, (a) => { if (a > best) best = a; return false; }); return keepParts(hard, (a) => a === best); };
const bigParts = (hard, minA) => keepParts(hard, (a) => a >= minA);
const Vs = await blurF(V, 4), Ss = await blurF(S, 4);
const womanEnv = await poly([[0,0.70],[0.14,0.675],[0.18,0.64],[0.20,0.60],[0.23,0.575],[0.33,0.56],[0.42,0.57],[0.56,0.585],[0.62,0.56],[0.70,0.595],[0.80,0.655],[0.90,0.695],[1,0.75],[1,1],[0,1]]);
const touchEnv = await poly([[0.38,0.42],[0.62,0.42],[0.62,0.56],[0.58,0.60],[0.56,0.625],[0.36,0.625],[0.34,0.58],[0.40,0.55]]);
const pinkish = (i) => (H[i] >= 285 || H[i] <= 20) && S[i] > 0.2 && V[i] > 0.4;
// tongue + lips = the touched part (covers T on purpose, so it is not named hold)
const touchHard = fillHoles(largest(map(touchEnv, (v, i) => (v > 0.5 && pinkish(i) ? 1 : 0))));
// woman = pale (low chroma) inside her envelope, plus what the pale skin encloses (brow, eye)
const paleHard = map(womanEnv, (v, i) => (v > 0.5 && !touchHard[i] && Ss[i] < 0.42 && Vs[i] > env("WV", 0.2) && !(pinkish(i) && S[i] > 0.26) ? 1 : 0));
const womanHard = fillHoles(largest(paleHard));
// ground = the pale pink / lavender that the frame border reaches above her
const bgHard = flood(border, (i) => womanEnv[i] < 0.5 && !touchHard[i] && Ss[i] < 0.55 && Vs[i] > 0.5 && Y(i) < 0.72 * h);
// buddha = everything else; his lit blue (and eyes, bindi) is held by its own value, his black is left to the field
const BLO = env("BLO", -1), BHI = env("BHI", -0.5) /* r429 v5 ("부처가 잘 인지가 안돼"): the whole buddha is held — no field contours inside his head */;
const soft = async (hard) => blurF(map(await blurF(hard, 2.2), (v) => (v > 0.45 ? 1 : 0)), 3);
const womanA0 = await soft(womanHard), touchA = await soft(touchHard), bgA = await soft(Float32Array.from(bgHard));
// her skin fades into the black hair by value as well (ear, temple)
const womanA = map(womanA0, (v, i) => v * Math.max(ss(0.1, 0.3, Vs[i]), paleHard[i] ? 0 : 1));
// the silhouette runs straight down the ears: a 3 px feather there is a vertical wall to session-grade (alpha drop 86), so the ground side fades over σ 9
const bgWide = await blurF(Float32Array.from(bgHard), env("BGS", 9));
const Vb = await blurF(V, env("BVS", 16));
// r429 v5b: below the woman's brow line the black is her hair — it stays the field's (value-keyed), only the buddha's head / chest above is fully held
const HY = env("HY", 0.68);
const buddhaA = Float32Array.from({ length: n }, (_, i) => { const y = Math.floor(i / w) / h, hk = ss(HY - 0.03, HY + 0.03, y); return (1 - hk) * ss(BLO, BHI, Vb[i]) + hk * ss(0.025, 0.12, Vb[i]); }).map((v, i) => v * (1 - womanA0[i]) * (1 - touchA[i]) * (1 - ss(0.05, 0.95, bgWide[i])));
await withAlpha(src, womanA, "woman-hold.png");
await withAlpha(src, touchA, "tongue-touch.png");
// r429 v3: his nose tip and mouth are almost black in the source — the held plate is the source with value lifted by gamma (hue kept)
const GAM = env("GAM", 0.62); const buddhaRgb = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { const m = Math.max(src[i * 3], src[i * 3 + 1], src[i * 3 + 2], 1) / 255, k = Math.min(4, Math.pow(m, GAM) / m);
  for (let c = 0; c < 3; c++) buddhaRgb[i * 3 + c] = Math.min(255, Math.round(src[i * 3 + c] * k)); }
// r429 v4 ("노이즈 낀거같아"): the gamma lift multiplied the print grain on his skin — smooth plate everywhere except real features (eyes, bindi, nose line)
{ const sm = await sharp(buddhaRgb, raw3).median(9).blur(env("BSM", 4)).raw().toBuffer(), sh = await sharp(buddhaRgb, raw3).median(3).raw().toBuffer();
  const Vf = await blurF(V, 3), Vw = await blurF(V, 14);
  const edge = map(await blurF(map(Vf, (v, i) => Math.abs(v - Vw[i])), 4), (v) => ss(0.05, 0.14, v));
  const out = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(sm[i * 3 + c] * (1 - edge[i]) + sh[i * 3 + c] * edge[i]);
  await withAlpha(out, buddhaA, "buddha-hold.png");
  // r429 v6: his face stays still ("부처 얼굴에 색 흐르는거 같은 효과도 빼") — colour motion only on the curls, ears, rim and chest (everything outside a feathered face ellipse)
  const FX = env("FX", 0.505), FY = env("FY", 0.27), FRX = env("FRX", 0.3), FRY = env("FRY", 0.3);
  const rimA = Float32Array.from({ length: n }, (_, i) => { const x = (i % w) / w, y = Math.floor(i / w) / h; const d = Math.hypot((x - FX) / FRX, (y - FY) / FRY); return buddhaA[i] * ss(0.96, 1.2, d); });
  await withAlpha(out, rimA, "buddha-rim.png"); }
// under = the ground and the black: the held blue is taken down to black so nothing of it ghosts under its soft alpha
const srcU = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) srcU[i * 3 + c] = Math.round(src[i * 3 + c] * (1 - buddhaA[i]));

// ── bg-under: every figure (dilated) filled by its nearest outside pixel — L0 travels, no figure may ghost ──
const figureAll = map(womanHard, (v, i) => Math.max(v, touchHard[i]));
const figureWide = map(await blurF(figureAll, 8), (v) => ss(0.03, 0.35, v));
const nearest = new Int32Array(n).fill(-1);
for (let i = 0; i < n; i++) if (figureWide[i] < 0.02) nearest[i] = i;
const d2 = (i, j) => { const dx = (i % w) - (j % w), dy = ((i / w) | 0) - ((j / w) | 0); return dx * dx + dy * dy; };
const relax = (i, q) => { const j = nearest[q]; if (j < 0) return; if (nearest[i] < 0 || d2(i, j) < d2(i, nearest[i])) nearest[i] = j; };
for (let pass = 0; pass < 2; pass++) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x > 0) relax(i, i - 1); if (y > 0) { relax(i, i - w); if (x > 0) relax(i, i - w - 1); if (x < w - 1) relax(i, i - w + 1); } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) relax(i, i + 1); if (y < h - 1) { relax(i, i + w); if (x < w - 1) relax(i, i + w + 1); if (x > 0) relax(i, i + w - 1); } }
}
const srcMed = await sharp(srcU, raw3).median(5).raw().toBuffer();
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
const LIFT = env("LIFT", 0.34), FSIG = env("FSIG", 14), FLO = env("FLO", 0.16), FHI = env("FHI", 0.36), EDGE = env("EDGE", 1.2);
const underV = Float32Array.from({ length: n }, (_, i) => Math.max(under[i * 3], under[i * 3 + 1], under[i * 3 + 2]) / 255);
const vField = await blurF(underV, FSIG);
const fieldAlpha = map(vField, (v, i) => 1 - ss(FLO, FHI, v * (1 + EDGE * (marble[i] - 0.5))));
// r429 v3: two field values — the r425 night (LIFT) and a bright one (LIFT2) for the "overcome the dark" look
for (const [LV, fname] of [[LIFT, "field-layer.png"], [env("LIFT2", 0.47), "field-layer-bright.png"]]) {
const lifted = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { const [r, g, bl] = under.subarray(i * 3, i * 3 + 3); const m = Math.max(r, g, bl, 1) / 255, target = LV + (1 - LV) * m;
  const k = target / m; lifted.set([r, g, bl].map((c) => Math.min(255, Math.round(Math.max(c, 1) * k))), i * 3); }
await withAlpha(await sharp(lifted, raw3).blur(4).raw().toBuffer(), fieldAlpha, fname); }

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
const bgW0 = map(figureWide, (v) => 1 - v);
await gray(equaliseOver(map(ramp, (v, i) => 0.72 * v + 0.28 * marble[i]), bgW0)).blur(6).png().toFile(path.join(DIR, "eq-phase-halo.png"));
const underLuma = await channel(sharp(under, raw3).greyscale().blur(16));
const bgW = map(figureWide, (v) => 1 - v);
await gray(equaliseOver(map(ramp, (v, i) => 0.45 * v + 0.35 * marble2[i] + 0.2 * underLuma[i]), bgW)).blur(6).png().toFile(path.join(DIR, "phase-bg.png"));

// ── held parts ──
const lumaS5 = await blurF(luma, 5), lumaS6 = await blurF(luma, 6), lumaS24 = await blurF(luma, 24);
const fine = (a) => gray(equaliseOver(map(ramp, (v, i) => 0.5 * v + 0.5 * lumaS6[i]), a)).blur(2);
for (const [name, a, macro] of [["woman", womanA, ramp], ["buddha", buddhaA, lumaS24]]) {
  // r429 v4: the buddha's fine plate reads a wider luma (σ14) and is blurred 6 — the σ6 / blur 2 one drew grain-jagged band edges on his forehead
  if (name === "buddha") { const lw = await blurF(luma, env("BLS", 14)); await gray(equaliseOver(map(ramp, (v, i) => 0.5 * v + 0.5 * lw[i]), a)).blur(6).png().toFile(path.join(DIR, "phase-" + name + "-luma.png")); }
  else await fine(a).png().toFile(path.join(DIR, "phase-" + name + "-luma.png"));
  await gray(equaliseOver(macro, a)).blur(4).png().toFile(path.join(DIR, "phase-" + name + ".png")); }
const TR = env("TR", 480);
await gray(equaliseOver(map(dist, (v, i) => 0.6 * clamp01(v / TR) + 0.4 * lumaS5[i]), touchA)).blur(2).png().toFile(path.join(DIR, "phase-touch.png"));

mkdirSync(path.join(WD, "tools"), { recursive: true });
{ const dbg = Buffer.alloc(n * 3);
  const cols = [[fieldAlpha, [0, 255, 255]], [buddhaA, [0, 255, 0]], [womanA, [255, 0, 255]], [touchA, [255, 255, 0]], [bgA, [255, 128, 0]]];
  for (let i = 0; i < n; i++) { let c = [src[i * 3] * 0.45, src[i * 3 + 1] * 0.45, src[i * 3 + 2] * 0.45];
    for (const [a, col] of cols) if (a[i] > 0.02) c = c.map((v, k) => v * (1 - 0.55 * a[i]) + col[k] * 0.55 * a[i]);
    dbg.set(c.map((v) => Math.round(v)), i * 3); }
  await sharp(dbg, raw3).resize(Math.round(w / 2), Math.round(h / 2)).png().toFile(path.join(WD, "tools", "debug-parts.png")); }
const share = (m) => (m.reduce((a, c) => a + c, 0) / n).toFixed(3);
console.log(JSON.stringify({ share: { buddha: share(buddhaA), woman: share(womanA), touch: share(touchA), bg: share(bgA), field: share(fieldAlpha) } }));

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
