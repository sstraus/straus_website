/**
 * Shared palette. A physical quantity keeps the same colour in every experiment,
 * so a visitor who learned "white arrow = angular momentum" once can reuse it.
 */
export const palette = {
  background: 0x0d1117,
  backdrop: 0x010409,
  grid: 0x21262d,
  gridMinor: 0x161b22,
  text: '#c9d1d9',
  textDim: '#8b949e',
  unstable: '#f85149',

  angularMomentum: '#f0f6fc',
  angularVelocity: '#79c0ff',
  // Principal body axes x, y, z. Keep in sync with --axis-* in lab.css.
  bodyAxes: ['#ffa657', '#3fb950', '#d2a8ff'],
};
