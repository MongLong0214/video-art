/**
 * r409 mushroom spine profile: a dark human head-and-neck silhouette in profile (black rim) holds a lavender mushroom,
 * a pink/orange skull, a purple/yellow spine and an orange-dotted root net. A gold/magenta particle burst sprays out of
 * the cap top above the crown, two side sprays cross the head at eye height, and the field is a teal → green → orange
 * gradient of melting bands. Hero = beam @ the cap top (override; prepare's detector read the stem as a downward stream
 * and held the burst in an oval).
 * Route: L0 in-place prism + travel out of the cap (burst, side sprays, field); L1 the silhouette held in its own colours.
 * - phase-mix-soft / phase-mix-eq / phase-luma-s4 / s8: as r407 (equalised, 04 §4 pump guard). phase-luma-hybrid-soft: σ 8.
 * - env: the silhouette, traced row by row between the left and right dark rim (a flood fill leaked through the rim
 *   wherever the burst or the sprays cover it). Above the crown cut (y .185–.2) the whole frame is burst: never held. Inside the spray ellipses only the bright
 *   particles leave the hold (they belong to the hero); the dark head between them stays held.
 * - figure-hold = source × env; phase-figure = luma σ 24 equalised over env.
 * - phase-beam: radial ramp from the cap top, unclamped to the far corner (r404), equalised over the frame outside env.
 * - phase-beam-luma: 0.75 cap-distance ramp + 0.25 luma σ 8, equalised outside env (the prism's hue phase).
 * - flow-beam: radial out of the cap; below the crown the field also rises (heat over the melting bands).
 * - sketch set (r409-sketch1): field-layer (source outside env minus the burst particles) · phase-field (cap distance +
 *   fbm marble, eq over the field) · flow-beam-counter (110 px bands) · flow-beam-drip (burst out, field melts down).
 *   node scripts/locks/r409-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r409-mushroom-spine-profile"), "layers");
const HERO = [0.49, 0.15];
const CROWN_CUT = [0.185, 0.2];
// side sprays crossing the head at eye height: centre, radii (normalised)
const SPRAYS = [[0.27, 0.367, 0.19, 0.03], [0.84, 0.355, 0.11, 0.024]];
const RIM_V = 0.3;
const RIM_RUN = 6;
const SPRAY_ROWS = [0.335, 0.405];
// head-top ellipse: centre, radii (normalised), through the traced y .22 row edges (.188 / .792)
const CROWN = [0.49, 0.3, 0.42, 0.115];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const equalise = (plate) => {
  const cdf = new Float64Array(256);
  for (const v of plate) cdf[v]++;
  for (let v = 1; v < 256; v++) cdf[v] += cdf[v - 1];
  return Buffer.from(plate.map((v) => Math.round((255 * cdf[v]) / plate.length)));
};
const srcImg = () => sharp(path.join(DIR, "source.png")).removeAlpha();
const { data: src, info } = await srcImg().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const n = w * h;
const raw = { raw: { width: w, height: h, channels: 1 } };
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
const norm = (x, y) => {
  const len = Math.max(1e-5, Math.hypot(x, y));
  return [x / len, y / len];
};
const nxOf = (i) => (i % w) / w;
const nyOf = (i) => ((i / w) | 0) / h;

const mixSoft = await sharp(path.join(DIR, "phase-mix.png")).blur(8).extractChannel(0).raw().toBuffer();
await sharp(mixSoft, raw).png().toFile(path.join(DIR, "phase-mix-soft.png"));
await sharp(equalise(mixSoft), raw).png().toFile(path.join(DIR, "phase-mix-eq.png"));
// phase-luma-hybrid-soft: prepare's hold prism phase blurred σ 8 (r400 p6: the golden's fine phase plates read 자글자글)
const hybridSoft = await sharp(path.join(DIR, "phase-luma-hybrid.png")).blur(8).extractChannel(0).raw().toBuffer();
await sharp(hybridSoft, raw).png().toFile(path.join(DIR, "phase-luma-hybrid-soft.png"));
for (const sigma of [4, 8]) {
  const luma = await srcImg().toColourspace("b-w").blur(sigma).extractChannel(0).raw().toBuffer();
  await sharp(equalise(luma), raw).png().toFile(path.join(DIR, `phase-luma-s${sigma}.png`));
}

// env: a profile silhouette has one left and one right rim per row. Scan each row inward from both frame edges to the
// first dark-rim run (max channel σ3 < RIM_V for ≥ RIM_RUN px; the rim is dark green 22,42,14, the field is saturated
// V ≥ .45), median the edges over ±20 rows, bridge the side-spray rows (the sprays cross the rim there), and keep the
// crown rows inside the y .22 row's edges (the burst base covers the crown rim).
const { data: rgb3 } = await srcImg().blur(3).raw().toBuffer({ resolveWithObject: true });
const vAt = (x, y) => {
  const i = (y * w + x) * 3;
  return Math.max(rgb3[i], rgb3[i + 1], rgb3[i + 2]) / 255;
};
const scan = (y, from, step) => {
  let run = 0;
  for (let x = from; x >= 0 && x < w; x += step) {
    run = vAt(x, y) < RIM_V ? run + 1 : 0;
    if (run >= RIM_RUN) return x - step * (RIM_RUN - 1);
  }
  return -1;
};
const median = (a, y, k) => {
  const v = [];
  for (let j = Math.max(0, y - k); j < Math.min(h, y + k); j++) if (a[j] >= 0) v.push(a[j]);
  v.sort((p, q) => p - q);
  return v.length ? v[v.length >> 1] : -1;
};
const edgeL = Float64Array.from({ length: h }, (_, y) => scan(y, 0, 1));
const edgeR = Float64Array.from({ length: h }, (_, y) => scan(y, w - 1, -1));
const left = Float64Array.from(edgeL, (_, y) => median(edgeL, y, 20));
const right = Float64Array.from(edgeR, (_, y) => median(edgeR, y, 20));
const [b0, b1] = SPRAY_ROWS.map((v) => Math.round(v * h));
for (let y = b0; y <= b1; y++) {
  const t = (y - b0) / (b1 - b0);
  left[y] = left[b0] + t * (left[b1] - left[b0]);
  right[y] = right[b0] + t * (right[b1] - right[b0]);
}
// crown rows: the head-top ellipse alone (it meets the y .22 row edges; traced edges there are burst, not rim), so no step
const crownRow = Math.round(0.22 * h);
for (let y = 0; y < crownRow; y++) {
  const dy = (y / h - CROWN[1]) / CROWN[3];
  const half = Math.abs(dy) < 1 ? CROWN[2] * Math.sqrt(1 - dy * dy) * w : 0;
  left[y] = CROWN[0] * w - half;
  right[y] = CROWN[0] * w + half;
}
const l3 = await channel(srcImg().toColourspace("b-w").blur(3));
const figureSoft = await channel(gray(Float32Array.from({ length: n }, (_, i) => {
  const x = i % w, y = (i / w) | 0;
  return x >= left[y] && x <= (right[y] < 0 ? w : right[y]) ? 1 : 0;
})).blur(3));
// inside the spray ellipses only the bright particles leave the hold (the dark head between them stays held)
const sprayEll = (nx, ny) => Math.max(...SPRAYS.map(([cx, cy, rx, ry]) => 1 - smoothstep(0.8, 1.05, Math.hypot((nx - cx) / rx, (ny - cy) / ry))));
const sprayKey = await channel(gray(Float32Array.from(l3, (v, i) => sprayEll(nxOf(i), nyOf(i)) * smoothstep(0.3, 0.5, v))).blur(5));
const envHard = Float32Array.from(figureSoft, (v, i) => smoothstep(0.35, 0.65, v) * smoothstep(CROWN_CUT[0], CROWN_CUT[1], nyOf(i)) * (1 - sprayKey[i]));
const env = await channel(gray(envHard).blur(4));
await withAlpha(src, env, "figure-hold.png");

const lumaBlur = await channel(srcImg().toColourspace("b-w").blur(24));
await gray(equaliseOver(lumaBlur, env)).blur(4).png().toFile(path.join(DIR, "phase-figure.png"));

const [cx, cy] = [HERO[0] * w, HERO[1] * h];
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
const ramp = Float32Array.from({ length: n }, (_, i) => Math.hypot((i % w) - cx, ((i / w) | 0) - cy) / far);
await gray(equaliseOver(ramp, Float32Array.from(env, (v) => 1 - v))).png().toFile(path.join(DIR, "phase-beam.png"));
console.log("RAMP_K", (far / 1500).toFixed(3));
// phase-beam-luma: the prism's hue phase (phaseField2 is the primary phase at phaseMix 0). Mostly the cap-distance ramp, so
// hue bands travel out of the cap as wide rings; a quarter of the source's own shading (luma σ 8) bends their edges along
// the melting field bands. Equalised over the frame outside env (v1 used phase-mix-soft there: an oil-slick of blotches).
const outsideEnv = Float32Array.from(env, (v) => 1 - v);
const luma8 = await channel(srcImg().toColourspace("b-w").blur(8));
const beamLuma = equaliseOver(Float32Array.from(ramp, (v, i) => 0.75 * v + 0.25 * luma8[i]), outsideEnv);
await gray(beamLuma).blur(3).png().toFile(path.join(DIR, "phase-beam-luma.png"));

await writeFlow((i) => {
  const [rx, ry] = norm((i % w) - cx, ((i / w) | 0) - cy);
  const rise = smoothstep(0.22, 0.42, nyOf(i));
  return [...norm(rx * (1 - 0.7 * rise), ry * (1 - rise) - 0.9 * rise), 0.9];
}, "flow-beam.png");

const at = (f, nx, ny) => f[Math.round(ny * (h - 1)) * w + Math.round(nx * (w - 1))].toFixed(2);
console.log("hold", ["hero", at(env, ...HERO), "cap", at(env, 0.49, 0.23), "skull", at(env, 0.7, 0.5), "spine", at(env, 0.3, 0.7), "roots", at(env, 0.5, 0.85), "sprayL", at(env, 0.27, 0.367), "fieldL", at(env, 0.08, 0.6), "fieldR", at(env, 0.95, 0.75), "sky", at(env, 0.05, 0.3)].join(" "));

// ---- sketch set (CASE-2026-11-03-r409-sketch1, after the v3 + golden miss): one plate set per language tile.
// burstKey: the bright particles of the burst (above y .34) and of the side sprays — they stay on L0 (hero), never painted
const burstZone = (nx, ny) => Math.max(1 - smoothstep(0.3, 0.36, ny), sprayEll(nx, ny));
const burstKey = await channel(gray(Float32Array.from(l3, (v, i) => burstZone(nxOf(i), nyOf(i)) * smoothstep(0.28, 0.45, v))).blur(3));
// field-layer: the melting field alone (outside the silhouette, minus the particles), source colour — the palette layer's base
const fieldAlpha = Float32Array.from(outsideEnv, (v, i) => v * (1 - burstKey[i]));
await withAlpha(src, fieldAlpha, "field-layer.png");
// phase-field: 1 − (0.5 · cap distance + 0.5 · domain-warped fbm marble), equalised over the field (r405 night field)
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
const fieldPhase = await channel(gray(Float32Array.from(ramp, (v, i) => 1 - (0.5 * v + 0.5 * marble[i]))).blur(10));
await gray(equaliseOver(fieldPhase, fieldAlpha)).blur(6).png().toFile(path.join(DIR, "phase-field.png"));
// flow-beam-counter: the radial flow out of the cap flipped in alternating 110 px bands (r325 / r405 counterflow)
const BAND = 110;
await writeFlow((i) => {
  const dx = (i % w) - cx, dy = ((i / w) | 0) - cy, len = Math.hypot(dx, dy);
  const flip = Math.floor(len / BAND) % 2 === 0 ? 1 : -1;
  return [...norm(dx * flip, dy * flip), 0.96];
}, "flow-beam-counter.png");
// flow-beam-drip: the burst sprays out of the cap, the field below the crown melts downward with a slow lateral sway
await writeFlow((i) => {
  const [rx, ry] = norm((i % w) - cx, ((i / w) | 0) - cy);
  const drip = smoothstep(0.24, 0.4, nyOf(i));
  const sway = 0.35 * Math.sin(nxOf(i) * 18 + marble[i] * 6);
  return [...norm(rx * (1 - drip) + sway * drip, ry * (1 - drip) + drip), 0.9];
}, "flow-beam-drip.png");
console.log("sketch plates: field-layer / phase-field / flow-beam-counter / flow-beam-drip", "field", ["fieldL", at(fieldAlpha, 0.08, 0.6), "skull", at(fieldAlpha, 0.7, 0.5), "burst", at(fieldAlpha, 0.49, 0.1), "sky", at(fieldAlpha, 0.05, 0.3)].join(" "));

// ---- golden polish (CASE-2026-11-03-r409-p, Isaac "골든 좀 다듬어봐")
// mushroom-core: source × the mushroom (cap + gills + skirt + stem), its own in-place layer above the hold (r400 sclera class).
// Traced off the source, not keyed (Isaac p14/p15 "버섯 레이어 제대로 분리해 주변이랑 안섞이게" / "버섯 머리, 버섯 줄기. 레이어 분리
// 제대로 안됐잖아"): a lavender key (V > .5, B ≥ R, B − G > 30) missed the dark gills, the burst-tinted cap top, the grey skirt
// and the stem's shaded left half, and its σ 10 + 6 feather mixed the mushroom into the surround. Solid body, σ 1.5 edge.
// Cap + gills = each column from the dome outline down to the gills' lower edge (quadratic .25/.295 · .49/.327 · .70/.305)
const GILL_EDGE = [[0.25, 0.295], [0.49, 0.327], [0.7, 0.305]];
const gillEdge = (x) => GILL_EDGE.reduce((sum, [xi, yi], i) =>
  sum + yi * GILL_EDGE.reduce((p, [xj], j) => (j === i ? p : (p * (x - xj)) / (xi - xj)), 1), 0);
const DOME = [[0.28, 0.286], [0.297, 0.267], [0.343, 0.241], [0.379, 0.215], [0.422, 0.188], [0.477, 0.181], [0.539, 0.183],
  [0.575, 0.198], [0.612, 0.224], [0.649, 0.246], [0.686, 0.267], [0.701, 0.287]];
const domeTop = (x) => {
  for (let k = 1; k < DOME.length; k++) {
    const [x0, y0] = DOME[k - 1], [x1, y1] = DOME[k];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return DOME[DOME.length - 1][1];
};
const capSolid = new Uint8Array(n);
for (let x = 0; x < w; x++) {
  const nx = x / w;
  if (nx < DOME[0][0] || nx > DOME[DOME.length - 1][0]) continue;
  const bottom = Math.round(Math.max(gillEdge(nx), domeTop(nx) + 0.004) * h);
  for (let y = Math.round(domeTop(nx) * h); y <= bottom; y++) capSolid[y * w + x] = 1;
}
// p22 (Isaac "버섯 머리쪽 … 검은색 경계 영역이 넓게 보이고있어", frame-captured): the dome polygon sat 20–28 px outside the cap
// on the shoulders and up to ~40 px below the rim, so the mushroom layer carried a ribbon of the dark bokeh round the cap.
// The cap is in focus and the bokeh round it is not: its outline = where the source's fine detail stops. Wall = luma detail
// (6 |L − L σ 1.5|, σ 3) > 22/255 or the polygon eroded ~30 px; the outside floods in from ~25 px out of the polygon, then
// the σ 3 spill is pulled back (σ 4 > .78). Above y .205 the burst is as sharp as the cap: kept inside the polygon. Stem and
// skirt keep their polygons (the spine and the roots beside them are in focus too).
const lum = Float32Array.from({ length: n }, (_, i) => (0.299 * src[i * 3] + 0.587 * src[i * 3 + 1] + 0.114 * src[i * 3 + 2]) / 255);
const lumSoft = await channel(gray(lum).blur(1.5));
const detail = await channel(gray(Float32Array.from(lum, (v, i) => 6 * Math.abs(v - lumSoft[i]))).blur(3));
const capZone = await channel(gray(Float32Array.from(capSolid)).blur(12));
const capCore = await channel(gray(Float32Array.from(capSolid)).blur(14));
const capOutside = new Uint8Array(n);
const queue = new Int32Array(n);
let qHead = 0, qTail = 0;
for (let i = 0; i < n; i++) if (capZone[i] <= 8 / 255) { capOutside[i] = 1; queue[qTail++] = i; }
while (qHead < qTail) {
  const i = queue[qHead++], x = i % w;
  for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
    if (j < 0 || j >= n || capOutside[j] || detail[j] > 22 / 255 || capCore[j] > 250 / 255) continue;
    capOutside[j] = 1;
    queue[qTail++] = j;
  }
}
const capInside = await channel(gray(Float32Array.from(capOutside, (v) => 1 - v)).blur(4));
const capTraced = Uint8Array.from(capInside, (v, i) => {
  const nx = (i % w) / w, ny = Math.floor(i / w) / h;
  return v > 200 / 255 && (ny >= 0.205 || capSolid[i]) && ny <= gillEdge(nx) + 0.006 ? 1 : 0;
});
// the stem's ring (skirt) under the gills: wider than the stem, grey-white with dark folds
const SKIRT = [[0.476, 0.327], [0.532, 0.327], [0.548, 0.345], [0.557, 0.372], [0.567, 0.402], [0.556, 0.418], [0.52, 0.41],
  [0.49, 0.414], [0.455, 0.405], [0.444, 0.385], [0.455, 0.36], [0.468, 0.34]];
const inPoly = (poly, x, y) => {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a], [xb, yb] = poly[b];
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
  }
  return inside;
};
// the stem, traced off the source's luma edges row by row (left ≈ .474 → base flare .458; right .522 → .536), from the gills
// to where it sinks into the mycelium (y .77)
const STEM = [[0.477, 0.27], [0.522, 0.27], [0.524, 0.46], [0.53, 0.55], [0.534, 0.64], [0.536, 0.7], [0.534, 0.73], [0.531, 0.77],
  [0.458, 0.77], [0.465, 0.73], [0.469, 0.7], [0.474, 0.67], [0.474, 0.43]];
const mushSolid = Float32Array.from({ length: n }, (_, i) =>
  capTraced[i] || inPoly(STEM, nxOf(i), nyOf(i)) || inPoly(SKIRT, nxOf(i), nyOf(i)) ? 1 : 0);
const mushAlpha = Float32Array.from(await channel(gray(mushSolid).blur(1.5)), (v) => smoothstep(0.2, 0.8, v));
await withAlpha(src, mushAlpha, "mushroom-core.png");
// insideDist: exact Euclidean distance from each mushroom pixel to the nearest pixel outside it (alpha ≤ .5), /255
// (the cap's deepest point is ~200 px) — the depth plate and the rim fades below. (p23 drew palette contours on it: KILLED)
const insideDist = (() => {
  const BIG = 1e12;
  const f = Float64Array.from(mushAlpha, (a) => (a > 0.5 ? BIG : 0));
  const edt1 = (len, get, set) => {
    const v = new Int32Array(len), z = new Float64Array(len + 1), d = new Float64Array(len);
    let k = 0;
    z[0] = -BIG;
    z[1] = BIG;
    for (let q = 1; q < len; q++) {
      let s = ((get(q) + q * q) - (get(v[k]) + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = ((get(q) + q * q) - (get(v[k]) + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + get(v[k]);
    }
    for (let q = 0; q < len; q++) set(q, d[q]);
  };
  for (let x = 0; x < w; x++) edt1(h, (y) => f[y * w + x], (y, val) => { f[y * w + x] = val; });
  for (let y = 0; y < h; y++) {
    const row = f.slice(y * w, (y + 1) * w);
    edt1(w, (x) => row[x], (x, val) => { f[y * w + x] = val; });
  }
  return Float32Array.from(f, (v) => Math.sqrt(v) / 255);
})();
// (p34–p36 faded the mushroom in over 24 / 8 px onto the inpainted hold: a wide fade showed the inpaint as a teal halo —
// the final's edge is figure-hold-under-rim + mushroom-core-blend below)
// phase-mush-depth: rim 0 → core 1 (√ for a rounded profile, σ 6), the breath's phase, so it swells from the core outward
const depthMax = insideDist.reduce((m, v) => Math.max(m, v), 0);
await gray(Float32Array.from(insideDist, (v) => Math.sqrt(v / depthMax))).blur(6).png().toFile(path.join(DIR, "phase-mush-depth.png"));
// phase-mush-luma-s4 (p24, Isaac on p23 "버섯 텍스쳐 최악이야 내가 만족했던 텍스쳐들 써"): r383 v10d's texture plate, its
// recipe verbatim (scripts/locks/r383-build-luma-phase.mjs: greyscale, median 3, blur 4) — the mushroom's own gills and
// striations as the prism's phase (phaseMix 1). The repo's phase-luma-s4 here is the r407 equalised variant, not r383's
await srcImg().greyscale().median(3).blur(4).toColourspace("srgb").png().toFile(path.join(DIR, "phase-mush-luma-s4.png"));
// -eq (p25): p24's cap is smooth, so its σ 4 luma spans a few levels and the cap flipped as one block (cyan ↔ salmon).
// Equalised over the mushroom (r405 b8's L0 runs the equalised luma-s4 too): the cap's faint striations get the full range
await gray(equaliseOver(await channel(sharp(path.join(DIR, "phase-mush-luma-s4.png"))), mushAlpha)).png().toFile(path.join(DIR, "phase-mush-luma-s4-eq.png"));
// p15 (Isaac "버섯 머리, 버섯 줄기. 레이어 분리 제대로 안됐잖아"): the layers under the mushroom still carried it — L0 dragged the
// cap's pixels into the burst (advection 40 px out of the cap), and the hold's phase plates, built off the source's luma, drew
// the cap's outline again around it (a ghost cap). "-under" plates = the mushroom filled from its surround by a
// mask-weighted blur (σ 40, then σ 120 for what is left), so nothing under the mushroom layer knows the mushroom
// p21 (Isaac "버섯 머리쪽 … 검은색 경계 영역이 넓게 보이고있어"): the fill is the mushroom's own alpha, not a dilation of it. Dilated
// ~10–15 px (σ 6, p15–p20) the fill showed outside the mushroom layer's edge as a flat band the hold's glow pulsed dark as one
const mushUnderMask = mushAlpha;
const fillUnder = async (chans) => {
  const keep = Float32Array.from(mushUnderMask, (m) => 1 - m);
  const dens = await Promise.all([40, 120].map((sigma) => channel(gray(keep).blur(sigma))));
  const out = [];
  for (const c of chans) {
    const nums = await Promise.all([40, 120].map((sigma) => channel(gray(Float32Array.from(c, (v, i) => v * keep[i])).blur(sigma))));
    out.push(Float32Array.from(c, (v, i) => {
      const k = dens[0][i] > 0.02 ? 0 : 1;
      const filled = dens[k][i] > 1e-3 ? nums[k][i] / dens[k][i] : v;
      return v * keep[i] + filled * mushUnderMask[i];
    }));
  }
  return out;
};
const chansOf = async (file, k) => Promise.all([...Array(k).keys()].map((c) => channel(sharp(path.join(DIR, file)).removeAlpha().extractChannel(c))));
const interleave = (chans) => {
  const px = Buffer.alloc(n * chans.length);
  for (let i = 0; i < n; i++) for (let c = 0; c < chans.length; c++) px[i * chans.length + c] = Math.round(255 * clamp01(chans[c][i]));
  return px;
};
const srcUnder = await fillUnder(await chansOf("source.png", 3));
const srcUnderPx = interleave(srcUnder);
await sharp(srcUnderPx, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "source-under.png"));
await withAlpha(srcUnderPx, env, "figure-hold-under.png");
// p37 (Isaac "버섯 레이어의 경계들 좀 다듬어줘 지금 너무 경계들이 뚜렷해서 버섯만 이질적이야", on p36): a wide blend at the
// mushroom's edge needs the hold under it to carry the *real* rim, not the inpaint. figure-hold-under-rim = the true source
// over the mushroom's outer 48 px (eased into the inpaint by 72 px), so mushroom-core-blend (its colour faded in over the
// outer 40 px inside the silhouette) crosses from the hold's in-place colouring of the rim into the red body. The hold is
// in place (env ≈ 1 over the mushroom, no pixel displacement), so the real rim cannot ghost; source-under stays inpainted
const rimKeep = Float32Array.from(insideDist, (d) => 1 - smoothstep(48 / 255, 72 / 255, d));
const srcRaw = await chansOf("source.png", 3);
await withAlpha(interleave(srcUnder.map((c, k) => Float32Array.from(c, (v, i) => v + (srcRaw[k][i] - v) * rimKeep[i] * mushAlpha[i]))), env, "figure-hold-under-rim.png");
await withAlpha(src, Float32Array.from(mushAlpha, (a, i) => a * smoothstep(0, 40 / 255, insideDist[i]) ** 1.5), "mushroom-core-blend.png");
const [mixU] = await fillUnder(await chansOf("phase-mix.png", 1));
await gray(mixU).blur(8).png().toFile(path.join(DIR, "phase-mix-under-soft.png"));
const [hybU] = await fillUnder(await chansOf("phase-luma-hybrid.png", 1));
await gray(hybU).blur(8).png().toFile(path.join(DIR, "phase-luma-hybrid-under-soft.png"));
const [edgeU] = await fillUnder(await chansOf("phase-edge.png", 1));
await gray(edgeU).png().toFile(path.join(DIR, "phase-edge-under.png"));
const flowU = await fillUnder(await chansOf("flow-field.png", 3));
await sharp(interleave(flowU), { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(DIR, "flow-field-under.png"));
// phase-luma-hybrid-eq: the hold's soft phase equalised over the silhouette (p1 pumpShare .265: the blurred plate is mid-heavy)
const hybridEq = equaliseOver(await channel(sharp(path.join(DIR, "phase-luma-hybrid-soft.png"))), env);
// blurred σ 8 after the equalisation (p2 without it: flat areas stretched to full range and the hold boiled grey, sat .459 → .395)
await gray(hybridEq).blur(8).png().toFile(path.join(DIR, "phase-luma-hybrid-eq.png"));
console.log("mushroom", ["cap", at(mushAlpha, 0.49, 0.24), "gills", at(mushAlpha, 0.4, 0.29), "stem", at(mushAlpha, 0.49, 0.6), "spine", at(mushAlpha, 0.3, 0.7), "skull", at(mushAlpha, 0.7, 0.5), "brain", at(mushAlpha, 0.25, 0.25)].join(" "));
