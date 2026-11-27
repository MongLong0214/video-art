/**
 * r423 laser rave hands: POV in a UV rave. Two UV-painted hands reach up from the bottom corners, a crowd of dark
 * silhouettes stands before the stage, white lasers cross above them, and every wall / ceiling / floor surface is UV
 * swirl paint. Route = r405 full prism turn on the room + r404 band morph + r399 advection; hands, crowd and laser
 * lines are held in place, each with its own colour. Isaac rejected light converging on the stage (v15), so nothing
 * here is radial: every phase is the photo's own luminance.
 * - hands-hold: source × traced hand envelopes × (warm UV paint or dark skin), closed σ 14, holes the outside cannot
 *   reach filled (palms carry blue / green spots; finger gaps stay open).
 * - crowd-hold: navy silhouettes in the band between the stage and the hands, closed σ 12.
 * - beams-hold: laser ridges above the crowd (brighter than their σ 12 surround).
 * - source-under: the held parts (dilated) filled by their nearest visible pixel, so L0 can travel without ghosts.
 * - *-m5 / -m9 / -m13: the phone photo's sensor stipple turned into white speckle along the prism band edges. An
 *   edge-preserving median on the layer RGB (alpha untouched) removes it and keeps the band shapes: room 9 px, crowd
 *   and beams 5 px, hands 13 px then 7 px (the source hands are motion-blurred anyway).
 * - phase-luma-s4: the photo's luminance at near-full detail (r383 detail bands), -b8 = the same blurred σ 8.
 * - phase-room3: luminance σ 24, midpoint-equalised (04 §4 pump guard), σ 6. Replaces the radial room phases.
 * - phase-hand-jag: 3-octave value noise (cells 36 / 18 / 9 px) × .65 + phase-luma-s4 × .35. Isaac: the hand pattern
 *   has to be irregular 자글자글, not regular rings (v33) or thick bands that hide the hand (v30–v32).
 *   node scripts/locks/r423-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r423-laser-rave-hands"), "layers");
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { data: src, info } = await sharp(path.join(DIR, "source.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info; const n = w * h;
const raw = { raw: { width: w, height: h, channels: 1 } }, raw3 = { raw: { width: w, height: h, channels: 3 } };
const channel = async (img) => { const { data, info: ci } = await img.raw().toBuffer({ resolveWithObject: true }); return Float32Array.from({ length: n }, (_, i) => data[i * ci.channels] / 255); };
const gray = (f) => sharp(Buffer.from(Uint8Array.from(f, (v) => Math.round(255 * clamp01(v)))), raw);
const blurF = (f, s) => channel(gray(f).blur(s));
const withAlpha = async (rgb, alpha, file) => { const px = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) { px.set(rgb.subarray(i * 3, i * 3 + 3), i * 4); px[i * 4 + 3] = Math.round(255 * clamp01(alpha[i])); }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, file)); };
const median = async (rgb, ...sizes) => { let out = rgb; for (const size of sizes) out = await sharp(out, raw3).median(size).raw().toBuffer(); return out; };
const svgMask = async (body, blur = 0) => { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="black"/>${body}</svg>`; const img = sharp(Buffer.from(svg)); return channel(blur > 0 ? img.blur(blur) : img); };
// holes = not-held pixels that cannot reach the outside (outside > .5) through other not-held pixels
const fillHoles = (alpha, outside) => { const seen = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  for (let i = 0; i < n; i++) if (outside[i] > 0.5 && alpha[i] < 0.5) { seen[i] = 1; q[qt++] = i; }
  while (qh < qt) { const i = q[qh++], x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j] && alpha[j] < 0.5) { seen[j] = 1; q[qt++] = j; } }
  return Float32Array.from(alpha, (v, i) => (alpha[i] < 0.5 && !seen[i] ? 1 : v)); };
const P = (pts) => pts.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");
const poly = (pts) => `<polygon points="${P(pts)}" fill="white"/>`;
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const feat = async (sigma) => { const b = await sharp(src, raw3).blur(sigma).raw().toBuffer();
  const L = new Float32Array(n), C = new Float32Array(n), H = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = s2l(b[i*3]/255), g = s2l(b[i*3+1]/255), bl = s2l(b[i*3+2]/255);
    const l = Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*bl), m = Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*bl), s = Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*bl);
    L[i] = 0.2104542553*l+0.793617785*m-0.0040720468*s; const A = 1.9779984951*l-2.428592205*m+0.4505937099*s, B = 0.0259040371*l+0.7827717662*m-0.808675766*s;
    C[i] = Math.hypot(A, B); H[i] = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360; }
  return { L, C, H }; };
const f3 = await feat(3), f1 = await feat(1.5), f12 = await feat(12), f5 = await feat(5);
const yN = (i) => ((i / w) | 0) / h;
const STAGE = [0.42, 0.37]; // between the two laser emitters: the beam key leaves the stage glow alone
const [vx, vy] = [STAGE[0] * w, STAGE[1] * h];

// ── hands: traced envelopes × (warm UV paint or dark skin / forearm), closed ──
const LHAND = [[0,.665],[.039,.663],[.088,.690],[.120,.685],[.150,.637],[.175,.604],[.218,.602],[.235,.618],[.252,.603],[.292,.602],[.309,.617],[.325,.614],[.355,.628],[.380,.654],[.377,.687],[.349,.718],[.341,.769],[.328,.810],[.304,.852],[.284,.920],[.272,1],[0,1]];
const RHAND = [[.591,.646],[.625,.637],[.647,.613],[.689,.611],[.717,.617],[.745,.617],[.778,.633],[.815,.650],[.864,.661],[.917,.684],[.962,.706],[.988,.752],[1,.773],[1,1],[.741,1],[.725,.920],[.686,.879],[.662,.838],[.635,.783],[.610,.728],[.586,.680]];
const handEnv = await svgMask(poly(LHAND) + poly(RHAND), 6);
const handKey = Float32Array.from({ length: n }, (_, i) => {
  const warm = (f3.H[i] > 300 || f3.H[i] < 85) ? ss(0.06, 0.1, f3.C[i]) : 0;
  const dark = 1 - ss(0.2, 0.3, f3.L[i]);
  return handEnv[i] * Math.max(warm, dark);
});
const handClosed = Float32Array.from(await blurF(handKey, 14), (v) => ss(0.4, 0.62, v));
const handAlpha = await blurF(fillHoles(handClosed, Float32Array.from(handEnv, (v) => 1 - v)), 3);
await withAlpha(src, handAlpha, "hands-hold.png");
await withAlpha(await median(src, 13, 7), handAlpha, "hands-hold-m13.png");

// ── crowd: dark silhouettes in the band between the stage and the hands ──
const crowdBand = Float32Array.from({ length: n }, (_, i) => ss(0.375, 0.405, yN(i)) * (1 - ss(0.66, 0.74, yN(i))));
// silhouettes are navy-blue, not black (L .3–.5); the stage glow and the floor's pink streaks are brighter
const crowdKey = Float32Array.from({ length: n }, (_, i) => crowdBand[i] * (1 - ss(0.46, 0.58, f5.L[i])) * (1 - handEnv[i]));
const crowdClosed = Float32Array.from(await blurF(crowdKey, 12), (v) => ss(0.35, 0.6, v));
const crowdAlpha = await blurF(fillHoles(crowdClosed, Float32Array.from(crowdBand, (v) => 1 - v)), 3);
await withAlpha(src, crowdAlpha, "crowd-hold.png");

// ── laser lines: bright ridges above the crowd (a line brighter than its σ 12 surround), never on the stage glow ──
const stageClear = Float32Array.from({ length: n }, (_, i) => ss(70, 140, Math.hypot((i % w) - vx, ((i / w) | 0) - vy)));
const beamKey = Float32Array.from({ length: n }, (_, i) => (1 - ss(0.38, 0.42, yN(i))) * ss(0.025, 0.07, f1.L[i] - f12.L[i]) * ss(0.58, 0.72, f1.L[i]) * stageClear[i]);
const beamAlpha = await blurF(Float32Array.from(await blurF(beamKey, 3), (v) => ss(0.15, 0.45, v)), 1.5);
await withAlpha(src, beamAlpha, "beams-hold.png");
const srcM5 = await median(src, 5);
await withAlpha(srcM5, crowdAlpha, "crowd-hold-m5.png");
await withAlpha(srcM5, beamAlpha, "beams-hold-m5.png");

// prepare's figure-hold is a generic oval: replaced by the union so grade's hold checks read the real silhouettes
const figure = Float32Array.from(handAlpha, (v, i) => Math.max(v, crowdAlpha[i], beamAlpha[i]));
await withAlpha(src, figure, "figure-hold.png");

// ── source-under: held parts (dilated) filled by their nearest visible pixel — L0 travels, nothing held may ghost ──
const figureWide = Float32Array.from(await blurF(figure, 8), (v) => ss(0.03, 0.35, v));
const nearest = new Int32Array(n).fill(-1);
for (let i = 0; i < n; i++) if (figureWide[i] < 0.02) nearest[i] = i;
const d2 = (i, j) => { const dx = (i % w) - (j % w), dy = ((i / w) | 0) - ((j / w) | 0); return dx * dx + dy * dy; };
const relax = (i, q) => { const j = nearest[q]; if (j < 0) return; if (nearest[i] < 0 || d2(i, j) < d2(i, nearest[i])) nearest[i] = j; };
for (let pass = 0; pass < 2; pass++) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x > 0) relax(i, i - 1); if (y > 0) { relax(i, i - w); if (x > 0) relax(i, i - w - 1); if (x < w - 1) relax(i, i - w + 1); } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) relax(i, i + 1); if (y < h - 1) { relax(i, i + w); if (x < w - 1) relax(i, i + w + 1); if (x > 0) relax(i, i + w - 1); } }
}
const nearestRgb = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { const j = nearest[i] < 0 ? i : nearest[i]; nearestRgb.set(src.subarray(j * 3, j * 3 + 3), i * 3); }
// soften the Voronoi streaks of the fill (σ 6) — only the fill, never the visible source
const nearestSoft = await sharp(nearestRgb, raw3).blur(6).raw().toBuffer();
const under = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) under[i * 3 + c] = Math.round(src[i * 3 + c] + (nearestSoft[i * 3 + c] - src[i * 3 + c]) * figureWide[i]);
await sharp(under, raw3).png().toFile(path.join(DIR, "source-under.png"));
await sharp(await median(under, 9), raw3).png().toFile(path.join(DIR, "source-under-m9.png"));

// ── phases: the photo's own luminance, never a radial ramp ──
const grey = () => sharp(path.join(DIR, "source.png")).removeAlpha().greyscale();
await grey().median(3).blur(4).toColourspace("srgb").png().toFile(path.join(DIR, "phase-luma-s4.png"));
await sharp(path.join(DIR, "phase-luma-s4.png")).blur(8).png().toFile(path.join(DIR, "phase-luma-s4-b8.png"));
const wide = await grey().blur(24).raw().toBuffer();
const hist = new Float64Array(256);
for (const v of wide) hist[v]++;
const lut = new Uint8Array(256);
for (let v = 0, acc = 0; v < 256; v++) { lut[v] = Math.round((255 * (acc + hist[v] / 2)) / wide.length); acc += hist[v]; }
await sharp(Buffer.from(wide.map((v) => lut[v])), raw).blur(6).toColourspace("srgb").png().toFile(path.join(DIR, "phase-room3.png"));

// value noise on a quarter-size grid, so a cell of 9 there is 36 px here
const [nw, nh] = [w / 4, h / 4];
const hash = (x, y, k) => { let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 2147483647); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, y, cell, k) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
  const a = hash(ix, iy, k), b = hash(ix + 1, iy, k), c = hash(ix, iy + 1, k), d = hash(ix + 1, iy + 1, k); return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty; };
const { data: lumaQ, info: lumaInfo } = await sharp(path.join(DIR, "phase-luma-s4.png")).greyscale().resize(nw, nh).raw().toBuffer({ resolveWithObject: true });
const jag = new Float32Array(nw * nh); let lo = 1e9, hi = -1e9;
for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
  const v = 0.65 * (0.45 * noise(x, y, 9, 1) + 0.33 * noise(x, y, 4.5, 2) + 0.22 * noise(x, y, 2.2, 3)) + 0.35 * lumaQ[(y * nw + x) * lumaInfo.channels] / 255;
  jag[y * nw + x] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
const jagPx = Buffer.from(Uint8Array.from(jag, (v) => Math.round(255 * (v - lo) / (hi - lo))));
await sharp(jagPx, { raw: { width: nw, height: nh, channels: 1 } }).resize(w, h, { kernel: "cubic" }).blur(2).toColourspace("srgb").png().toFile(path.join(DIR, "phase-hand-jag.png"));

const share = (m) => (m.reduce((a, b) => a + b, 0) / n).toFixed(3);
console.log("share hands", share(handAlpha), "crowd", share(crowdAlpha), "beams", share(beamAlpha), "figure", share(figure));
