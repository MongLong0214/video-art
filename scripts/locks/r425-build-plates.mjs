/**
 * r425 finger-brain-profile (v6, Isaac "합격 … 지금까지 만들었던 모든 결과물들중 압도적으로 가장 만족스러워", 2026-11-30).
 * Engraving in an oval frame on black: a hand presses one finger into an exposed brain; a pink flare rises out of that
 * point inside a blue aurora; below, a woman's profile with sparse hair strands. Hero = halo @ the touch T (override).
 * Every phase and flow starts at T. Recipe and numbers: docs/video-os/01-CREATE-OS.md §3.2 (r425 row).
 * Source-specific (masks): ink / flood / dome envelope / rim → hand-hold · figure-hold (woman below the skull rim) ·
 *   brain-touch (above the rim; covers the hero on purpose, so it is not named "hold") · ring-frame (flat beige).
 *   Hold feather = grow ~2.5 px, then plain σ 3 (σ 1.8 + smoothstep measured an alpha step of 164 = a wall).
 * Generic (from "── hair mass" down): hair mass (the black between strands is hair; the field shows through at .3) ·
 *   aurora-under (figures filled by their nearest outside pixel) · domain-warped fbm marble · field-layer (void lifted
 *   to .25 + .75 V, ANCHOR hue in the black, alpha threshold riding the marble, σ 50, EDGE 1.2) · phase plates (ramp out
 *   of T + marble / own luma, equalised per part) · flow-beam (radial) · flow-halo-counter-smooth (radial turned by a
 *   smooth sine of the distance; prepare's counter plate flips on hard ring edges and tore the aurora).
 *   node scripts/locks/r425-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const WD = path.resolve(wdArg ?? "out/manual-runs/r425-finger-brain-profile");
const DIR = path.join(WD, "layers");
const T = [831, 946];
const DOME = { cx: 725, cy: 1385, a: 610, b: 517 };
const RIM = { x0: 127, y0: 1360, x1: 1333, y1: 1251, sag: 95 };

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
// flood from the seeds through every pixel that passes
const flood = (seedIdx, pass) => { const seen = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  for (const i of seedIdx) if (!seen[i]) { seen[i] = 1; q[qt++] = i; }
  while (qh < qt) { const i = q[qh++], x = i % w;
    if (x > 0 && !seen[i - 1] && pass(i - 1)) { seen[i - 1] = 1; q[qt++] = i - 1; }
    if (x < w - 1 && !seen[i + 1] && pass(i + 1)) { seen[i + 1] = 1; q[qt++] = i + 1; }
    if (i >= w && !seen[i - w] && pass(i - w)) { seen[i - w] = 1; q[qt++] = i - w; }
    if (i < n - w && !seen[i + w] && pass(i + w)) { seen[i + w] = 1; q[qt++] = i + w; } }
  return seen; };
// connected parts of a hard mask: keep(area, minY, maxY) decides
const keepParts = (hard, keep) => { const label = new Int32Array(n), q = new Int32Array(n), out = new Float32Array(n);
  for (let s = 0; s < n; s++) { if (!hard[s] || label[s]) continue; let qh = 0, qt = 0, minY = h, maxY = 0; label[s] = 1; q[qt++] = s;
    while (qh < qt) { const i = q[qh++], x = i % w, y = (i / w) | 0; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (x > 0 && hard[i - 1] && !label[i - 1]) { label[i - 1] = 1; q[qt++] = i - 1; }
      if (x < w - 1 && hard[i + 1] && !label[i + 1]) { label[i + 1] = 1; q[qt++] = i + 1; }
      if (i >= w && hard[i - w] && !label[i - w]) { label[i - w] = 1; q[qt++] = i - w; }
      if (i < n - w && hard[i + w] && !label[i + w]) { label[i + w] = 1; q[qt++] = i + w; } }
    if (keep(qt, minY, maxY)) for (let k = 0; k < qt; k++) out[q[k]] = 1; }
  return out; };

const luma = new Float32Array(n), V = new Float32Array(n), orange = new Float32Array(n), yellow = new Float32Array(n);
for (let i = 0; i < n; i++) {
  const r = src[i * 3] / 255, g = src[i * 3 + 1] / 255, b = src[i * 3 + 2] / 255;
  luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b; V[i] = Math.max(r, g, b);
  orange[i] = clamp01((g - b - 0.08) * 6) * clamp01((r - 0.45) * 5);
  // the finger's fill (255,165,25) against the brain's orange-red strokes (255,110,60) and the red touch glow
  yellow[i] = r > 0.8 && g > 0.52 && b < 0.4 ? 1 : 0;
}
const grad = new Float32Array(n);
for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; grad[i] = Math.min(1, 4 * Math.hypot(luma[i + 1] - luma[i - 1], luma[i + w] - luma[i - w])); }
const hatch4 = await blurF(grad, 4), hatch15 = await blurF(grad, 1.5);

// ── ring: one flat beige (sampled on the left arc), opened so same-colour hand highlights drop out ──
const RC = [0, 0, 0]; { let c = 0; for (let y = 590; y < 612; y += 2) for (let x = 60; x < 100; x += 2) { const i = y * w + x; RC[0] += src[i * 3]; RC[1] += src[i * 3 + 1]; RC[2] += src[i * 3 + 2]; c++; } RC.forEach((_, k) => (RC[k] /= c)); }
const ringCol = Float32Array.from({ length: n }, (_, i) => (Math.hypot(src[i * 3] - RC[0], src[i * 3 + 1] - RC[1], src[i * 3 + 2] - RC[2]) / 255 < 0.12 && hatch4[i] < 0.1 ? 1 : 0));
const ringOpen = map(await blurF(map(await blurF(ringCol, 5), (v) => (v > 0.8 ? 1 : 0)), 5), (v) => (v > 0.2 ? 1 : 0));
const ringBody = keepParts(ringOpen, (area) => area > 5000);
const ringLoose = (i) => Math.hypot(src[i * 3] - RC[0], src[i * 3 + 1] - RC[1], src[i * 3 + 2] - RC[2]) / 255 < 0.16;
const ringIdx = []; for (let i = 0; i < n; i++) if (ringBody[i]) ringIdx.push(i);
// the frame cuts the ring to a sliver along the left / right / top edges: those join by colour from the opened body
const ringJoined = flood(ringIdx, ringLoose);
const ringCore = map(await blurF(Float32Array.from(ringJoined), 4), (v, i) => (v > 0.1 && orange[i] > 0.3 ? 1 : 0));

// ── figure ──
const ink = map(hatch4, (v, i) => (v > 0.12 || orange[i] > 0.5 ? 1 : 0));
const blocked = map(await blurF(ink, 8), (v) => (v > 0.1 ? 1 : 0));
const seeds = [[300, 700], [650, 300], [500, 500], [1100, 850], [1350, 1000], [1480, 900], [700, 60], [1300, 2300], [900, 1750], [200, 2000], [30, 30], [20, 500], [20, 2600], [1610, 620], [1610, 2600], [1600, 2890], [30, 2890]];
const reached = flood(seeds.map(([sx, sy]) => sy * w + sx).filter((i) => !blocked[i]), (i) => !blocked[i]);
const near = await blurF(Float32Array.from(reached), 16);
const fine = map(hatch15, (v, i) => (v > 0.2 || orange[i] > 0.5 ? 1 : 0));
const fineClosed = map(await blurF(map(await blurF(fine, 4), (v) => (v > 0.25 ? 1 : 0)), 4), (v) => (v > 0.75 ? 1 : 0));
const dome = (i) => Math.hypot((X(i) - DOME.cx) / DOME.a, (Y(i) - DOME.cy) / DOME.b);
// the brain has no outline against the aurora: its edge is the outer envelope of its own hatching, read along rays out
// of the dome centre (closing over 2 degrees bridges the blue gaps between strokes); the finger is not brain
const tipClosed = map(await blurF(map(await blurF(yellow, 5), (v) => (v > 0.2 ? 1 : 0)), 5), (v) => (v > 0.8 ? 1 : 0));
// the tip is convex: each row is filled between its first and last fill pixel (red hatch lines open gaps in the key)
const tipRow = new Float32Array(n);
for (let y = 862; y < 936; y++) { let x0 = -1, x1 = -1; for (let x = 750; x < 912; x++) if (tipClosed[y * w + x]) { if (x0 < 0) x0 = x; x1 = x; } for (let x = x0; x0 >= 0 && x <= x1; x++) tipRow[y * w + x] = 1; }
const lit = await blurF(map(orange, (v) => (v > 0.5 ? 1 : 0)), 3);
// round the touch the dome is lit red on a red glow: there the edge is read from the hatching instead of the orange
const dens6 = await blurF(fine, 6);
const NB = 2880, env0 = new Float32Array(NB);
const binOf = (i) => Math.min(NB - 1, Math.floor(((Math.atan2((Y(i) - DOME.cy) / DOME.b, (X(i) - DOME.cx) / DOME.a) + Math.PI) / (2 * Math.PI)) * NB));
for (let i = 0; i < n; i++) { const y = Y(i); if (y < 862 || y >= DOME.cy + 60) continue; const x = X(i); if (lit[i] < 0.4 && !(dens6[i] >= 0.3 && x > 590 && x < 1020 && y < 1000)) continue; if (y < 940 && x > 745 && x < 917 && tipClosed[i]) continue;
  const r = dome(i); if (r < 1.1) { const k = binOf(i); if (r > env0[k]) env0[k] = r; } }
const slide = (a, half, f) => Float32Array.from(a, (_, k) => { let m = a[k]; for (let d = -half; d <= half; d++) m = f(m, a[(k + d + NB) % NB]); return m; });
const envClosed = slide(slide(env0, 16, Math.max), 16, Math.min);
// under the finger the dome's lit edge is hidden: the envelope runs straight across between its two shoulders
{ const k0 = binOf(880 * w + 722), k1 = binOf(905 * w + 938), med = (k) => Array.from({ length: 9 }, (_, d) => envClosed[k + d - 4]).sort((a, c) => a - c)[4];
  const e0 = med(k0 - 6), e1 = med(k1 + 6); for (let k = k0; k <= k1; k++) envClosed[k] = e0 + ((e1 - e0) * (k - k0)) / (k1 - k0); }
const env = Float32Array.from(envClosed, (_, k) => { let s = 0; for (let d = -4; d <= 4; d++) s += envClosed[(k + d + NB) % NB]; return s / 9; });
const domeForce = (i) => Y(i) < DOME.cy + 60 && dome(i) < Math.min(env[binOf(i)] + 0.004, 1.1);
const reachedIdx = []; for (let i = 0; i < n; i++) if (reached[i]) reachedIdx.push(i);
const domeOut = (i) => { const y = Y(i); if (y < 862 || y >= 1250 || tipRow[i]) return false; const r = dome(i), e = env[binOf(i)]; return r >= e + 0.004 && r < e + 0.06; };
const outsideNear = flood(reachedIdx, (i) => (near[i] > 0.05 && !fineClosed[i] && !domeForce(i)) || domeOut(i));
// below the brain the black between sparse hair strands is void too (the marble shows through); dense hatching and
// the hand's shadows keep their black
const density = await blurF(fine, 12);
const nearIdx = []; for (let i = 0; i < n; i++) if (outsideNear[i]) nearIdx.push(i);
const outside = flood(nearIdx, (i) => Y(i) > 1000 && V[i] < 0.1 && !fineClosed[i] && density[i] < 0.3 && !domeForce(i));
// stray grain in the aurora (small, wholly above the brain) and dust go back to L0
const bodyRaw = keepParts(Float32Array.from({ length: n }, (_, i) => ((!outside[i] || (Y(i) > 1300 && orange[i] > 0.5)) && !ringCore[i] ? 1 : 0)), (area, minY, maxY) => (area >= 150 ? !(area < 30000 && maxY < 1000) : minY > 1300));
const bodyOpen = map(await blurF(map(await blurF(bodyRaw, 4), (v) => (v > 0.9 ? 1 : 0)), 5), (v) => (v > 0.05 ? 1 : 0));
const ringNear = await blurF(ringCore, 8);
const sliver = map(bodyRaw, (v, i) => (v && !bodyOpen[i] && ringNear[i] > 0.02 ? 1 : 0));
const bodyHard = map(bodyRaw, (v, i) => (v && !sliver[i] ? 1 : 0));
const ringHard = map(ringCore, (v, i) => (v || sliver[i] ? 1 : 0));

// ── hand: everything above the brain, plus the fingertip by its own fill colour ──
const handHard = Float32Array.from({ length: n }, (_, i) => (bodyHard[i] && (Y(i) < 862 || tipRow[i]) ? 1 : 0));
const womanHard = map(bodyHard, (v, i) => (v && !handHard[i] ? 1 : 0));
// the brain ends on the skull rim's upper edge: the chord between the rim tips plus an elliptic sag
const rimY = (x) => { const u = (x - (RIM.x0 + RIM.x1) / 2) / ((RIM.x1 - RIM.x0) / 2); return RIM.y0 + ((x - RIM.x0) * (RIM.y1 - RIM.y0)) / (RIM.x1 - RIM.x0) + RIM.sag * Math.sqrt(Math.max(0, 1 - u * u)); };
const brainW = Float32Array.from({ length: n }, (_, i) => ss(-6, 30, rimY(X(i)) - Y(i)) * ss(RIM.x0 - 30, RIM.x0 + 10, X(i)) * (1 - ss(RIM.x1 - 10, RIM.x1 + 30, X(i))));

// ── layers ──
// r423 / r409 hold feather: plain σ 3 (max alpha step 32/255 — the approved plates measure 21–40, the σ 1.8 + smoothstep edge measured 164
// and read as a wall on the hanging hair and the finger). Grown ~2.5 px first so the 3 px hair strands keep a solid core.
const soft = async (hard) => blurF(map(await blurF(hard, 2.2), (v) => (v > 0.12 ? 1 : 0)), 3);
const handA = await soft(handHard), womanAll = await soft(womanHard), ringA = await soft(ringHard);
const brainA = map(womanAll, (v, i) => v * brainW[i]);
const womanA = map(womanAll, (v, i) => v * (1 - brainW[i]));
await withAlpha(src, handA, "hand-hold.png");
await withAlpha(src, womanA, "figure-hold.png");
await withAlpha(src, brainA, "brain-touch.png");
await withAlpha(src, ringA, "ring-frame.png");

// ── hair mass: the black between her strands is hair, not void (v1 lit the marble through it and the strands read as debris).
// Per row, from the leftmost to the rightmost dense ink below the skull rim; the field glows through it at HAIR_FIELD only ──
const HAIR_FIELD = 0.3;
// Her silhouette = the ring's interior, below the skull rim, left of the face / neck profile (the rightmost dense ink per row).
// (A per-row left bound stepped in horizontal slabs: the hair reaches the ring, so the ring is the left bound.)
const inkDense = await blurF(map(womanHard, (v, i) => (brainW[i] < 0.5 ? v : 0)), 12);
const rowR = new Float32Array(h).fill(NaN);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inkDense[y * w + x] > 0.15) rowR[y] = x;
const rowMedian = (a, y, r) => { const v = []; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (!Number.isNaN(a[k])) v.push(a[k]); v.sort((p, q) => p - q); return v.length ? v[v.length >> 1] : NaN; };
const ringWall = await blurF(map(ringHard, (v, i) => Math.max(v, handHard[i])), 3);
const corners = [0, w - 1, n - w, n - 1];
const outsideRing = flood(corners, (i) => ringWall[i] < 0.1);
const hairHard = new Float32Array(n);
for (let y = 0; y < h; y++) { const r = rowMedian(rowR, y, 6); if (Number.isNaN(r)) continue;
  for (let x = 0; x <= Math.round(r); x++) { const i = y * w + x; if (!outsideRing[i] && ringHard[i] < 0.5 && y > rimY(Math.max(RIM.x0, Math.min(RIM.x1, x)))) hairHard[i] = 1; } }
// opened at σ 60 first: single rows that reach a far ink speck left thin horizontal slits and slabs in the field
const hairOpen = map(await blurF(hairHard, 60), (v) => (v > 0.5 ? 1 : 0));
const hairMass = map(await blurF(hairOpen, 24), (v) => ss(0.3, 0.7, v));

// ── aurora-under: figure + ring (dilated) filled by their nearest outside pixel — L0 travels, no ink may ghost ──
const figureAll = map(bodyHard, (v, i) => Math.max(v, ringHard[i]));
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
await sharp(under, raw3).png().toFile(path.join(DIR, "aurora-under.png"));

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

// ── night field (r405 / r406): the void value-lifted, alpha = everything the aurora does not light ──
const LIFT = 0.25;
const underV = Float32Array.from({ length: n }, (_, i) => Math.max(under[i * 3], under[i * 3 + 1], under[i * 3 + 2]) / 255);
const vWide = await blurF(underV, 16);
// v1 σ 16, v2 σ 30: the aurora ends on one flat line in the source, so the marble met it on a straight edge across the frame.
// v3: σ 50 and the threshold rides the marble (× 0.4–1.6), so the field laps into the fade in uneven tongues. Black stays fully field.
const EDGE = 1.2;
const vField = await blurF(underV, 50);
const fieldAlpha = map(vField, (v, i) => (1 - ss(0.04, 0.3, v * (1 + EDGE * (marble[i] - 0.5)))) * (1 - (1 - HAIR_FIELD) * hairMass[i]));
// black has no hue: below max-channel .08 the void takes this sapphire, so the value lift does not colour JPEG-grey dust
const ANCHOR = [15, 61, 220];
const lifted = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) { let [r, g, bl] = under.subarray(i * 3, i * 3 + 3); const m = Math.max(r, g, bl, 1) / 255, target = LIFT + (1 - LIFT) * m;
  if (ANCHOR.length === 3) { const t = ss(0.08, 0.22, m), am = Math.max(...ANCHOR); [r, g, bl] = [r, g, bl].map((c, k) => (ANCHOR[k] / am) * m * 255 * (1 - t) + c * t); }
  const k = target / (Math.max(r, g, bl, 1) / 255);
  lifted.set([r, g, bl].map((c) => Math.min(255, Math.round(Math.max(c, 1) * k))), i * 3); }
await withAlpha(await sharp(lifted, raw3).blur(4).raw().toBuffer(), fieldAlpha, "field-layer.png");

const [cx, cy] = T;
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
const dist = Float32Array.from({ length: n }, (_, i) => Math.hypot(X(i) - cx, Y(i) - cy));
const ramp = map(dist, (v) => v / far);
const fieldPhase = await blurF(map(ramp, (v, i) => 1 - (0.5 * v + 0.5 * marble[i])), 10);
await gray(equaliseOver(fieldPhase, fieldAlpha)).blur(6).png().toFile(path.join(DIR, "phase-field.png"));
await writeFlow((i) => { const dx = X(i) - cx, dy = Y(i) - cy, len = Math.max(1e-5, Math.hypot(dx, dy)); return [dx / len, dy / len, 0.9]; }, "flow-beam.png");
// L0 flow. The prepare counter plate flips direction on hard ring edges; on this smooth aurora the advection tore along those arcs
// (v3 6.0 s, x ≈ 208). Same counter-swirl, but the turn angle is a sine of the distance bent by the marble, so there is no edge.
await writeFlow((i) => { const dx = X(i) - cx, dy = Y(i) - cy, len = Math.max(1e-5, Math.hypot(dx, dy)), ux = dx / len, uy = dy / len;
  const th = ((75 * Math.PI) / 180) * Math.sin((2 * Math.PI * (len + 160 * (marble[i] - 0.5))) / 420), c = Math.cos(th), s = Math.sin(th);
  return [ux * c - uy * s, ux * s + uy * c, 0.9]; }, "flow-halo-counter-smooth.png");

// ── L0 phases: the ramp out of the touch, bent by the marble so no band is a compass circle on the smooth aurora ──
await gray(map(ramp, (v, i) => 0.72 * v + 0.28 * marble[i])).blur(6).png().toFile(path.join(DIR, "eq-phase-halo.png"));
const underLuma = await channel(sharp(under, raw3).greyscale().blur(16));
const auroraW = map(vWide, (v, i) => ss(0.1, 0.3, v) * (1 - figureWide[i]));
await gray(equaliseOver(map(ramp, (v, i) => 0.45 * v + 0.35 * marble2[i] + 0.2 * underLuma[i]), auroraW)).blur(6).png().toFile(path.join(DIR, "phase-aurora.png"));

// ── held parts: every phase starts at the touch, then follows the engraving's own shading ──
const lumaS5 = await blurF(luma, 5), lumaS6 = await blurF(luma, 6), lumaS24 = await blurF(luma, 24);
await gray(equaliseOver(map(ramp, (v, i) => 0.5 * v + 0.5 * lumaS6[i]), womanA)).blur(2).png().toFile(path.join(DIR, "phase-woman.png"));
await gray(equaliseOver(lumaS24, womanA)).blur(4).png().toFile(path.join(DIR, "phase-figure.png"));
const brainRamp = map(dist, (v) => clamp01(v / 820));
await gray(brainRamp).png().toFile(path.join(DIR, "phase-brain-ramp.png"));
await gray(equaliseOver(map(brainRamp, (v, i) => 0.6 * v + 0.4 * lumaS5[i]), brainA)).blur(2).png().toFile(path.join(DIR, "phase-brain.png"));
await gray(equaliseOver(ramp, ringA)).blur(4).png().toFile(path.join(DIR, "phase-ring.png"));
// v2 hand: the woman's family (ramp to the touch + the engraving's own shading) — v1's r423 jag plate read as a rash on the fine hatching
await gray(equaliseOver(map(ramp, (v, i) => 0.5 * v + 0.5 * lumaS6[i]), handA)).blur(2).png().toFile(path.join(DIR, "phase-hand-luma.png"));
await gray(equaliseOver(ramp, handA)).blur(4).png().toFile(path.join(DIR, "phase-hand.png"));
// r423 hand plate (value noise 36 / 18 / 9 px + luma s4), with the ramp to the fingertip under it
const grey = () => sharp(path.join(DIR, "source.png")).removeAlpha().greyscale();
await grey().median(3).blur(4).toColourspace("srgb").png().toFile(path.join(DIR, "phase-luma-s4.png"));
await sharp(path.join(DIR, "phase-luma-s4.png")).blur(8).png().toFile(path.join(DIR, "phase-luma-s4-b8.png"));
const [nw, nh] = [w / 4, h / 4];
const ihash = (x, y, k) => { let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 2147483647); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, y, cell, k) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
  const a = ihash(ix, iy, k), b = ihash(ix + 1, iy, k), c = ihash(ix, iy + 1, k), d = ihash(ix + 1, iy + 1, k); return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty; };
const handRamp = equaliseOver(ramp, handA);
const { data: lumaQ, info: lumaInfo } = await sharp(path.join(DIR, "phase-luma-s4.png")).greyscale().resize(nw, nh).raw().toBuffer({ resolveWithObject: true });
const jag = new Float32Array(nw * nh); let lo = 1e9, hi = -1e9;
for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
  const v = 0.4 * handRamp[y * 4 * w + x * 4] + 0.39 * (0.45 * noise(x, y, 9, 1) + 0.33 * noise(x, y, 4.5, 2) + 0.22 * noise(x, y, 2.2, 3)) + 0.21 * lumaQ[(y * nw + x) * lumaInfo.channels] / 255;
  jag[y * nw + x] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
await sharp(Buffer.from(Uint8Array.from(jag, (v) => Math.round(255 * (v - lo) / (hi - lo)))), { raw: { width: nw, height: nh, channels: 1 } }).resize(w, h, { kernel: "cubic" }).blur(2).toColourspace("srgb").png().toFile(path.join(DIR, "phase-hand-jag.png"));

const share = (m) => (m.reduce((a, c) => a + c, 0) / n).toFixed(3);
const at = (a, [x, y]) => a[y * w + x].toFixed(2);
console.log("share hand", share(handA), "woman", share(womanA), "brain", share(brainA), "ring", share(ringA), "field", share(fieldAlpha), "aurora", share(auroraW));
console.log("alpha at the touch: hand-hold", at(handA, T), "figure-hold", at(womanA, T), "brain-touch", at(brainA, T), "field", at(fieldAlpha, T));
