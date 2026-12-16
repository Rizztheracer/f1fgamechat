import { Vehicle } from './vehicle';
import { getTrackPose, trackLength } from './track';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const angleDifference = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A lightweight racing driver that steers and brakes through the shared vehicle model. */
export class ComputerDriver {
  readonly vehicle = new Vehicle();
  completedLaps = 0;
  finished = false;
  finishTime: number | null = null;
  private previousDistance = 0;

  constructor(readonly name: string, readonly skill: number, readonly racingLineOffset: number) {
    this.vehicle.reset(racingLineOffset);
  }

  get progress() { return this.completedLaps * trackLength + this.vehicle.distance; }

  step(dt: number, raceTime: number, totalLaps: number) {
    if (this.finished) return;
    const car = this.vehicle;
    const lookAhead = clamp(15 + Math.abs(car.speed) * 0.55, 18, 52);
    const target = getTrackPose(car.distance + lookAhead, this.racingLineOffset).position;
    const desiredHeading = Math.atan2(target.x - car.pose.position.x, target.z - car.pose.position.z);
    const headingError = angleDifference(desiredHeading, car.pose.heading);
    const steeringLock = 0.43 / (1 + Math.abs(car.speed) * 0.025);
    const steering = clamp(headingError / Math.max(steeringLock, 0.12), -1, 1);

    const first = getTrackPose(car.distance + lookAhead * 0.45);
    const second = getTrackPose(car.distance + lookAhead);
    const tangentA = Math.atan2(first.tangent.x, first.tangent.z);
    const tangentB = Math.atan2(second.tangent.x, second.tangent.z);
    const curvature = Math.abs(angleDifference(tangentB, tangentA)) / Math.max(lookAhead * 0.55, 1);
    const cornerSpeed = Math.sqrt(5.2 / Math.max(curvature, 0.0014));
    const targetSpeed = Math.min(88, cornerSpeed) * this.skill;
    const speedError = targetSpeed - car.speed;
    const throttle = clamp(speedError * 0.22, 0, 1);
    const brake = clamp(-speedError * 0.16, 0, 1);
    const crossedLine = car.step(dt, new Set(), { throttle, brake, steering });

    if (crossedLine && this.previousDistance > trackLength * 0.9 && car.distance < trackLength * 0.1) {
      this.completedLaps++;
      if (this.completedLaps >= totalLaps) {
        this.finished = true;
        this.finishTime = raceTime;
      }
    }
    this.previousDistance = car.distance;
  }
}
