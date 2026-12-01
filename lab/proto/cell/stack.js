/**
 * The exploded view as a pure layout: no three.js, so node can test it.
 *
 * The cell comes apart in layers on one vertical axis, like a product exploded view: the membrane on
 * top, then the skeleton, the ER and Golgi, the mitochondria, and the nucleus at the bottom. In the
 * closed cell all five overlap. Taken apart, each layer lifts straight up until its bottom floats one
 * equal gap above the top of the layer under it, so the stack has a clean vertical rhythm whatever
 * the heights of the layers. The bottom layer stays on the stand.
 *
 * `spans` are the heights of the layers in the closed cell, top to bottom: [{ bottom, top }].
 */

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** The lift of each layer when the cell is fully taken apart. */
export function stackLifts(spans, gap) {
  const lifts = new Array(spans.length).fill(0);
  let top = spans[spans.length - 1].top; // the top of the layer below, where it ends up
  for (let i = spans.length - 2; i >= 0; i--) {
    lifts[i] = top + gap - spans[i].bottom;
    top = spans[i].top + lifts[i];
  }
  return lifts;
}

/** The lifts at a slider position 0 (closed) .. 1 (taken apart). The slider is the stack: no easing. */
export function liftAt(lifts, amount) {
  const a = clamp01(amount);
  return lifts.map((lift) => lift * a);
}

/** The lowest and highest point of the whole stack at a slider position. */
export function stackSpan(spans, lifts, amount) {
  const now = liftAt(lifts, amount);
  let bottom = Infinity;
  let top = -Infinity;
  spans.forEach((span, i) => {
    bottom = Math.min(bottom, span.bottom + now[i]);
    top = Math.max(top, span.top + now[i]);
  });
  return { bottom, top };
}
