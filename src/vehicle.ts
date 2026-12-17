import * as THREE from 'three';
import { stepVehicleDynamics } from './physics';
import { getTerrainHeight, trackCurve, trackLength } from './track';

export type TireCompound = 'soft' | 'medium' | 'hard' | 'wet';
export type CarSetup = { tireCompound: TireCompound; brakeBias: number; aero: number; fuelLoadKg: number };
export type DriverControls = { throttle: number; brake: number; steering: number; handbrake?: number };

export class Vehicle {
  distance = 0;
  lateral = 0;
  speed = 0;
  throttle = 0;
  brake = 0;
  handbrake = 0;
  rpm = 1_050;
  gear = 1;
  frontSlip = 0;
  rearSlip = 0;
  tireCondition = 1;
  setup: CarSetup = { tireCompound: 'medium', brakeBias: 0.58, aero: 1, fuelLoadKg: 32 };
  fuelKg = 32;
  pitServiceProgress = 0;
  private steer = 0;
  private sideSpeed = 0;
  private yawRate = 0;
  private heading: number;
  private readonly position: THREE.Vector3;
  private nearestTrackDistance = 0;
  private manualShifting = false;
  private readonly trackSamples = Array.from({ length: 1024 }, (_, i) => trackCurve.getPointAt(i / 1024));

