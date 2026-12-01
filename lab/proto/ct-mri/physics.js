/** Small, dimensionless teaching model. No rendering dependencies. */
export const attenuate = (incident, mu, thickness) => incident * Math.exp(-mu * thickness);
export const larmorMHz = (tesla) => 42.58 * tesla;
export function relaxation(time, t1, t2) {
  return { longitudinal: 1 - Math.exp(-time / t1), transverse: Math.exp(-time / t2) };
}

/** Attenuation coefficients for a stylised axial head: air, brain, CSF, skull. */
export function makePhantom(n = 48) {
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = (x + 0.5 - n / 2) * 2 / n, Y = (y + 0.5 - n / 2) * 2 / n;
    const r = Math.hypot(X / 0.8, Y / 0.91);
    let v = r < 0.77 ? 0.47 : r < 0.89 ? 1 : 0;
    // Paired ventricles and subtle hemispheric texture make the scan legible.
    const ventricle = (((X - 0.11) / 0.095) ** 2 + ((Y + 0.08) / 0.18) ** 2 < 1)
      || (((X + 0.11) / 0.095) ** 2 + ((Y + 0.08) / 0.18) ** 2 < 1);
    if (ventricle) v = 0.17;
    if (r < 0.77 && !ventricle) v += 0.055 * Math.sin(X * 13) * Math.cos(Y * 9);
    out[y * n + x] = v;
  }
  return out;
}

function sample(image, n, x, y) {
  const u = (x + 1) * n / 2 - 0.5, v = (y + 1) * n / 2 - 0.5;
  const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
  let result = 0;
  for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
    const px = ix + dx, py = iy + dy;
    if (px >= 0 && px < n && py >= 0 && py < n)
      result += image[py * n + px] * (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
  }
  return result;
}

export function radon(image, n, angles, detectors = Math.ceil(n * 1.5)) {
  const projections = [];
  const step = 2 / n;
  for (const angle of angles) {
    const row = new Float32Array(detectors), c = Math.cos(angle), s = Math.sin(angle);
    for (let d = 0; d < detectors; d++) {
      const offset = (d + 0.5 - detectors / 2) * 2.8 / detectors;
      for (let t = -1.4; t <= 1.4; t += step)
        row[d] += sample(image, n, offset * c - t * s, offset * s + t * c) * step;
    }
    projections.push(row);
  }
  return projections;
}

export function reconstruct(projections, angles, n) {
  const image = new Float32Array(n * n);
  if (!projections.length) return image;
  const detectors = projections[0].length, delta = 2.8 / detectors;
  const filtered = projections.map((row) => {
    const out = new Float32Array(detectors);
    for (let i = 0; i < detectors; i++) for (let j = 0; j < detectors; j++) {
      const k = i - j;
      const h = k === 0 ? 0.25 : k % 2 ? -1 / (Math.PI * Math.PI * k * k) : 0;
      out[i] += row[j] * h / delta;
    }
    return out;
  });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = (x + 0.5 - n / 2) * 2 / n, Y = (y + 0.5 - n / 2) * 2 / n;
    let sum = 0;
    for (let a = 0; a < angles.length; a++) {
      const u = (X * Math.cos(angles[a]) + Y * Math.sin(angles[a])) / delta + detectors / 2 - 0.5;
      const i = Math.floor(u), f = u - i;
      if (i >= 0 && i + 1 < detectors) sum += filtered[a][i] * (1 - f) + filtered[a][i + 1] * f;
    }
    image[y * n + x] = sum * Math.PI / angles.length;
  }
  return image;
}

export function normalizedError(actual, expected) {
  let error = 0, weight = 0;
  for (let i = 0; i < actual.length; i++) {
    error += (actual[i] - expected[i]) ** 2;
    weight += expected[i] ** 2;
  }
  return Math.sqrt(error / weight);
}

/** Cartesian frequency encoding for a small MRI teaching image. */
export function encodeKSpace(image, n) {
  const real = new Float32Array(n * n), imag = new Float32Array(n * n);
  for (let ky = 0; ky < n; ky++) for (let kx = 0; kx < n; kx++) {
    let re = 0, im = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const phase = -2 * Math.PI * (kx * x + ky * y) / n;
      const v = image[y * n + x];
      re += v * Math.cos(phase);
      im += v * Math.sin(phase);
    }
    real[ky * n + kx] = re / (n * n);
    imag[ky * n + kx] = im / (n * n);
  }
  return { real, imag };
}

/** One acquired frequency row's contribution to the inverse transform. */
export function addKSpaceLine(image, encoded, n, ky) {
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (let kx = 0; kx < n; kx++) {
      const phase = 2 * Math.PI * (kx * x + ky * y) / n;
      const i = ky * n + kx;
      v += encoded.real[i] * Math.cos(phase) - encoded.imag[i] * Math.sin(phase);
    }
    image[y * n + x] += v;
  }
  return image;
}
