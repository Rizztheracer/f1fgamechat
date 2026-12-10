import * as THREE from 'three';

const points = [
  [0, 0], [0, -125], [3, -260], [28, -390], [100, -465], [180, -435],
  [210, -350], [185, -280], [105, -245], [20, -220], [-45, -170],
  [-55, -75], [-105, 0], [-190, 68], [-235, 160], [-200, 245],
  [-110, 286], [-5, 270], [75, 220], [105, 145], [65, 78], [5, 30],
].map(([x, z]) => new THREE.Vector3(x, 0, z));

export const trackCurve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.22);
export const trackLength = trackCurve.getLength();
export function getTrackPose(distance: number, lateral = 0) {
  const t = ((distance % trackLength) + trackLength) % trackLength / trackLength;
  const center = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t).normalize();
  const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
  center.addScaledVector(right, lateral);
  return { position: center, tangent, heading: Math.atan2(tangent.x, tangent.z), right };
}

