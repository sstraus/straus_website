const MASS_KG = 1500;
const AMBIENT_C = 20;
const DISC_HEAT_CAPACITY_J_PER_C = 18000;
const COOLING_PER_SECOND = 0.035;
const MAX_DECEL_MPS2 = 8;
const MOTOR_LIMIT_W = 85000;
const BATTERY_LIMIT_W = 60000;
const EFFICIENCY = 0.72;
const DISCHARGE_EFFICIENCY = 0.9;

export const kineticEnergy = (massKg, speedMps) => 0.5 * massKg * speedMps ** 2;
export const usableAfterDischarge = (storedJ) => storedJ * DISCHARGE_EFFICIENCY;

export function createState(speedKmh = 50) {
  const speedMps = speedKmh / 3.6;
  return {
    speedMps,
    kineticJ: kineticEnergy(MASS_KG, speedMps),
    discTempC: AMBIENT_C,
    regenDiscTempC: AMBIENT_C,
    discHeatJ: 0,
    regenHeatJ: 0,
    recoveredJ: 0,
    lossesJ: 0,
    gravityJ: 0,
    regenPowerW: 0,
    frictionPowerW: 0,
    distanceM: 0,
  };
}

export function stepBraking(state, { pressure = 0, dt = 1 / 60, grade = 0 } = {}) {
  const pedal = Math.max(0, Math.min(1, pressure));
  const seconds = Math.max(0, dt);
  const brakeDecel = MAX_DECEL_MPS2 * pedal;
  const acceleration = 9.81 * grade - brakeDecel;
  const nextSpeed = Math.max(0, state.speedMps + acceleration * seconds);
  const movingSeconds = acceleration < 0 && nextSpeed === 0
    ? Math.min(seconds, state.speedMps / -acceleration) : seconds;
  const distance = (state.speedMps + nextSpeed) * 0.5 * movingSeconds;
  const brakeWork = MASS_KG * brakeDecel * distance;
  const gravityWork = MASS_KG * 9.81 * grade * distance;
  const speedForPower = distance / Math.max(movingSeconds, 1e-9);
  const lowSpeedFactor = Math.min(1, speedForPower / 8);
  const motorWork = Math.min(brakeWork, MOTOR_LIMIT_W * lowSpeedFactor * movingSeconds,
    BATTERY_LIMIT_W / EFFICIENCY * movingSeconds);
  const recovered = motorWork * EFFICIENCY;
  const loss = motorWork - recovered;
  const regenFriction = brakeWork - motorWork;
  const cooling = Math.exp(-COOLING_PER_SECOND * seconds);
  return {
    speedMps: nextSpeed,
    kineticJ: kineticEnergy(MASS_KG, nextSpeed),
    discTempC: AMBIENT_C + (state.discTempC - AMBIENT_C) * cooling + brakeWork / DISC_HEAT_CAPACITY_J_PER_C,
    regenDiscTempC: AMBIENT_C + (state.regenDiscTempC - AMBIENT_C) * cooling + regenFriction / DISC_HEAT_CAPACITY_J_PER_C,
    discHeatJ: state.discHeatJ + brakeWork,
    regenHeatJ: state.regenHeatJ + regenFriction,
    recoveredJ: state.recoveredJ + recovered,
    lossesJ: state.lossesJ + loss,
    gravityJ: state.gravityJ + gravityWork,
    regenPowerW: motorWork / Math.max(movingSeconds, 1e-9),
    frictionPowerW: regenFriction / Math.max(movingSeconds, 1e-9),
    distanceM: state.distanceM + distance,
  };
}
