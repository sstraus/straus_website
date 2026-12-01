/**
 * Double-slit physics with no three.js import, so node can test it.
 *
 * Positions on the detector are measured in fringe orders u = d·sinθ / λ:
 * a bright fringe sits on every integer u. In these units the Fraunhofer
 * pattern depends on one number only, the ratio d/a of slit separation to
 * slit width, so the scene can be scaled freely without changing the physics.
 */

const PLANCK = 6.62607015e-34; // J·s
const ELECTRON_MASS = 9.1093837015e-31; // kg
const ELEMENTARY_CHARGE = 1.602176634e-19; // C
const LIGHT_SPEED = 299792458; // m/s

/** Relativistic de Broglie wavelength (m) of an electron accelerated through `volts`. */
export function electronWavelength(volts) {
  const energy = ELEMENTARY_CHARGE * volts;
  const restEnergy = ELECTRON_MASS * LIGHT_SPEED ** 2;
  return PLANCK / Math.sqrt(2 * ELECTRON_MASS * energy * (1 + energy / (2 * restEnergy)));
}

/** Speed of an electron accelerated through `volts`, as a fraction of the speed of light. */
export function electronSpeedFraction(volts) {
  const gamma = 1 + (ELEMENTARY_CHARGE * volts) / (ELECTRON_MASS * LIGHT_SPEED ** 2);
  return Math.sqrt(1 - 1 / gamma ** 2);
}

/**
 * The apparatus the numbers refer to (Jönsson 1961): 50 kV electrons,
 * slits 0.5 µm wide and 2 µm apart, detector 0.35 m behind them.
 */
export const APPARATUS = {
  volts: 50e3,
  slitWidth: 0.5e-6,
  slitSeparation: 2e-6,
  distance: 0.35,
};

/** Fringe spacing (m) on the detector for small angles: λL/d. */
export function fringeSpacing({ volts, slitSeparation, distance }) {
  return (electronWavelength(volts) * distance) / slitSeparation;
}

function sinc(x) {
  return Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x;
}

/**
 * Intensity at fringe order u.
 * `open` = [a1, a2]: amplitude through each slit (1 open, 0 closed).
 * `coherence` in [0, 1]: 1 when nothing records the path, 0 with a which-way detector.
 * `offset`: where each slit's own pattern is centred, ±offset fringe orders (slit 1 at +offset).
 * Each slit gives the single-slit amplitude A_k = sinc(π (u ∓ offset) a/d), and
 * I(u) = a1² A1² + a2² A2² + 2 c a1 a2 A1 A2 cos 2πu.
 * With offset 0 this is the far-field formula sinc²(π u a/d) · (a1² + a2² + 2 c a1 a2 cos 2πu).
 */
export function intensity(u, { ratio, open, coherence, offset = 0 }) {
  const [a1, a2] = open;
  const s1 = a1 * sinc((Math.PI * (u - offset)) / ratio);
  const s2 = a2 * sinc((Math.PI * (u + offset)) / ratio);
  return s1 * s1 + s2 * s2 + 2 * coherence * s1 * s2 * Math.cos(2 * Math.PI * u);
}

/**
 * The page's staging. In a real far-field experiment the two single-slit
 * patterns lie on top of each other (offset ≪ d/a): the lamp then turns the
 * stripes into one broad hump. Here the screen is close enough to the slits
 * that each slit's pattern sits behind its own slit, 2 fringes from the middle,
 * so the lamp turns the stripes into two bands, as with the marbles. Each slit
 * alone is still in its far field (Fresnel number a²/λL = 2·offset/(ratio²·M) < 1
 * for the magnification M ≈ 1.2 of the scene), so the sinc shape stays valid.
 */
export const STAGING = { ratio: 3, offset: 2 };

/**
 * Where marbles land: 1 inside the straight-line shadow of either slit, else 0.
 * Each slit's shadow is centred behind it at ±offset and is as wide as the slit,
 * that is the separation (2·offset orders) divided by d/a.
 */
export function marbleShadow(u, { ratio, offset }) {
  return Math.abs(Math.abs(u) - offset) <= offset / ratio ? 1 : 0;
}

/**
 * Quantile table of `pdf` on [-uMax, uMax]: entry i is the position below which
 * a fraction i/(size-1) of the probability lies. A uniform random number r maps
 * to a sample with linear interpolation between entries (inverse-CDF sampling).
 */
export function quantileTable(pdf, uMax, size = 8192, grid = 65536) {
  const du = (2 * uMax) / grid;
  const cdf = new Float64Array(grid + 1);
  let previous = pdf(-uMax);
  for (let i = 1; i <= grid; i++) {
    const value = pdf(-uMax + i * du);
    cdf[i] = cdf[i - 1] + 0.5 * (previous + value) * du;
    previous = value;
  }
  const total = cdf[grid];
  const table = new Float32Array(size);
  let j = 0;
  for (let i = 0; i < size; i++) {
    const target = (i / (size - 1)) * total;
    while (j < grid - 1 && cdf[j + 1] < target) j++;
    const span = cdf[j + 1] - cdf[j];
    const t = span > 0 ? (target - cdf[j]) / span : 0;
    table[i] = -uMax + (j + Math.min(Math.max(t, 0), 1)) * du;
  }
  return table;
}

/** Inverse-CDF sample for r in [0, 1). The GPU sampler in detector.js does the same lookup. */
export function sampleTable(table, r) {
  const x = r * (table.length - 1);
  const i = Math.min(Math.floor(x), table.length - 2);
  const t = x - i;
  return table[i] * (1 - t) + table[i + 1] * t;
}

/**
 * Fringe visibility V, measured from a histogram of hit positions (bins of equal width on [-uMax, uMax]).
 * With both slits open the model is a·(s1² + s2²) + b·2·s1·s2·cos 2πu, where s1 and s2 are the
 * single-slit amplitudes behind each slit. A least-squares fit over every bin gives a and b, and V = b/a.
 * A fit, not a bright/dark window ratio: with an offset the two envelopes differ at the dark fringes,
 * so a window ratio reads a perfect pattern as about 0.6.
 * Returns null while there are too few counts for the number to mean anything.
 */
export function measureVisibility(counts, uMax, ratio, offset = 0) {
  const bins = counts.length;
  const width = (2 * uMax) / bins;
  let total = 0;
  let aa = 0;
  let ab = 0;
  let bb = 0;
  let ay = 0;
  let by = 0;
  for (let i = 0; i < bins; i++) {
    const u = -uMax + (i + 0.5) * width;
    const s1 = sinc((Math.PI * (u - offset)) / ratio);
    const s2 = sinc((Math.PI * (u + offset)) / ratio);
    const a = s1 * s1 + s2 * s2;
    const b = 2 * s1 * s2 * Math.cos(2 * Math.PI * u);
    const y = counts[i];
    total += y;
    aa += a * a;
    ab += a * b;
    bb += b * b;
    ay += a * y;
    by += b * y;
  }
  if (total < 200) return null;
  const det = aa * bb - ab * ab;
  const scale = (ay * bb - by * ab) / det;
  if (scale <= 0) return null;
  const contrast = (by * aa - ay * ab) / det / scale;
  return Math.min(Math.max(contrast, 0), 1);
}
