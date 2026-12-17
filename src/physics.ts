export type DynamicsState = {
  speed: number;
  sideSpeed: number;
  yawRate: number;
  heading: number;
};

export type DriverInput = {
  throttle: number;
  brake: number;
  steering: number;
  handbrake: number;
  gear: number;
  offroad: number;
  brakeBias: number;
  aero: number;
  fuelMass?: number;
};

export type DynamicsResult = DynamicsState & {
  rpm: number;
  frontSlip: number;
  rearSlip: number;
  longitudinalAcceleration: number;
  lateralAcceleration: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const signWithRest = (value: number) => Math.abs(value) < 0.15 ? 1 : Math.sign(value);

/** Fixed-step bicycle dynamics with load transfer and a friction-limited tire model. */
export function stepVehicleDynamics(state: DynamicsState, input: DriverInput, dt: number, surfaceGrip: number): DynamicsResult {
  const mass = 800 + Math.max(0, input.fuelMass ?? 0);
  const gravity = 9.81;
  const wheelbase = 3.55;
  const frontAxle = 1.72;
  const rearAxle = wheelbase - frontAxle;
  const centerOfMassHeight = 0.34;
  const yawInertia = 1_520;
  const speed = state.speed;
  const absSpeed = Math.abs(speed);
  const direction = signWithRest(speed);
  const rpm = 1_050 + absSpeed * 790 / Math.max(input.gear, 1);
  const revLimiter = 1 - clamp((rpm - 12_400) / 1_100, 0, 1);
  const steeringLock = 0.43 / (1 + absSpeed * 0.025);
  const steerAngle = input.steering * steeringLock * direction;

  const reversing = input.brake > 0 && absSpeed < 0.08 && input.throttle < 0.05 && input.handbrake === 0;
  const driveForce = reversing
    ? -4_200
    : input.throttle * Math.min(12_000, 690_000 / Math.max(absSpeed, 18)) * revLimiter;
  const serviceBrake = input.brake > 0 && !reversing ? 23_000 * input.brake : 0;
  const brakeBias = clamp(input.brakeBias, 0.5, 0.7);
  let frontLongitudinal = -direction * serviceBrake * (input.handbrake ? 0.18 : brakeBias);
  let rearLongitudinal = driveForce - direction * serviceBrake * (input.handbrake ? 0.82 : 1 - brakeBias);
  if (input.handbrake > 0) rearLongitudinal -= direction * 26_000 * input.handbrake;

  const aeroSetting = clamp(input.aero, 0.65, 1.35);
  const downforce = 0.5 * 1.225 * 5.2 * aeroSetting * absSpeed * absSpeed;
  const dragArea = 1.08 * (0.72 + 0.28 * aeroSetting * aeroSetting);
  const aerodynamicDrag = -0.5 * 1.225 * dragArea * speed * absSpeed;
  const rollingResistance = absSpeed > 0.2 ? -direction * Math.min(210 + input.offroad * 460, absSpeed * (8 + input.offroad * 28)) : 0;
  const estimatedLongitudinal = (frontLongitudinal + rearLongitudinal + aerodynamicDrag + rollingResistance) / mass;
  const loadTransfer = estimatedLongitudinal * mass * centerOfMassHeight / wheelbase;
  const frontLoad = Math.max(650, mass * gravity * 0.48 + downforce * 0.44 - loadTransfer);
  const rearLoad = Math.max(650, mass * gravity * 0.52 + downforce * 0.56 + loadTransfer);
  const lowSpeedGrip = clamp(absSpeed / 3.5, 0, 1);
  const slipSpeed = Math.max(absSpeed, 2.5);

  const frontSlip = steerAngle - Math.atan2(state.sideSpeed + frontAxle * state.yawRate, slipSpeed);
  const rearSlip = -Math.atan2(state.sideSpeed - rearAxle * state.yawRate, slipSpeed);
  const mu = clamp(surfaceGrip, 0.35, 1.8);
  let frontLateral = clamp(frontSlip * 82_000 * lowSpeedGrip, -mu * frontLoad, mu * frontLoad);
  let rearLateral = clamp(rearSlip * 88_000 * lowSpeedGrip, -mu * rearLoad, mu * rearLoad);

  const frontLimit = mu * frontLoad;
  const rearLimit = mu * rearLoad;
  const frontCombined = Math.hypot(frontLongitudinal, frontLateral);
  const rearCombined = Math.hypot(rearLongitudinal, rearLateral);
  if (frontCombined > frontLimit) {
    const scale = frontLimit / frontCombined;
    frontLongitudinal *= scale; frontLateral *= scale;
  }
  if (rearCombined > rearLimit) {
    const scale = rearLimit / rearCombined;
    rearLongitudinal *= scale; rearLateral *= scale;
  }

  const longitudinalAcceleration = (frontLongitudinal + rearLongitudinal + aerodynamicDrag + rollingResistance) / mass + state.sideSpeed * state.yawRate;
  const lateralAcceleration = (frontLateral + rearLateral) / mass - speed * state.yawRate;
  const yawAcceleration = (frontAxle * frontLateral - rearAxle * rearLateral) / yawInertia;
  let nextSpeed = clamp(speed + longitudinalAcceleration * dt, -32, 110);
  if (serviceBrake > 0 && input.throttle < 0.05 && speed * nextSpeed <= 0) nextSpeed = 0;
  const nextSideSpeed = clamp(state.sideSpeed + lateralAcceleration * dt, -45, 45);
  // Tire forces can continue to rotate the car briefly after steering is
  // released. Damping the yaw response keeps that inertia controllable and
  // prevents a small contact or skid from turning into an endless spin.
  const yawDamping = Math.exp(-dt * (1.15 + input.offroad * 0.65));
  const nextYawRate = clamp((state.yawRate + yawAcceleration * dt) * yawDamping, -3.8, 3.8);

  return {
    speed: Math.abs(nextSpeed) < 0.001 ? 0 : nextSpeed,
    sideSpeed: Math.abs(nextSideSpeed) < 0.025 ? 0 : nextSideSpeed,
    yawRate: Math.abs(nextYawRate) < 0.003 ? 0 : nextYawRate,
    heading: state.heading + nextYawRate * dt,
    rpm: clamp(1_050 + Math.abs(nextSpeed) * 790 / Math.max(input.gear, 1), 1_050, 13_500),
    frontSlip,
    rearSlip,
    longitudinalAcceleration,
    lateralAcceleration,
  };
}
