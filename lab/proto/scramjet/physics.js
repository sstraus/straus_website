/** Dry-air educational model. SI units throughout. */
export const GAMMA = 1.4;
const R = 287.05287;
const G = 9.80665;
const LAYERS = [
  [0, 288.15, 101325, -0.0065],
  [11000, 216.65, 22632.06, 0],
  [20000, 216.65, 5474.89, 0.001],
  [32000, 228.65, 868.02, 0.0028],
  [47000, 270.65, 110.91, 0],
  [51000, 270.65, 66.94, -0.0028],
  [71000, 214.65, 3.956, -0.002],
];
export function atmosphere(altitude) {
  const h = Math.max(0, Math.min(altitude, 80000));
  const layer = [...LAYERS].reverse().find(([base]) => h >= base);
  const [base, tBase, pBase, lapse] = layer;
  const temperature = tBase + lapse * (h - base);
  const pressure = lapse === 0 ? pBase * Math.exp(-G * (h - base) / (R * tBase))
    : pBase * (temperature / tBase) ** (-G / (R * lapse));
  return { temperature, pressure, density: pressure / (R * temperature) };
}
export const speedOfSound = (temperature) => Math.sqrt(GAMMA * R * temperature);
export const stagnationTemperature = (temperature, mach) => temperature * (1 + (GAMMA - 1) * mach * mach / 2);
export function normalShock(mach, gamma = GAMMA) {
  if (mach <= 1) return null;
  const m2 = mach * mach;
  const pressureRatio = 1 + 2 * gamma / (gamma + 1) * (m2 - 1);
  const densityRatio = (gamma + 1) * m2 / ((gamma - 1) * m2 + 2);
  return {
    downstreamMach: Math.sqrt((1 + (gamma - 1) * m2 / 2) / (gamma * m2 - (gamma - 1) / 2)),
    pressureRatio, densityRatio, temperatureRatio: pressureRatio / densityRatio,
  };
}
function deflection(mach, beta, gamma) {
  const s = Math.sin(beta);
  const numerator = 2 * (mach * mach * s * s - 1);
  const denominator = Math.tan(beta) * (mach * mach * (gamma + Math.cos(2 * beta)) + 2);
  return Math.atan(numerator / denominator);
}
/** Weak attached-shock solution, radians; null means detached or subsonic. */
export function shockAngle(mach, theta, gamma = GAMMA) {
  if (mach <= 1 || theta < 0) return null;
  const min = Math.asin(1 / mach);
  if (theta === 0) return min;
  let peak = min, maxTheta = 0;
  for (let i = 1; i <= 500; i++) {
    const beta = min + (Math.PI / 2 - min) * i / 500;
    const turn = deflection(mach, beta, gamma);
    if (turn > maxTheta) { maxTheta = turn; peak = beta; }
  }
  if (theta > maxTheta) return null;
  let lo = min, hi = peak;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (deflection(mach, mid, gamma) < theta) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export function engineState(mach, altitude) {
  const air = atmosphere(altitude);
  const ramp = 10 * Math.PI / 180;
  const beta = shockAngle(mach, ramp);
  const shock = beta === null ? null : normalShock(mach * Math.sin(beta));
  const inletTemperature = shock ? air.temperature * shock.temperatureRatio : air.temperature;
  // This is an illustrative combustor temperature, not a cycle-accurate design.
  const lit = mach >= 4.5 && beta !== null && altitude < 60000;
  const combustorTemperature = lit ? Math.min(2400, inletTemperature + 780) : inletTemperature;
  const scramIsp = lit ? Math.max(1000, Math.min(3000, 2600 - 130 * Math.abs(mach - 6))) : 0;
  return {
    air, speed: mach * speedOfSound(air.temperature),
    stagnationTemperature: stagnationTemperature(air.temperature, mach),
    rocket: { isp: 300, lit: true },
    scramjet: { lit, isp: scramIsp, shockAngle: beta, inletTemperature,
      combustorTemperature, pressureRatio: shock?.pressureRatio ?? 1 },
  };
}
