import * as THREE from 'three';
import { getTerrainHeight, trackCurve, trackLength } from './track';

export class Vehicle {
  distance = 0;
  lateral = 0;
  speed = 0;
  throttle = 0;
  brake = 0;
  rpm = 1100;
  gear = 1;
  private steer = 0;
  private heading: number;
  private readonly position: THREE.Vector3;
  private nearestTrackDistance = 0;
  private readonly trackSamples = Array.from({ length: 256 }, (_, i) => trackCurve.getPointAt(i / 256));
  private readonly mass = 798;
  private readonly power = 745_000;
  private readonly drag = 0.78;
  private readonly maxBrake = 24_000;

  constructor() {
    const start = trackCurve.getPointAt(0);
    const tangent = trackCurve.getTangentAt(0).normalize();
    this.position = start;
    this.heading = Math.atan2(tangent.x, tangent.z);
  }

  step(dt: number, keys: Set<string>): boolean {
    this.throttle = +(keys.has('w') || keys.has('arrowup'));
    this.brake = +(keys.has('s') || keys.has('arrowdown'));
    const steerInput = +(keys.has('d') || keys.has('arrowright')) - +(keys.has('a') || keys.has('arrowleft'));
    this.steer += (steerInput - this.steer) * Math.min(1, dt * 7);

    const absSpeed = Math.abs(this.speed);
    const drive = this.throttle * Math.min(this.power / Math.max(absSpeed, 35), 8_300);
    const braking = this.brake * this.maxBrake * (this.speed >= 0 ? 1 : -1);
    const drag = this.drag * this.speed * absSpeed;
    const rolling = this.throttle || this.brake ? 0 : Math.sign(this.speed) * Math.min(1.6, absSpeed * 0.08);
    this.speed += ((drive - braking - drag) / this.mass - rolling) * dt;
    if (Math.abs(this.speed) < 0.12 && !this.throttle && !this.brake) this.speed = 0;

    // Steering rotates the car only while the player holds a direction.
    // Position then advances along that heading, independent of the circuit path.
    const turnRate = this.steer * Math.min(Math.abs(this.speed) * 0.1, 1.15) * Math.sign(this.speed);
    this.heading += turnRate * dt;
    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z += Math.cos(this.heading) * this.speed * dt;

    const previousDistance = this.distance;
    this.updateTrackPosition();
    const crossed = this.speed > 0 && previousDistance > trackLength * 0.9 && this.distance < trackLength * 0.1;
    const offRoad = Math.max(0, Math.abs(this.lateral) - 7.5);
    if (offRoad > 0) this.speed *= Math.max(0, 1 - dt * (0.35 + offRoad * 0.018));

    this.gear = Math.max(1, Math.min(8, Math.floor(absSpeed / 37) + 1));
    this.rpm = Math.max(1_000, Math.min(12_500, (absSpeed * 60 / (2 * Math.PI * 0.35)) / this.gear * 2.1 + this.throttle * 1_800));
    return crossed;
  }

  private updateTrackPosition() {
    const samples = 256;
    let bestT = 0, bestSq = Infinity;
    const test = (t: number) => {
      const wrapped = (t + 1) % 1;
      const point = trackCurve.getPointAt(wrapped);
      const dx = point.x - this.position.x, dz = point.z - this.position.z;
      return { t: wrapped, sq: dx * dx + dz * dz };
    };
    for (let i = 0; i < samples; i++) {
      const point = this.trackSamples[i];
      const dx = point.x - this.position.x, dz = point.z - this.position.z;
      const sq = dx * dx + dz * dz;
      if (sq < bestSq) { bestSq = sq; bestT = i / samples; }
    }
    let span = 1 / samples;
    for (let pass = 0; pass < 8; pass++) {
      for (const direction of [-1, 1]) {
        const candidate = test(bestT + direction * span);
        if (candidate.sq < bestSq) { bestSq = candidate.sq; bestT = candidate.t; }
      }
      span *= 0.5;
    }
    const center = trackCurve.getPointAt(bestT);
    const tangent = trackCurve.getTangentAt(bestT).normalize();
    const rightX = tangent.z, rightZ = -tangent.x;
    this.distance = bestT * trackLength;
    this.nearestTrackDistance = Math.sqrt(bestSq);
    this.lateral = (this.position.x - center.x) * rightX + (this.position.z - center.z) * rightZ;
  }

  get pose() {
    this.position.y = this.nearestTrackDistance < 11 ? 0 : getTerrainHeight(this.position.x, this.position.z);
    const tangent = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    return { position: this.position, tangent, heading: this.heading, right: new THREE.Vector3(tangent.z, 0, -tangent.x) };
  }

  reset() {
    const start = trackCurve.getPointAt(0);
    const tangent = trackCurve.getTangentAt(0).normalize();
    this.position.copy(start);
    this.heading = Math.atan2(tangent.x, tangent.z);
    this.distance = 0; this.lateral = 0; this.nearestTrackDistance = 0; this.speed = 0; this.steer = 0; this.throttle = 0; this.brake = 0; this.gear = 1; this.rpm = 1100;
  }
}
