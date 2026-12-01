// Two absolute horizontal coordinates: first-mode roof and absorber mass.
// SI units, with the building modal mass normalised to one.
export const NATURAL_FREQUENCY = 0.24; // Hz, illustrative rather than a Taipei 101 measurement
export const MASS_RATIO = 0.02;
export const VISUAL_SCALE = 22;

export function tuning(mu = MASS_RATIO) {
  return {
    frequencyRatio: 1 / (1 + mu),
    dampingRatio: Math.sqrt(3 * mu / (8 * (1 + mu) ** 3)),
  };
}

function parameters({ damper = true, structuralDamping = 0.015, damperDamping } = {}) {
  const omega = 2 * Math.PI * NATURAL_FREQUENCY;
  const optimal = tuning();
  const absorberOmega = omega * optimal.frequencyRatio;
  return {
    m: 1, md: damper ? MASS_RATIO : 0,
    k: omega ** 2,
    c: 2 * structuralDamping * omega,
    kd: damper ? MASS_RATIO * absorberOmega ** 2 : 0,
    cd: damper ? 2 * (damperDamping ?? optimal.dampingRatio) * MASS_RATIO * absorberOmega : 0,
  };
}

function multiply(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
function subtract(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function divide(a, b) {
  const d = b[0] ** 2 + b[1] ** 2;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
}
function magnitude(a) { return Math.hypot(...a); }

// Harmonic response to acceleration-equivalent wind or horizontal ground motion.
export function response(frequency, { damper = true, forcing = 'wind', acceleration = 0.003 } = {}) {
  const p = parameters({ damper });
  const w = 2 * Math.PI * frequency;
  const force = forcing === 'earthquake' ? -(p.m * acceleration) : p.m * acceleration;
  const a = [p.k + p.kd - p.m * w ** 2, (p.c + p.cd) * w];
  if (!damper) return { roof: magnitude(divide([force, 0], a)), stroke: 0 };
  const coupling = [-p.kd, -p.cd * w];
  const d = [p.kd - p.md * w ** 2, p.cd * w];
  const damperForce = forcing === 'earthquake' ? -p.md * acceleration : 0;
  const determinant = subtract(multiply(a, d), multiply(coupling, coupling));
  const roof = divide(subtract(multiply([force, 0], d), multiply(coupling, [damperForce, 0])), determinant);
  const mass = divide(subtract(multiply(a, [damperForce, 0]), multiply(coupling, [force, 0])), determinant);
  return { roof: magnitude(roof), stroke: magnitude(subtract(mass, roof)) };
}

export function energy([x, vx, y, vy], p) {
  return 0.5 * (p.m * vx ** 2 + p.k * x ** 2 + p.md * vy ** 2 + p.kd * (x - y) ** 2);
}

export function createMotion(options = {}) {
  const p = parameters(options);
  const motion = {
    parameters: p,
    state: [0, 0, 0, 0],
    step(dt, wind = 0, groundAcceleration = 0) {
      const derivative = ([x, vx, y, vy]) => {
        const spring = p.kd * (x - y) + p.cd * (vx - vy);
        return [vx, (wind - p.k * x - p.c * vx - spring) / p.m - groundAcceleration,
          vy, p.md ? spring / p.md - groundAcceleration : 0];
      };
      const add = (s, k, factor) => s.map((v, i) => v + k[i] * factor);
      const k1 = derivative(this.state);
      const k2 = derivative(add(this.state, k1, dt / 2));
      const k3 = derivative(add(this.state, k2, dt / 2));
      const k4 = derivative(add(this.state, k3, dt));
      this.state = this.state.map((v, i) => v + dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6);
      return this.state;
    },
  };
  return motion;
}