  get steering() { return this.steer; }
  get lateralSpeed() { return this.sideSpeed; }
  get transmissionMode() { return this.manualShifting ? 'MANUAL' : 'AUTO'; }
  get fuelFraction() { return this.fuelKg / Math.max(this.setup.fuelLoadKg, 0.1); }
  private get pitDistanceError() {
    let difference = this.distance - (trackLength - 30);
    if (difference > trackLength / 2) difference -= trackLength;
    else if (difference < -trackLength / 2) difference += trackLength;
    return difference;
  }
  get inPitLane() { return Math.abs(this.pitDistanceError) < 34 && Math.abs(this.lateral + 12) < 5.2; }
  get stoppedInPitBox() { return Math.abs(this.pitDistanceError) < 3.5 && Math.abs(this.lateral + 12) < 3.1 && Math.abs(this.speed) < 1.15; }
  get pitPrompt() {
    if (!this.inPitLane) return '';
    if (this.stoppedInPitBox) return `HOLD E · PIT SERVICE ${Math.min(100, Math.round(this.pitServiceProgress / 5 * 100))}%`;
    return 'PIT LANE · STOP IN THE BOX';
  }
  get worldVelocity() {
    const forwardX = Math.sin(this.heading), forwardZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading), rightZ = -Math.sin(this.heading);
    return { x: forwardX * this.speed + rightX * this.sideSpeed, z: forwardZ * this.speed + rightZ * this.sideSpeed };
  }

  applyWorldCollision(deltaVelocityX: number, deltaVelocityZ: number, correctionX: number, correctionZ: number) {
    this.position.x += correctionX; this.position.z += correctionZ;
    const forwardX = Math.sin(this.heading), forwardZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading), rightZ = -Math.sin(this.heading);
    this.speed += deltaVelocityX * forwardX + deltaVelocityZ * forwardZ;
    const lateralImpulse = deltaVelocityX * rightX + deltaVelocityZ * rightZ;
    this.sideSpeed += lateralImpulse;
    this.yawRate = Math.max(-3.8, Math.min(3.8, this.yawRate + lateralImpulse * 0.08));
  }

  constructor() {
    this.position = trackCurve.getPointAt(0);
    const tangent = trackCurve.getTangentAt(0).normalize();
    this.heading = Math.atan2(tangent.x, tangent.z);
  }

  shiftUp() { this.manualShifting = true; this.gear = Math.min(7, this.gear + 1); }
  shiftDown() { this.manualShifting = true; this.gear = Math.max(1, this.gear - 1); }
  selectAutomatic() { this.manualShifting = false; }

  setSetup(setup: CarSetup) {
    this.setup = {
      tireCompound: setup.tireCompound,
      brakeBias: Math.max(0.5, Math.min(0.7, setup.brakeBias)),
      aero: Math.max(0.65, Math.min(1.35, setup.aero)),
      fuelLoadKg: Math.max(12, Math.min(65, setup.fuelLoadKg)),
    };
    this.fuelKg = Math.min(this.fuelKg, this.setup.fuelLoadKg);
  }

  step(dt: number, keys: Set<string>, controls?: DriverControls): boolean {
    this.throttle = controls ? Math.max(0, Math.min(1, controls.throttle)) : +(keys.has('w') || keys.has('arrowup'));
    if (this.fuelKg <= 0) this.throttle = 0;
    this.brake = controls ? Math.max(0, Math.min(1, controls.brake)) : +(keys.has('s') || keys.has('arrowdown'));
    this.handbrake = controls?.handbrake ?? +(keys.has(' '));
    const steerInput = controls ? Math.max(-1, Math.min(1, controls.steering)) : +(keys.has('d') || keys.has('arrowright')) - +(keys.has('a') || keys.has('arrowleft'));
    this.steer += (steerInput - this.steer) * Math.min(1, dt * 9);

    const absSpeed = Math.abs(this.speed);
    if (!this.manualShifting) {
      const currentRpm = 1_050 + absSpeed * 790 / this.gear;
      if (currentRpm > 11_750 && this.gear < 7) this.gear++;
      else if (currentRpm < 5_700 && this.gear > 1) this.gear--;
    }
    const offroad = Math.max(0, Math.min(1, (this.nearestTrackDistance - 6.5) / 8));
    const compoundGrip = { soft: 1.7, medium: 1.62, hard: 1.52, wet: 1.34 }[this.setup.tireCompound];
    const surfaceGrip = (offroad < 0.08 ? compoundGrip : compoundGrip - offroad * 1.12) * (0.7 + 0.3 * this.tireCondition);
    const dynamics = stepVehicleDynamics(
      { speed: this.speed, sideSpeed: this.sideSpeed, yawRate: this.yawRate, heading: this.heading },
      { throttle: this.fuelKg > 0 ? this.throttle : 0, brake: this.brake, steering: this.steer, handbrake: this.handbrake, gear: this.gear, offroad, brakeBias: this.setup.brakeBias, aero: this.setup.aero, fuelMass: this.fuelKg },
      dt,
      surfaceGrip,
    );
    this.speed = dynamics.speed;
    this.sideSpeed = dynamics.sideSpeed;
    this.yawRate = dynamics.yawRate;
    this.heading = dynamics.heading;
    this.rpm = dynamics.rpm;
    this.frontSlip = dynamics.frontSlip;
    this.rearSlip = dynamics.rearSlip;
    const slipWear = Math.max(0, Math.abs(this.frontSlip) + Math.abs(this.rearSlip) - 0.06);
    const wearRate = { soft: 1.4, medium: 1, hard: 0.72, wet: 1.12 }[this.setup.tireCompound];
    this.tireCondition = Math.max(0.45, this.tireCondition - dt * (0.00012 + slipWear * 0.0028) * wearRate * (1 + offroad * 1.7));
    this.fuelKg = Math.max(0, this.fuelKg - dt * (0.002 + this.throttle * (0.022 + 0.006 * Math.min(absSpeed / 110, 1))));

    const forwardX = Math.sin(this.heading), forwardZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading), rightZ = -Math.sin(this.heading);
    this.position.x += (forwardX * this.speed + rightX * this.sideSpeed) * dt;
    this.position.z += (forwardZ * this.speed + rightZ * this.sideSpeed) * dt;

    const previousDistance = this.distance;
    this.updateTrackPosition();
    return this.speed > 0 && previousDistance > trackLength * 0.9 && this.distance < trackLength * 0.1;
  }

  servicePitStop(dt: number, requested: boolean) {
    if (!this.stoppedInPitBox || !requested) { this.pitServiceProgress = 0; return false; }
    this.pitServiceProgress += dt;
    if (this.pitServiceProgress < 5) return false;
    this.fuelKg = this.setup.fuelLoadKg;
    this.tireCondition = 1;
    this.frontSlip = 0; this.rearSlip = 0; this.sideSpeed = 0; this.yawRate = 0; this.speed = 0;
    this.pitServiceProgress = 0;
    return true;
  }

  private updateTrackPosition() {
    const samples = this.trackSamples.length;
    let bestT = 0, bestSq = Infinity;
    const testSegment = (rawIndex: number) => {
      const i = ((rawIndex % samples) + samples) % samples;
      const a = this.trackSamples[i], b = this.trackSamples[(i + 1) % samples];
      const vx = b.x - a.x, vz = b.z - a.z;
      const segmentLengthSq = vx * vx + vz * vz;
      const fraction = Math.max(0, Math.min(1, ((this.position.x - a.x) * vx + (this.position.z - a.z) * vz) / segmentLengthSq));
      const dx = this.position.x - (a.x + vx * fraction), dz = this.position.z - (a.z + vz * fraction);
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq < bestSq) { bestSq = distanceSq; bestT = (i + fraction) / samples; }
    };
    // Keep projection on the nearby branch at figure-eight crossings, and
    // avoid scanning the full circuit for every car at each 120 Hz step.
    const previousSample = Math.round(this.distance / trackLength * samples);
    for (let offset = -28; offset <= 28; offset++) testSegment(previousSample + offset);
    if (bestSq > 85 * 85) {
      for (let i = 0; i < samples; i++) testSegment(i);
    }
    const center = trackCurve.getPointAt(bestT);
    const tangent = trackCurve.getTangentAt(bestT).normalize();
    this.distance = bestT * trackLength;
    this.nearestTrackDistance = Math.sqrt(bestSq);
    this.lateral = (this.position.x - center.x) * tangent.z - (this.position.z - center.z) * tangent.x;
  }

  get pose() {
    this.position.y = this.nearestTrackDistance < 11 ? 0 : getTerrainHeight(this.position.x, this.position.z);
    const tangent = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    return { position: this.position, tangent, heading: this.heading, right: new THREE.Vector3(tangent.z, 0, -tangent.x) };
  }

  reset(lateral = 0) {
    const start = trackCurve.getPointAt(0);
    const tangent = trackCurve.getTangentAt(0).normalize();
    const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    this.position.copy(start).addScaledVector(right, lateral);
    this.heading = Math.atan2(tangent.x, tangent.z);
    this.distance = 0; this.lateral = lateral; this.nearestTrackDistance = Math.abs(lateral);
    this.speed = 0; this.sideSpeed = 0; this.yawRate = 0; this.steer = 0; this.throttle = 0; this.brake = 0; this.handbrake = 0;
    this.frontSlip = 0; this.rearSlip = 0; this.manualShifting = false; this.gear = 1; this.rpm = 1_050;
    this.tireCondition = 1; this.fuelKg = this.setup.fuelLoadKg; this.pitServiceProgress = 0;
  }
}
