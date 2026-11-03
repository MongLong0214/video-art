/**
 * r406 open-skull third eye: Isaac asked for a third eye inside the opened head ("원본에는 없어").
 * The eye is painted into the still source once, before the pipeline, so the renderer stays in-place (R-038):
 * after this step the eye is ordinary source pixels.
 * Built from the source's own material:
 * - iris = the blue cheek nebula remapped to polar coordinates (mirrored, so no seam), with radial fibres;
 * - pupil = a window onto the source starfield;
 * - lid lines = the globe's cyan wireframe colour, doubled like its latitudes;
 * - sclera = the warm light that the rays already pour out of the skull.
 * Usage: node scripts/locks/r406-build-third-eye-source.mjs <raw.png> <out.png>
 */
import sharp from 'sharp';

const [, , RAW, OUT] = process.argv;
if (!RAW || !OUT) throw new Error('usage: r406-build-third-eye-source.mjs <raw.png> <out.png>');

const CX = 820;
const CY = 1100;
const HALF_W = 270;
const LID_UP = 116;
const LID_LO = 98;
const IRIS_R = 104;
const PUPIL_R = 36;
const GALAXY = { x: 990, y: 1880, w: 140, h: 220 };
const STARS = { x: 60, y: 60 };
const CYAN_CORE = [215, 255, 252];
const CYAN_GLOW = [40, 238, 236];
const SCLERA_HOT = [255, 238, 196];
const SCLERA_RIM = [255, 128, 40];

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise1 = (x) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return mix(hash(i), hash(i + 1), u);
};
const fibre = (theta) => {
  const x = (theta / (2 * Math.PI)) * 160;
  return 0.55 * noise1(x) + 0.3 * noise1(x * 2.3 + 17) + 0.15 * noise1(x * 5.1 + 41);
};

const lidHalf = (dx, lid) => {
  const t = 1 - (dx / HALF_W) ** 2;
  return t <= 0 ? 0 : lid * t ** 0.92;
};
const lidSlope = (dx, lid) => {
  const t = 1 - (dx / HALF_W) ** 2;
  if (t <= 0) return 0;
  return lid * 0.92 * t ** -0.08 * ((-2 * dx) / HALF_W ** 2);
};
/** Signed distance to the almond outline: > 0 inside, < 0 outside (approximate, good near the lids). */
const lidDistance = (dx, dy) => {
  if (Math.abs(dx) >= HALF_W) {
    const ex = Math.abs(dx) - HALF_W;
    return -Math.hypot(ex, dy);
  }
  const lid = dy < 0 ? LID_UP : LID_LO;
  const h = lidHalf(dx, lid);
  const s = lidSlope(dx, lid);
  return (h - Math.abs(dy)) / Math.sqrt(1 + s * s);
};

const { data, info } = await sharp(RAW).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const px = (x, y) => {
  const i = (Math.round(y) * W + Math.round(x)) * 3;
  return [data[i], data[i + 1], data[i + 2]];
};
const out = Buffer.from(data);

const R = HALF_W + 170;
for (let y = CY - R; y <= CY + R; y += 1) {
  for (let x = CX - R; x <= CX + R; x += 1) {
    const dx = x - CX;
    const dy = y - CY;
    const src = px(x, y);
    const d = lidDistance(dx, dy);
    const rho = Math.hypot(dx, dy);
    let col = src.slice();

    // Warm aura poured out of the skull: additive, so the cyan grid still shows through.
    const aura = Math.exp(-((Math.max(0, -d) / 95) ** 2)) * (d < 0 ? 1 : 0);
    col = col.map((c, k) => c + aura * 0.55 * [255, 150, 60][k]);

    if (d > -2) {
      const inside = smooth(-1.5, 1.5, d);
      // Sclera: hot near the iris, falling to the ray orange at the corners.
      const sR = smooth(IRIS_R, HALF_W * 0.95, Math.hypot(dx, dy * 1.6));
      let sc = SCLERA_HOT.map((h, k) => mix(h, SCLERA_RIM[k], sR));
      sc = sc.map((c, k) => mix(c, src[k], 0.14));
      // Upper-lid shadow gives the ball depth.
      const lidShade = dy < 0 ? mix(0.72, 1, smooth(0, 22, d)) : mix(0.85, 1, smooth(0, 14, d));
      sc = sc.map((c) => c * lidShade);

      let eye = sc;
      if (rho < IRIS_R + 2) {
        const theta = Math.atan2(dy, dx) + Math.PI;
        let ir;
        if (rho < PUPIL_R) {
          // Pupil: a window onto the starfield, slightly magnified.
          const st = px(STARS.x + (dx + PUPIL_R) * 1.4, STARS.y + (dy + PUPIL_R) * 1.4);
          ir = st.map((c) => c * 1.1);
        } else {
          const t = (rho - PUPIL_R) / (IRIS_R - PUPIL_R);
          const u = Math.abs(theta / Math.PI - 1);
          const g = px(GALAXY.x + u * GALAXY.w, GALAXY.y + t * GALAXY.h);
          const f = 0.7 + 0.6 * fibre(theta);
          ir = g.map((c) => c * f * 1.4);
          // Collarette: a thin cyan-gold ring around the pupil, like the globe's equator.
          const collar = Math.exp(-(((rho - PUPIL_R * 1.55) / 4.5) ** 2));
          ir = ir.map((c, k) => mix(c, [120, 250, 240][k], collar * 0.75));
          // Limbal ring darkens the iris edge.
          ir = ir.map((c) => c * mix(1, 0.32, smooth(0.78, 1, t)));
          // Pupil rim.
          ir = ir.map((c) => c * mix(0.25, 1, smooth(PUPIL_R, PUPIL_R + 5, rho)));
        }
        ir = ir.map((c) => c * lidShade);
        const irisEdge = smooth(IRIS_R + 1.5, IRIS_R - 1.5, rho);
        eye = sc.map((c, k) => mix(c, ir[k], irisEdge));
      }
      // Catchlight.
      const cl = Math.exp(-((Math.hypot(dx + 34, dy + 36) / 10) ** 2));
      eye = eye.map((c) => mix(c, 255, cl * 0.9));
      col = col.map((c, k) => mix(c, eye[k], inside));
    }

    // Lid outline doubled like the globe's latitudes: a bright core line and a thinner outer line.
    const core = Math.exp(-((d / 3.2) ** 2));
    const outer = Math.exp(-(((d + 16) / 1.8) ** 2)) * 0.8;
    const glow = Math.exp(-((Math.max(0, -d) / 22) ** 2)) * (d < 0 ? 0.6 : 0.25);
    col = col.map((c, k) => c + glow * CYAN_GLOW[k] * 0.8);
    col = col.map((c, k) => mix(c, CYAN_CORE[k], Math.min(1, core + outer)));

    const i = (y * W + x) * 3;
    for (let k = 0; k < 3; k += 1) out[i + k] = Math.max(0, Math.min(255, Math.round(col[k])));
  }
}

await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(OUT);
console.log('wrote', OUT);
