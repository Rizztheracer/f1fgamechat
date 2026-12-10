import { getTrackPose, trackLength } from './track';

export class Vehicle {
  distance = 0;
  lateral = 0;
  speed = 0;
  throttle = 0;
  brake = 0;
  rpm = 1100;
  gear = 1;
  private steer = 0;
  private readonly mass = 798;
  private readonly power = 745_000;
  private readonly drag = 0.78;
  private readonly maxBrake = 24_000;

  step(dt: number, keys: Set<string>): boolean {
    this.throttle = +(keys.has('w') || keys.has('arrowup'));
    this.brake = +(keys.has('s') || keys.has('arrowdown'));
    const steerInput = +(keys.has('d') || keys.has('arrowright')) - +(keys.has('a') || keys.has('arrowleft'));
    this.steer += (steerInput - this.steer) * Math.min(1, dt * 5);
    const absSpeed = Math.abs(this.speed);
    const drive = this.throttle * Math.min(this.power / Math.max(absSpeed, 35), 8_300);
    const braking = this.brake * this.maxBrake * (this.speed >= 0 ? 1 : -1);
    const drag = this.drag * this.speed * absSpeed;
    const rolling = this.throttle || this.brake ? 0 : Math.sign(this.speed) * Math.min(1.6, absSpeed * 0.08);
    this.speed += ((drive - braking - drag) / this.mass - rolling) * dt;
    if (Math.abs(this.speed) < 0.12 && !this.throttle) this.speed = 0;
    const lateralGrip = Math.max(0.15, 1 - absSpeed * 0.006);
    this.lateral += this.steer * absSpeed * 0.56 * lateralGrip * dt;
    this.lateral *= Math.max(0, 1 - dt * (this.brake ? 0.8 : 0.35));
    if (Math.abs(this.lateral) > 8.5) this.speed *= Math.max(0.92, 1 - dt * 0.6);
    this.distance += this.speed * dt;
    const crossed = this.distance >= trackLength;
    if (crossed) this.distance %= trackLength;
    this.gear = Math.max(1, Math.min(8, Math.floor(absSpeed / 37) + 1));
    this.rpm = Math.max(1_000, Math.min(12_500, (absSpeed * 60 / (2 * Math.PI * 0.35)) / this.gear * 2.1 + this.throttle * 1_800));
    return crossed;
  }

  get pose() { return getTrackPose(this.distance, this.lateral); }
  reset() { this.distance = 0; this.lateral = 0; this.speed = 0; this.steer = 0; }
}
