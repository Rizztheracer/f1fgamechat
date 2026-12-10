import * as THREE from 'three';
import type { Vehicle } from './vehicle';
import { trackCurve } from './track';

export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(61, 1, 0.1, 1800);
  cockpit = false;
  private readonly car = new THREE.Group();
  private readonly roadPoints = 520;
  private lastTime = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.4));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.scene.background = new THREE.Color('#b7d1d0');
    this.scene.fog = new THREE.Fog('#b7d1d0', 330, 1080);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.position.set(0, 5, 15);
    this.camera.updateProjectionMatrix();
    this.scene.add(new THREE.HemisphereLight('#eff6db', '#73815a', 2.25));
    const sun = new THREE.DirectionalLight('#fff0cc', 2.1); sun.position.set(-130, 240, -120); this.scene.add(sun);
    this.addGround(); this.addCircuit(); this.addScenery(); this.makeCar(); this.scene.add(this.car);
    window.addEventListener('resize', () => this.resize());
  }

  toggleCamera() { this.cockpit = !this.cockpit; }
  render(vehicle: Vehicle) {
    const pose = vehicle.pose, position = pose.position;
    this.car.position.copy(position); this.car.position.y += 0.75; this.car.rotation.y = pose.heading;
    const forward = pose.tangent;
    const chase = this.cockpit ? 0.4 : 12.5, height = this.cockpit ? 2.0 : 5.4;
    const target = position.clone().add(new THREE.Vector3(0, this.cockpit ? 1.35 : 1.0, 0));
    const desired = position.clone().addScaledVector(forward, -chase).add(new THREE.Vector3(0, height - (this.cockpit ? 1.15 : 0), 0));
    this.camera.position.lerp(desired, Math.min(1, (performance.now() - this.lastTime) / 1000 * 5.5));
    this.lastTime = performance.now(); this.camera.lookAt(target); this.renderer.render(this.scene, this.camera);
  }

  private resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.4)); this.renderer.setSize(innerWidth, innerHeight, false); }
  private addGround() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshLambertMaterial({ color: '#82a958' }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.35; this.scene.add(ground);
    const sunDisk = new THREE.Mesh(new THREE.SphereGeometry(38, 8, 6), new THREE.MeshBasicMaterial({ color: '#f4e8b6' })); sunDisk.position.set(-400, 260, -700); this.scene.add(sunDisk);
  }
  private addCircuit() {
    const makeRibbon = (halfWidth: number, y: number, material: THREE.Material, offset = 0) => {
      const positions: number[] = [], indices: number[] = [];
      for (let i = 0; i <= this.roadPoints; i++) {
        const t = i / this.roadPoints, c = trackCurve.getPointAt(t), tangent = trackCurve.getTangentAt(t).normalize();
        const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize(), center = c.addScaledVector(right, offset); center.y = y;
        positions.push(center.x - right.x * halfWidth, center.y, center.z - right.z * halfWidth, center.x + right.x * halfWidth, center.y, center.z + right.z * halfWidth);
        if (i < this.roadPoints) { const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
      this.scene.add(new THREE.Mesh(geometry, material));
    };
    const shoulder = new THREE.MeshLambertMaterial({ color: '#968f6d', side: THREE.DoubleSide });
    const asphalt = new THREE.MeshLambertMaterial({ color: '#555a57', side: THREE.DoubleSide });
    const cream = new THREE.MeshLambertMaterial({ color: '#e1d9c3', side: THREE.DoubleSide });
    const red = new THREE.MeshLambertMaterial({ color: '#d85343', side: THREE.DoubleSide });
    makeRibbon(10.2, -0.05, shoulder); makeRibbon(8.8, 0.015, asphalt);
    makeRibbon(0.9, 0.03, cream, -7.8); makeRibbon(0.9, 0.03, cream, 7.8);
    for (let i = 0; i < 100; i += 2) {
      const t = i / 100, center = trackCurve.getPointAt(t), tangent = trackCurve.getTangentAt(t).normalize(), right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      for (const side of [-1, 1]) { const curb = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.11, 1.35), i % 4 === 0 ? red : cream); curb.position.copy(center).addScaledVector(right, side * 7.75); curb.position.y = 0.09; curb.rotation.y = Math.atan2(tangent.x, tangent.z); this.scene.add(curb); }
    }
    const pit = new THREE.Mesh(new THREE.BoxGeometry(42, 0.25, 14), new THREE.MeshLambertMaterial({ color: '#d7d0b5' })); pit.position.set(-17, 0.08, -15); pit.rotation.y = -0.08; this.scene.add(pit);
  }
  private addScenery() {
    const group = new THREE.Group(), trunk = new THREE.CylinderGeometry(0.25, 0.38, 3, 5), crown = new THREE.ConeGeometry(2.2, 5.4, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#685b3e' });
    const crownMats = ['#3d7049', '#4f8050', '#668b4d'].map(color => new THREE.MeshLambertMaterial({ color }));
    const trunks = new THREE.InstancedMesh(trunk, trunkMat, 180), crowns = crownMats.map(mat => new THREE.InstancedMesh(crown, mat, 180));
    const dummy = new THREE.Object3D(); let count = 0;
    for (let i = 0; i < 180; i++) {
      const angle = i * 2.39996, radius = 38 + ((i * 73) % 280), x = Math.cos(angle) * radius + ((i * 19) % 90 - 45), z = Math.sin(angle) * radius + ((i * 47) % 100 - 50);
      if (this.nearTrack(x, z, 22)) continue;
      const scale = 0.7 + (i % 6) * 0.16;
      dummy.position.set(x, 1.2 * scale, z); dummy.scale.setScalar(scale); dummy.rotation.y = i * 0.7; dummy.updateMatrix(); trunks.setMatrixAt(count, dummy.matrix);
      dummy.position.y = 4.3 * scale; dummy.updateMatrix(); crowns[i % 3].setMatrixAt(count, dummy.matrix); count++;
    }
    trunks.count = count; group.add(trunks); crowns.forEach(mesh => { mesh.count = count; group.add(mesh); });
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#a69b77' }), 55);
    for (let i = 0; i < 55; i++) { const angle = i * 2.4, radius = 34 + (i * 57) % 290; dummy.position.set(Math.cos(angle) * radius, -0.1, Math.sin(angle) * radius); dummy.scale.set(1.3 + i % 3, 0.45 + i % 4 * 0.14, 0.8 + i % 5 * 0.2); dummy.rotation.set(0, angle, 0); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix); }
    group.add(rocks);
    for (let i = 0; i < 19; i++) { const side = i % 2 ? 1 : -1, p = trackCurve.getPointAt(i / 19), tan = trackCurve.getTangentAt(i / 19).normalize(), right = new THREE.Vector3(tan.z, 0, -tan.x).normalize(); const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.3, 0.35), new THREE.MeshLambertMaterial({ color: '#d4d0bb' })); post.position.copy(p).addScaledVector(right, 14 * side); post.position.y = 1.15; group.add(post); }
    this.scene.add(group); this.addMountains();
  }
  private nearTrack(x: number, z: number, clearance: number) { const p = new THREE.Vector3(); for (let i = 0; i < 180; i++) { trackCurve.getPointAt(i / 180, p); if (Math.hypot(p.x - x, p.z - z) < clearance) return true; } return false; }
  private addMountains() {
    const geo = new THREE.IcosahedronGeometry(1, 1), mats = ['#84957b', '#92a184', '#74866e'].map(color => new THREE.MeshLambertMaterial({ color, flatShading: true }));
    for (let i = 0; i < 34; i++) { const a = i * 2 * Math.PI / 34, r = 390 + i % 4 * 65, mountain = new THREE.Mesh(geo, mats[i % mats.length]); mountain.position.set(Math.cos(a) * r, 42 + i % 7 * 12, Math.sin(a) * r); mountain.scale.set(60 + i % 5 * 18, 58 + i % 7 * 16, 42 + i % 4 * 12); this.scene.add(mountain); }
  }
  private makeCar() {
    const red = new THREE.MeshStandardMaterial({ color: '#cf3f34', roughness: 0.78, flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: '#202322', roughness: 0.9, flatShading: true }), carbon = new THREE.MeshStandardMaterial({ color: '#363a37', roughness: 1, flatShading: true }), gold = new THREE.MeshStandardMaterial({ color: '#e0bb45', roughness: 0.8 });
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.car.add(m); return m; };
    mesh(new THREE.BoxGeometry(1.65, 0.38, 4.6), red, 0, 0, 0);
    mesh(new THREE.ConeGeometry(0.58, 2.5, 5), red, 0, 0.02, 2.7).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(5.2, 0.12, 0.48), carbon, 0, 0.34, 3.55);
    mesh(new THREE.BoxGeometry(4.5, 0.16, 0.34), carbon, 0, 0.52, -2.2);
    mesh(new THREE.BoxGeometry(4.3, 0.14, 0.42), carbon, 0, 1.15, -2.15);
    mesh(new THREE.BoxGeometry(0.46, 0.55, 0.88), dark, 0, 0.46, -0.18);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.055, 5, 10, Math.PI), carbon); halo.position.set(0, 0.78, 0.15); halo.rotation.z = Math.PI; this.car.add(halo);
    for (const x of [-1.1, 1.1]) for (const z of [-1.65, 1.55]) { const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.67, 0.52, 8), dark); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, -0.08, z); this.car.add(wheel); const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.535, 6), gold); rim.rotation.z = Math.PI / 2; rim.position.copy(wheel.position); this.car.add(rim); }
  }
}
