/**
 * r404 ganesha om cosmos: a pink Ganesha seated before a rainbow mosaic OM, a star burst above the OM's crescent, a dark
 * starfield with red speckle. Route = r403 p4 (r325 sibling): rings travel out from the star through the OM (halo hero
 * override), the deity is held.
 * prepare's halo hold is an ellipse under the hero (the OM's crescent here), so (r403 precedent):
 * - deity-hold: source pixels × a traced envelope (crown spire, ears, four arms, crossed legs), feathered 4 px.
 *   The hero (the star) lies outside it: never held.
 * - phase-deity: the deity's own shading, luma blurred σ 24, equalised over the envelope.
 * - phase-mix-soft: prepare's phase-mix blurred σ 8 (r400 polish: fine phase plates × prism read 자글자글).
 * - star-core: source pixels × a radial feather around the star (r386 neck-glow). The core is lavender (217,208,254),
 *   not white: L0's chroma ×1.48 + rotation + glow clipped it into a flat flashing disk. The layer clones L0 and adds a
 *   colorMotionMask, so the core keeps its own colour while the rays keep moving; L0 elsewhere is untouched.
 * - eq-phase-halo: prepare's phase-halo reaches 1 at 1500 px and holds it, so 47% of the frame (everything under the
 *   deity's chest) shared one phase and pumped as a block (pumpShare > .2). Same radial ramp, unclamped to the far
 *   corner; the scene multiplies fieldCycles / phaseScale by RAMP_K to keep the ring spacing.
 *   node scripts/locks/r404-build-plates.mjs [work-dir]
 */
import path from "node:path";
import sharp from "sharp";

const [, , wdArg] = process.argv;
const DIR = path.join(path.resolve(wdArg ?? "out/manual-runs/r404-ganesha-om-cosmos"), "layers");
const HERO = [0.516, 0.091];
// clockwise from the crown spire: crown right, right ear, right raised arm, right lower hand, right knee, lap, left knee,
// left lower arm, left ear, crown left
const ENVELOPE = [
  [0.515, 0.337], [0.532, 0.361], [0.554, 0.398], [0.603, 0.429], [0.627, 0.474], [0.656, 0.498], [0.723, 0.503],
  [0.729, 0.522], [0.705, 0.546], [0.674, 0.584], [0.717, 0.622], [0.784, 0.635], [0.858, 0.642], [0.904, 0.663],
  [0.913, 0.694], [0.885, 0.731], [0.846, 0.749], [0.803, 0.776], [0.846, 0.804], [0.87, 0.838], [0.858, 0.879],
  [0.79, 0.903], [0.686, 0.912], [0.6, 0.931], [0.515, 0.941], [0.417, 0.931], [0.306, 0.91], [0.196, 0.896],
  [0.145, 0.869], [0.153, 0.831], [0.206, 0.807], [0.184, 0.783], [0.145, 0.742], [0.137, 0.704], [0.159, 0.68],
  [0.214, 0.67], [0.276, 0.654], [0.306, 0.632], [0.331, 0.584], [0.321, 0.529], [0.328, 0.503], [0.368, 0.498],
  [0.402, 0.475], [0.423, 0.431], [0.473, 0.397], [0.496, 0.361],
];

const src = await sharp(path.join(DIR, "source.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = src.info;
const n = w * h;
const pts = ENVELOPE.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="black"/><polygon points="${pts}" fill="white"/></svg>`;
const env = await sharp(Buffer.from(svg)).blur(4).extractChannel(0).raw().toBuffer();

const px = Buffer.alloc(n * 4);
for (let i = 0; i < n; i++) {
  px.set(src.data.subarray(i * 3, i * 3 + 3), i * 4);
  px[i * 4 + 3] = env[i];
}
await sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, "deity-hold.png"));
const luma = await sharp(path.join(DIR, "source.png")).removeAlpha().toColourspace("b-w").blur(24).extractChannel(0).raw().toBuffer();
const hist = new Float64Array(256);
for (let i = 0; i < n; i++) hist[luma[i]] += env[i] / 255;
const cdf = new Float64Array(256);
let acc = 0;
for (let v = 0; v < 256; v++) cdf[v] = acc += hist[v];
const phase = Buffer.alloc(n * 3);
for (let i = 0; i < n; i++) phase.fill(Math.round((255 * cdf[luma[i]]) / acc), i * 3, i * 3 + 3);
await sharp(phase, { raw: { width: w, height: h, channels: 3 } }).blur(4).png().toFile(path.join(DIR, "phase-deity.png"));
await sharp(path.join(DIR, "phase-mix.png")).blur(8).png().toFile(path.join(DIR, "phase-mix-soft.png"));
const [starIn, starOut] = [0.045 * w, 0.11 * w];
const star = Buffer.alloc(n * 4);
for (let i = 0; i < n; i++) {
  const t = Math.min(1, Math.max(0, (Math.hypot((i % w) - HERO[0] * w, Math.floor(i / w) - HERO[1] * h) - starIn) / (starOut - starIn)));
  star.set(src.data.subarray(i * 3, i * 3 + 3), i * 4);
  star[i * 4 + 3] = Math.round(255 * (1 - t * t * (3 - 2 * t)));
}
await sharp(star, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(DIR, "star-core.png"));
const far = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - HERO[0] * w, y - HERO[1] * h)));
const ramp = Buffer.alloc(n);
for (let i = 0; i < n; i++) ramp[i] = Math.round((255 * Math.hypot((i % w) - HERO[0] * w, Math.floor(i / w) - HERO[1] * h)) / far);
await sharp(ramp, { raw: { width: w, height: h, channels: 1 } }).png().toFile(path.join(DIR, "eq-phase-halo.png"));
console.log("RAMP_K", (far / 1500).toFixed(3));
const at = (nx, ny) => (env[Math.round(ny * (h - 1)) * w + Math.round(nx * (w - 1))] / 255).toFixed(2);
console.log("hold", ["hero", at(...HERO), "face", at(0.52, 0.53), "trunk", at(0.55, 0.65), "lap", at(0.4, 0.86), "palm", at(0.29, 0.71), "om", at(0.15, 0.4), "field", at(0.05, 0.75)].join(" "));
