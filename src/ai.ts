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
  private currentLine = 0;

  constructor(readonly name: string, readonly skill: number, readonly racingLineOffset: number) {
    this.currentLine = racingLineOffset;
    this.vehicle.reset(racingLineOffset);
  }

  get progress() { return this.completedLaps * trackLength + this.vehicle.distance; }

  step(dt: number, raceTime: number, totalLaps: number, traffic: Vehicle[] = []) {
    if (this.finished) return;
    const car = this.vehicle;
    let desiredLine = this.racingLineOffset;
    let blockingGap = Infinity;
    let blockingSpeed = 0;
    for (const other of traffic) {
      let gap = other.distance - car.distance;
      if (gap > trackLength / 2) gap -= trackLength;
      else if (gap < -trackLength / 2) gap += trackLength;
      const lateralGap = Math.abs(other.lateral - this.currentLine);
      if (gap > 2.8 && gap < 24 && lateralGap < 2.7 && gap < blockingGap) {
        blockingGap = gap;
        blockingSpeed = other.speed;
      }
    }
    if (Number.isFinite(blockingGap)) {
      const candidates = [this.currentLine + 3.1, this.currentLine - 3.1]
        .map((line) => clamp(line, -5.4, 5.4))
        .filter((line, index, all) => all.indexOf(line) === index);
      const openLine = candidates.find((line) => traffic.every((other) => {
        let gap = other.distance - car.distance;
        if (gap > trackLength / 2) gap -= trackLength;
        else if (gap < -trackLength / 2) gap += trackLength;
        return gap < -5 || gap > 20 || Math.abs(other.lateral - line) > 2.7;
      }));
      if (openLine !== undefined) desiredLine = openLine;
    }
    this.currentLine += clamp(desiredLine - this.currentLine, -dt * 2.4, dt * 2.4);
    const lookAhead = clamp(15 + Math.abs(car.speed) * 0.55, 18, 52);
    const target = getTrackPose(car.distance + lookAhead, this.currentLine).position;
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
    let targetSpeed = Math.min(88, cornerSpeed) * this.skill;
    if (Number.isFinite(blockingGap) && Math.abs(desiredLine - this.racingLineOffset) < 0.2) {
      targetSpeed = Math.min(targetSpeed, Math.max(0, blockingSpeed - 1.5));
    }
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
