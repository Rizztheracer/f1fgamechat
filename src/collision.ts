import { Vehicle } from './vehicle';

const HALF_LENGTH = 2.8;
const HALF_WIDTH = 1.2;

/** Resolve low-speed-friendly oriented-box contacts with a small impulse and positional separation. */
export function resolveVehicleContacts(vehicles: Vehicle[]) {
  for (let i = 0; i < vehicles.length; i++) {
    const a = vehicles[i];
    const pa = a.pose.position;
    const ax = Math.sin(a.pose.heading), az = Math.cos(a.pose.heading);
    const arx = Math.cos(a.pose.heading), arz = -Math.sin(a.pose.heading);
    for (let j = i + 1; j < vehicles.length; j++) {
      const b = vehicles[j];
      const pb = b.pose.position;
      const bx = Math.sin(b.pose.heading), bz = Math.cos(b.pose.heading);
      const brx = Math.cos(b.pose.heading), brz = -Math.sin(b.pose.heading);
      const dx = pb.x - pa.x, dz = pb.z - pa.z;
      let minimumOverlap = Infinity, normalX = 0, normalZ = 0;
      const axes = [[ax, az], [arx, arz], [bx, bz], [brx, brz]];
      let separated = false;
      for (const [nx, nz] of axes) {
        const distance = dx * nx + dz * nz;
        const radiusA = HALF_LENGTH * Math.abs(ax * nx + az * nz) + HALF_WIDTH * Math.abs(arx * nx + arz * nz);
        const radiusB = HALF_LENGTH * Math.abs(bx * nx + bz * nz) + HALF_WIDTH * Math.abs(brx * nx + brz * nz);
        const overlap = radiusA + radiusB - Math.abs(distance);
        if (overlap <= 0) { separated = true; break; }
        if (overlap < minimumOverlap) {
          minimumOverlap = overlap;
          const sign = distance < 0 ? -1 : 1;
          normalX = nx * sign; normalZ = nz * sign;
        }
      }
      if (separated || minimumOverlap > 2.4) continue;
      const va = a.worldVelocity, vb = b.worldVelocity;
      const closingSpeed = (vb.x - va.x) * normalX + (vb.z - va.z) * normalZ;
      const impulse = closingSpeed < 0 ? -closingSpeed * 0.58 : 0;
      const correction = Math.max(0, minimumOverlap - 0.025) * 0.52;
      a.applyWorldCollision(-normalX * impulse, -normalZ * impulse, -normalX * correction, -normalZ * correction);
      b.applyWorldCollision(normalX * impulse, normalZ * impulse, normalX * correction, normalZ * correction);
    }
  }
}
