import * as THREE from 'three';

// An authored Monza-style route: Rettifilo, sweeping Curva Grande, Roggia,
// the two Lesmos, Ascari, the back straight, and the long Parabolica return.
const layout: [number, number][] = [
  // Start/finish and Rettifilo chicanes, flowing clockwise into Curva Grande.
  [0, 0], [0, -110], [0, -185], [8, -210], [28, -225], [45, -204], [62, -230], [82, -211],
  [135, -276], [230, -315], [325, -305], [392, -270], [420, -222], [424, -184],
  // Roggia, then the paired Lesmo bends.
  [405, -163], [432, -144], [401, -121], [397, -72], [378, -28], [338, -4], [300, -9], [278, -38],
  [248, -64], [215, -83], [183, -70], [165, -40], [180, -10], [166, 18], [137, 38], [102, 34],
  // Ascari chicane feeds the long westbound return straight.
  [75, 8], [45, 6], [10, 18], [-50, 35], [-145, 52], [-250, 50], [-330, 25], [-380, -10],
  // A broad Parabolica arc sweeps back to the start line with matching direction.
  [-410, -55], [-410, -100], [-380, -140], [-320, -166], [-245, -170], [-175, -150], [-120, -112],
  [-78, -63], [-50, -12], [-30, 35], [-15, 72], [-5, 58],
];
const perimeter = layout.reduce((sum, [x, z], i) => {
  const [nx, nz] = layout[(i + 1) % layout.length];
  return sum + Math.hypot(nx - x, nz - z);
}, 0);
const scale = 5793 / perimeter;
const points = layout.map(([x, z]) => new THREE.Vector3(x * scale, 0, z * scale));

export const trackCurve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.12);
export const trackLength = trackCurve.getLength();
const terrainTrackSamples = Array.from({ length: 320 }, (_, i) => trackCurve.getPointAt(i / 320));

export function getTerrainHeight(x: number, z: number) {
  let nearestSq = Infinity;
  for (const point of terrainTrackSamples) {
    const dx = point.x - x, dz = point.z - z;
    nearestSq = Math.min(nearestSq, dx * dx + dz * dz);
  }
  const distance = Math.sqrt(nearestSq);
  const rise = Math.min(1, Math.max(0, (distance - 58) / 270));
  const rolling = Math.sin(x * 0.004 + z * 0.002) * 9 + Math.cos(z * 0.005 - x * 0.001) * 7;
  return -0.12 + rise * (48 + rolling);
}

export function getTrackPose(distance: number, lateral = 0) {
  const t = ((distance % trackLength) + trackLength) % trackLength / trackLength;
  const center = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t).normalize();
  const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
  center.addScaledVector(right, lateral);
  return { position: center, tangent, heading: Math.atan2(tangent.x, tangent.z), right };
}
