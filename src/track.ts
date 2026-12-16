import * as THREE from 'three';

export type TrackId = 'monza' | 'suzuka';
type TrackDefinition = {
  id: TrackId;
  name: string;
  country: string;
  length: number;
  corners: number;
  layout: [number, number][];
};

const tracks: Record<TrackId, TrackDefinition> = {
  monza: {
    id: 'monza', name: 'MONZA', country: 'ITALY', length: 5793, corners: 11,
    // Authored Monza-style route: Rettifilo, Curva Grande, Roggia,
    // the Lesmos, Ascari, and the long Parabolica return.
    layout: [
      [0, 0], [0, -110], [0, -185], [8, -210], [28, -225], [45, -204], [62, -230], [82, -211],
      [135, -276], [230, -315], [325, -305], [392, -270], [420, -222], [424, -184],
      [405, -163], [432, -144], [401, -121], [397, -72], [378, -28], [338, -4], [300, -9], [278, -38],
      [248, -64], [215, -83], [183, -70], [165, -40], [180, -10], [166, 18], [137, 38], [102, 34],
      [75, 8], [45, 6], [10, 18], [-50, 35], [-145, 52], [-250, 50], [-330, 25], [-380, -10],
      [-410, -55], [-410, -100], [-380, -140], [-320, -166], [-245, -170], [-175, -150], [-120, -112],
      [-78, -63], [-50, -12], [-30, 35], [-15, 72], [-5, 58],
    ],
  },
  suzuka: {
    id: 'suzuka', name: 'SUZUKA*', country: 'JAPAN', length: 5807, corners: 18,
    // Schematic, authored Suzuka-inspired figure-eight. It captures the
    // opening esses, hairpin, Spoon, 130R, chicane, and crossover character;
    // it is not surveyed or suitable as an exact recreation.
    layout: [
      [240, 300], [240, 220], [231, 191], [207, 178], [183, 185], [165, 205], [143, 207], [124, 191],
      [119, 165], [137, 145], [161, 146], [179, 164], [201, 169], [220, 154], [224, 128], [211, 103],
      [187, 86], [155, 78], [126, 63], [111, 38], [115, 12], [137, -7], [166, -9], [185, 8],
      [187, 34], [175, 56], [167, 80], [179, 101], [204, 113], [228, 108], [246, 91], [262, 68],
      [281, 46], [304, 35], [325, 42], [336, 61], [330, 81], [312, 93], [291, 92], [274, 79],
      [258, 61], [243, 45], [227, 40], [218, 51], [219, 73], [231, 97], [247, 119], [261, 144],
      [268, 171], [263, 199], [250, 222], [240, 244], [260, 270], [292, 295], [314, 340],
      [320, 390], [306, 438], [278, 476], [242, 490], [204, 477], [179, 449], [170, 412],
      [181, 378], [210, 354], [250, 342], [292, 350], [326, 374], [346, 414], [350, 463],
      [338, 513], [312, 559], [276, 594], [240, 610], [220, 590], [210, 560], [215, 520],
      [230, 490], [240, 460], [240, 420],
    ],
  },
};

function readTrackId(): TrackId {
  try {
    const saved = localStorage.getItem('apex-track-id');
    return saved === 'suzuka' ? 'suzuka' : 'monza';
  } catch { return 'monza'; }
}

export const trackId = readTrackId();
export const activeTrack = tracks[trackId];
export const trackName = activeTrack.name;
export const trackCountry = activeTrack.country;
export const trackCorners = activeTrack.corners;
const perimeter = activeTrack.layout.reduce((sum, [x, z], i) => {
  const [nx, nz] = activeTrack.layout[(i + 1) % activeTrack.layout.length];
  return sum + Math.hypot(nx - x, nz - z);
}, 0);
const scale = activeTrack.length / perimeter;
const points = activeTrack.layout.map(([x, z]) => new THREE.Vector3(x * scale, 0, z * scale));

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
