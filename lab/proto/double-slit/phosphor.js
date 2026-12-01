/**
 * How the phosphor shows the hits, free of three.js so node can test it.
 *
 * Every hit leaves a dot in a density map that covers the screen: one soft
 * disc of peak 1. The phosphor shows the density through a saturating tone
 * curve, glow = 1 − exp(−k·density): a single dot is bright at its core, and
 * dots that pile up never add past full brightness. So the stripes read as
 * more or fewer dots, as on Tonomura's film, and the dark fringes keep the
 * contrast of |ψ|² after 70,000 hits instead of washing into a green field.
 * Dots are big while they are few and small once they are dense.
 *
 * The flash of a fresh hit is a separate sprite. It shrinks as the rate
 * climbs, so thousands of live flashes never carpet the screen.
 * detector.js does the same on the GPU with these profiles and sizes.
 */

/** Texels across the density map; its height follows the screen's aspect. */
export const MAP_WIDTH = 768;

/** Brightness of the phosphor for a density (dots per texel, peak units): 0 to 1. */
export const TONE_K = 3;
export const glow = (density) => 1 - Math.exp(-TONE_K * density);

/** Dot profile at distance r from its centre, in dot radii: 1 at the centre, 0 at the rim. */
export function dotProfile(r) {
  if (r >= 1) return 0;
  const s = 1 - r * r * (3 - 2 * r); // smoothstep(1, 0, r)
  return s * s;
}

/** Dot diameter in scene units once `hits` dots are on the screen. */
export function dotSize(hits) {
  return Math.min(0.03, Math.max(0.011, 0.03 * Math.sqrt(40 / Math.max(hits, 1))));
}

/** Decay rate of a flash, per second: it fades as exp(−FLASH_DECAY·age). */
export const FLASH_DECAY = 10;

/** Flash diameter in scene units: wide for the first hits, then barely wider than a dot. */
export function flashSize(hits) {
  return Math.min(0.05, Math.max(1.5 * dotSize(hits), 0.05 * Math.sqrt(300 / Math.max(hits, 1))));
}
