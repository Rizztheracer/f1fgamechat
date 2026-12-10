import * as THREE from 'three';

// An authored Monza-style route: Rettifilo, sweeping Curva Grande, Roggia,
// the two Lesmos, Ascari, the back straight, and the long Parabolica return.
const layout: [number, number][] = [
  [0, 0], [0, -100], [0, -185], [7, -205], [23, -222], [39, -201], [54, -231], [73, -210],
  [118, -274], [196, -306], [264, -285], [302, -236], [310, -174], [300, -136],
  [274, -120], [297, -98], [261, -74], [218, -54],
  [188, -12], [194, 34], [177, 73], [148, 96], [109, 99], [78, 82], [62, 51],
  [18, 16], [-43, -37], [-88, -121], [-101, -179], [-77, -203], [-101, -229], [-66, -248], [-90, -275], [-120, -309],
  [-124, -384], [-112, -444], [-61, -477], [14, -465], [60, -421], [78, -361],
  [69, -303], [51, -247], [31, -190], [13, -122],
];
const perimeter = layout.reduce((sum, [x, z], i) => {
  const [nx, nz] = layout[(i + 1) % layout.length];
  return sum + Math.hypot(nx - x, nz - z);
}, 0);
const scale = 5793 / perimeter;
const points = layout.map(([x, z]) => new THREE.Vector3(x * scale, 0, z * scale));

export const trackCurve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.12);
export const trackLength = trackCurve.getLength();
export function getTrackPose(distance: number, lateral = 0) {
  const t = ((distance % trackLength) + trackLength) % trackLength / trackLength;
  const center = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t).normalize();
  const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
  center.addScaledVector(right, lateral);
  return { position: center, tangent, heading: Math.atan2(tangent.x, tangent.z), right };
}
