import * as THREE from 'three';
import type { Vehicle } from './vehicle';
import { getTerrainHeight, getTrackPose, trackCurve, trackLength, trackName } from './track';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.1, 3000);
  private cameraMode = 0;
  private readonly car = new THREE.Group();
  private readonly opponentCars: THREE.Group[] = [];
  private readonly opponentFrontWheels: THREE.Group[][] = [];
  private readonly opponentTires: Array<Array<{ group: THREE.Group; radius: number }>> = [];
  private readonly cockpitInterior = new THREE.Group();
  private steeringWheel?: THREE.Group;
  private driverHelmet?: THREE.Mesh;
  private cockpitDisplay?: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; context: CanvasRenderingContext2D };
  private displayFrame = 0;
  private readonly ghostCar: THREE.Group;
  private readonly frontWheels: THREE.Group[] = [];
  private readonly tireSpins: Array<{ group: THREE.Group; radius: number }> = [];
  private readonly brakeLights: THREE.Mesh[] = [];
  private readonly startLights: THREE.Mesh[] = [];
  private readonly carShadow: THREE.Mesh;
  private readonly skidMarks: THREE.InstancedMesh;
  private readonly skidDummy = new THREE.Object3D();
  private skidCursor = 0;
  private skidTimer = 0;
  private readonly roadPoints = 1100;
  private lastTime = performance.now();
  private readonly focus = new THREE.Vector3();
  private graphicsQuality: GraphicsQuality = 'auto';
  private adaptivePixelRatio = 1.05;
  private adaptiveDetail: 'low' | 'medium' | 'high' = 'medium';
  private qualitySampleTime = performance.now();
  private qualityFrameCount = 0;
  private readonly vegetationMeshes: THREE.InstancedMesh[] = [];
  private rockMesh?: THREE.InstancedMesh;
  private readonly distancePosts: THREE.Mesh[] = [];
  private readonly mountains: THREE.Mesh[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.applyPixelRatio();
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.scene.background = new THREE.Color('#b7d1d0');
    this.scene.fog = new THREE.Fog('#b7d1d0', 520, 1850);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.position.set(0, 5, 15);
    this.camera.updateProjectionMatrix();
    this.scene.add(new THREE.HemisphereLight('#eff6db', '#73815a', 2.25));
    const sun = new THREE.DirectionalLight('#fff0cc', 2.1); sun.position.set(-130, 240, -120); this.scene.add(sun);
    this.carShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#111610', transparent: true, opacity: 0.3, depthWrite: false }));
    this.carShadow.rotation.x = -Math.PI / 2; this.carShadow.scale.set(1.4, 2.15, 1); this.scene.add(this.carShadow);
    this.addGround(); this.addCircuit(); this.addScenery(); this.makeCar(); this.scene.add(this.car);
    this.makeOpponents();
    this.ghostCar = this.car.clone(true);
    this.ghostCar.getObjectByName('cockpit-interior')!.visible = false;
    const ghostMaterial = new THREE.MeshBasicMaterial({ color: '#55e1dc', transparent: true, opacity: 0.32, depthWrite: false });
    this.ghostCar.traverse((object) => { if (object instanceof THREE.Mesh) object.material = ghostMaterial; });
    this.ghostCar.visible = false; this.scene.add(this.ghostCar);
    this.skidMarks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.13, 0.012, 2.2),
      new THREE.MeshBasicMaterial({ color: '#222522', transparent: true, opacity: 0.42, depthWrite: false }),
      300,
    );
    this.skidMarks.count = 0; this.scene.add(this.skidMarks);
    window.addEventListener('resize', () => this.resize());
  }

  get cockpit() { return this.cameraMode === 2; }
  get cameraName() { return ['CHASE', 'FAR', 'COCKPIT', 'NOSE'][this.cameraMode]; }
  setGraphicsQuality(quality: GraphicsQuality) {
    this.graphicsQuality = quality;
    if (quality === 'auto') {
      this.adaptivePixelRatio = Math.min(devicePixelRatio || 1, 1.05);
      this.adaptiveDetail = 'medium';
    }
    this.applySceneDetail(quality === 'auto' ? this.adaptiveDetail : quality);
    this.applyPixelRatio();
  }
  toggleCamera() { this.cameraMode = (this.cameraMode + 1) % 4; this.camera.fov = this.cameraMode === 2 ? 84 : this.cameraMode === 3 ? 76 : this.cameraMode === 1 ? 62 : 68; this.camera.updateProjectionMatrix(); }
  setStartLights(countdown: number | null) {
    this.startLights.forEach((light, i) => {
      const material = light.material as THREE.MeshBasicMaterial;
      material.color.set(countdown === null ? '#382b27' : countdown <= 0 ? '#50d878' : i < 6 - Math.ceil(countdown) ? '#f23b2f' : '#382b27');
    });
  }
  setGhostPose(pose: { x: number; y: number; z: number; heading: number } | null) {
    if (!pose) { this.ghostCar.visible = false; return; }
    this.ghostCar.visible = true;
    this.ghostCar.position.set(pose.x, pose.y + 0.48, pose.z);
    this.ghostCar.rotation.y = pose.heading;
  }
  render(vehicle: Vehicle, rivals: Vehicle[] = []) {
    const pose = vehicle.pose, position = pose.position;
    const now = performance.now(), frameSeconds = Math.min((now - this.lastTime) / 1000, 0.05);
    if (this.graphicsQuality === 'auto') {
      this.qualityFrameCount++;
      const sampleDuration = now - this.qualitySampleTime;
      if (sampleDuration >= 2500) {
        const fps = this.qualityFrameCount * 1000 / sampleDuration;
        const deviceLimit = Math.min(devicePixelRatio || 1, 1.35);
        if (fps < 43) {
          this.adaptivePixelRatio = Math.max(0.7, this.adaptivePixelRatio - 0.12);
          this.adaptiveDetail = this.adaptiveDetail === 'high' ? 'medium' : 'low';
        } else if (fps > 57) {
          this.adaptivePixelRatio = Math.min(deviceLimit, this.adaptivePixelRatio + 0.06);
          this.adaptiveDetail = this.adaptiveDetail === 'low' ? 'medium' : 'high';
        }
        this.applySceneDetail(this.adaptiveDetail);
        this.applyPixelRatio();
        this.qualitySampleTime = now; this.qualityFrameCount = 0;
      }
    }
    this.carShadow.position.set(position.x, position.y + 0.024, position.z);
    this.car.position.copy(position); this.car.position.y += 0.48; this.car.rotation.y = pose.heading;
    this.car.rotation.z = -vehicle.steering * 0.035;
    this.cockpitInterior.visible = this.cameraMode === 2;
    if (this.steeringWheel) this.steeringWheel.rotation.z = -vehicle.steering * 0.62;
    if (this.driverHelmet) this.driverHelmet.visible = this.cameraMode !== 2;
    if (this.cockpitDisplay && ++this.displayFrame % 8 === 0) this.drawCockpitDisplay(vehicle);
    this.frontWheels.forEach((wheel) => { wheel.rotation.y = vehicle.steering * 0.38; });
    this.tireSpins.forEach(({ group, radius }) => { group.rotation.x -= vehicle.speed * frameSeconds / radius; });
    this.opponentCars.forEach((group, index) => {
      const rival = rivals[index];
      group.visible = Boolean(rival);
      if (!rival) return;
      const rivalPose = rival.pose;
      group.position.copy(rivalPose.position); group.position.y += 0.48; group.rotation.y = rivalPose.heading;
      group.rotation.z = -rival.steering * 0.035;
      this.opponentFrontWheels[index].forEach((wheel) => { wheel.rotation.y = rival.steering * 0.38; });
      this.opponentTires[index].forEach(({ group: tire, radius }) => { tire.rotation.x -= rival.speed * frameSeconds / radius; });
    });
    this.brakeLights.forEach((light) => { (light.material as THREE.MeshStandardMaterial).emissiveIntensity = vehicle.brake || vehicle.handbrake ? 1.8 : 0.08; });
    if (Math.abs(vehicle.lateral) < 7 && Math.abs(vehicle.speed) > 22 && (Math.abs(vehicle.steering) > 0.58 || Math.abs(vehicle.lateralSpeed) > 5)) {
      this.skidTimer += frameSeconds;
      if (this.skidTimer >= 0.085) {
        this.skidTimer = 0;
        const right = pose.right, rear = position.clone().addScaledVector(pose.tangent, -1.75);
        for (const side of [-1, 1]) {
          this.skidDummy.position.copy(rear).addScaledVector(right, side * 0.78);
          this.skidDummy.position.y = 0.025; this.skidDummy.rotation.set(0, pose.heading, 0);
          this.skidDummy.updateMatrix(); this.skidMarks.setMatrixAt(this.skidCursor % 300, this.skidDummy.matrix); this.skidCursor++;
        }
        this.skidMarks.count = Math.min(this.skidCursor, 300); this.skidMarks.instanceMatrix.needsUpdate = true;
      }
    } else this.skidTimer = 0;
    const forward = pose.tangent, mode = this.cameraMode;
    const back = [15, 25, 0.42, -1.8][mode], height = [7.2, 11.5, 1.36, 1.12][mode], ahead = [21, 36, 54, 65][mode];
    const desired = position.clone().addScaledVector(forward, -back).add(new THREE.Vector3(0, height, 0));
    const target = position.clone().addScaledVector(forward, ahead).add(new THREE.Vector3(0, mode > 1 ? 1.25 : 0.9, 0));
    const blend = Math.min(1, Math.max(0.01, frameSeconds * 4.4));
    this.camera.position.lerp(desired, blend); this.focus.lerp(target, blend);
    // Camera.lookAt uses the camera's -Z viewing axis. A plain Object3D helper
    // looks along +Z, which reverses the view and makes the chase cam face back.
    this.camera.lookAt(this.focus);
    this.lastTime = now; this.renderer.render(this.scene, this.camera);
  }

  private applyPixelRatio() {
    const deviceLimit = Math.min(devicePixelRatio || 1, 1.4);
    const ratio = this.graphicsQuality === 'low' ? Math.min(deviceLimit, 0.75)
      : this.graphicsQuality === 'medium' ? Math.min(deviceLimit, 1)
        : this.graphicsQuality === 'high' ? deviceLimit
          : this.adaptivePixelRatio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
  }
  private applySceneDetail(detail: 'low' | 'medium' | 'high') {
    const instanceCount = detail === 'low' ? 72 : detail === 'medium' ? 135 : 180;
    this.vegetationMeshes.forEach((mesh) => { mesh.count = Math.min(instanceCount, mesh.instanceMatrix.count); });
    if (this.rockMesh) this.rockMesh.count = detail === 'low' ? 12 : detail === 'medium' ? 34 : 55;
    this.distancePosts.forEach((post, index) => { post.visible = detail !== 'low' || index % 2 === 0; });
    this.mountains.forEach((mountain, index) => { mountain.visible = detail === 'high' || (detail === 'medium' ? index % 3 !== 0 : index % 2 === 0); });
  }
  private resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.applyPixelRatio(); }
  private makeOpponents() {
    const liveries = ['#4e8fd5', '#e4e1d3', '#52a887', '#b06dc1'];
    for (let i = 0; i < liveries.length; i++) {
      const rival = this.car.clone(true);
      const frontWheels: THREE.Group[] = [], tires: Array<{ group: THREE.Group; radius: number }> = [];
      rival.getObjectByName('cockpit-interior')!.visible = false;
      rival.traverse((object) => {
        if (object instanceof THREE.Group && object.name === 'front-wheel') frontWheels.push(object);
        if (object instanceof THREE.Group && object.name === 'tire-spin') tires.push({ group: object, radius: Number(object.userData.radius) || 0.38 });
        if (!(object instanceof THREE.Mesh)) return;
        const replaceRed = (material: THREE.Material) => {
          const copy = material.clone();
          if (copy instanceof THREE.MeshStandardMaterial && copy.color.r > 0.45 && copy.color.g < 0.35 && copy.color.r > copy.color.g * 1.7) copy.color.set(liveries[i]);
          return copy;
        };
        object.material = Array.isArray(object.material) ? object.material.map(replaceRed) : replaceRed(object.material);
      });
      rival.visible = false; this.opponentCars.push(rival); this.opponentFrontWheels.push(frontWheels); this.opponentTires.push(tires); this.scene.add(rival);
    }
  }
  private addGround() {
    const size = 4200, cells = 72, step = size / cells, positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const color = new THREE.Color();
    for (let z = 0; z <= cells; z++) for (let x = 0; x <= cells; x++) {
      const worldX = -size / 2 + x * step, worldZ = -size / 2 + z * step;
      const height = getTerrainHeight(worldX, worldZ);
      positions.push(worldX, height, worldZ);
      const variation = Math.sin(x * 0.71 + z * 1.17) * 0.018;
      color.setHSL(0.225 + variation, 0.34, Math.min(0.43, 0.30 + Math.max(0, height) * 0.0009 + variation));
      colors.push(color.r, color.g, color.b);
      if (x < cells && z < cells) {
        const a = z * (cells + 1) + x, b = a + cells + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const terrainGeometry = new THREE.BufferGeometry();
    terrainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    terrainGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrainGeometry.setIndex(indices); terrainGeometry.computeVertexNormals();
    this.scene.add(new THREE.Mesh(terrainGeometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ color: '#657e4a' }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.36; this.scene.add(ground);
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
    makeRibbon(8.0, -0.05, shoulder); makeRibbon(6.6, 0.015, asphalt);
    makeRibbon(0.12, 0.03, cream, -6.48); makeRibbon(0.12, 0.03, cream, 6.48);
    const curbSegments = 800, curbLength = trackLength / curbSegments * 1.04;
    const redCurbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.14, curbLength), red, curbSegments);
    const creamCurbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.14, curbLength), cream, curbSegments);
    const curbDummy = new THREE.Object3D(); let redCount = 0, creamCount = 0;
    for (let i = 0; i < curbSegments; i++) {
      const t = i / curbSegments, center = trackCurve.getPointAt(t), tangent = trackCurve.getTangentAt(t).normalize();
      const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      for (const side of [-1, 1]) {
        curbDummy.position.copy(center).addScaledVector(right, side * 6.82); curbDummy.position.y = 0.1;
        curbDummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0); curbDummy.scale.set(1, 1, 1); curbDummy.updateMatrix();
        if (i % 2 === 0) redCurbs.setMatrixAt(redCount++, curbDummy.matrix);
        else creamCurbs.setMatrixAt(creamCount++, curbDummy.matrix);
      }
    }
    redCurbs.count = redCount; creamCurbs.count = creamCount;
    redCurbs.instanceMatrix.needsUpdate = true; creamCurbs.instanceMatrix.needsUpdate = true;
    this.scene.add(redCurbs, creamCurbs);
    const start = trackCurve.getPointAt(0), startTan = trackCurve.getTangentAt(0).normalize();
    const pitPose = getTrackPose(-30, -12);
    const pit = new THREE.Mesh(new THREE.BoxGeometry(9, 0.12, 58), new THREE.MeshLambertMaterial({ color: '#c5bfa9' }));
    pit.position.copy(pitPose.position); pit.position.y = 0.05; pit.rotation.y = pitPose.heading; this.scene.add(pit);
    const pitBox = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.045, 8), new THREE.MeshBasicMaterial({ color: '#edbf42' }));
    pitBox.position.copy(pitPose.position); pitBox.position.y = 0.13; pitBox.rotation.y = pitPose.heading; this.scene.add(pitBox);
    const line = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.035, 0.45), new THREE.MeshBasicMaterial({ color: '#f4f1e6' })); line.position.copy(start); line.position.y = 0.06; line.rotation.y = Math.atan2(startTan.x, startTan.z); this.scene.add(line);
    const gantry = new THREE.Group();
    const structure = new THREE.MeshStandardMaterial({ color: '#202622', roughness: 0.82, flatShading: true });
    for (const side of [-1, 1]) { const column = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7, 0.55), structure); column.position.set(side * 7.2, 3.35, 0); gantry.add(column); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.72, 0.72), structure); beam.position.y = 6.75; gantry.add(beam);
    const signCanvas = document.createElement('canvas'); signCanvas.width = 768; signCanvas.height = 96;
    const context = signCanvas.getContext('2d');
    if (context) {
      context.fillStyle = '#17201c'; context.fillRect(0, 0, signCanvas.width, signCanvas.height);
      context.fillStyle = '#edbf42'; context.fillRect(0, 0, signCanvas.width, 7);
      context.font = '800 48px Arial'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = '#f6f1df';
      context.fillText(`PROJECT APEX   •   ${trackName.replace('*', '')}`, signCanvas.width / 2, 54);
    }
    const signTexture = new THREE.CanvasTexture(signCanvas); signTexture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 0.55), new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide }));
    sign.position.set(0, 5.6, 0.38); gantry.add(sign);
    for (let i = 0; i < 5; i++) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: '#382b27' })); lamp.position.set((i - 2) * 0.65, 6.72, 0.5); gantry.add(lamp); this.startLights.push(lamp); }
    gantry.position.set(start.x, getTerrainHeight(start.x, start.z), start.z); gantry.rotation.y = Math.atan2(startTan.x, startTan.z); this.scene.add(gantry);
  }
  private addScenery() {
    const group = new THREE.Group(), trunk = new THREE.CylinderGeometry(0.25, 0.38, 3, 5), crown = new THREE.ConeGeometry(2.2, 5.4, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#685b3e' });
    const trunks = new THREE.InstancedMesh(trunk, trunkMat, 180), crowns = new THREE.InstancedMesh(crown, new THREE.MeshLambertMaterial({ color: '#4f8050' }), 180);
    const crownColors = ['#3d7049', '#4f8050', '#668b4d'].map(color => new THREE.Color(color));
    const dummy = new THREE.Object3D(); let count = 0;
    for (let i = 0; i < 180; i++) {
      const t = ((i * 37) % 180) / 180, center = trackCurve.getPointAt(t), tangent = trackCurve.getTangentAt(t).normalize(), right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      const side = i % 2 ? 1 : -1, offset = 24 + ((i * 17) % 92), x = center.x + right.x * side * offset, z = center.z + right.z * side * offset;
      const scale = 0.7 + (i % 6) * 0.16;
      const floor = getTerrainHeight(x, z);
      dummy.position.set(x, floor + 1.5 * scale, z); dummy.scale.setScalar(scale); dummy.rotation.y = i * 0.7; dummy.updateMatrix(); trunks.setMatrixAt(count, dummy.matrix);
      dummy.position.y = floor + 5 * scale; dummy.updateMatrix(); crowns.setMatrixAt(count, dummy.matrix); crowns.setColorAt(count, crownColors[i % crownColors.length]); count++;
    }
    trunks.count = count; crowns.count = count; this.vegetationMeshes.push(trunks, crowns); group.add(trunks, crowns);
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#a69b77' }), 55);
    for (let i = 0; i < 55; i++) { const t = i / 55, center = trackCurve.getPointAt(t), tangent = trackCurve.getTangentAt(t).normalize(), right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize(), side = i % 2 ? 1 : -1, x = center.x + right.x * side * (18 + i % 4 * 3), z = center.z + right.z * side * (18 + i % 4 * 3); dummy.position.set(x, getTerrainHeight(x, z) + 0.3, z); dummy.scale.set(1.3 + i % 3, 0.45 + i % 4 * 0.14, 0.8 + i % 5 * 0.2); dummy.rotation.set(0, i * 2.4, 0); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix); }
    this.rockMesh = rocks; group.add(rocks);
    for (let i = 0; i < 19; i++) { const side = i % 2 ? 1 : -1, p = trackCurve.getPointAt(i / 19), tan = trackCurve.getTangentAt(i / 19).normalize(), right = new THREE.Vector3(tan.z, 0, -tan.x).normalize(); const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.3, 0.35), new THREE.MeshLambertMaterial({ color: '#d4d0bb' })); post.position.copy(p).addScaledVector(right, 14 * side); post.position.y = getTerrainHeight(post.position.x, post.position.z) + 1.15; group.add(post); this.distancePosts.push(post); }
    this.scene.add(group); this.addMountains();
  }
  private addMountains() {
    const geo = new THREE.IcosahedronGeometry(1, 1), mats = ['#84957b', '#92a184', '#74866e'].map(color => new THREE.MeshLambertMaterial({ color, flatShading: true }));
    for (let i = 0; i < 34; i++) { const a = i * 2 * Math.PI / 34, r = 1250 + i % 4 * 135, x = Math.cos(a) * r, z = Math.sin(a) * r, mountain = new THREE.Mesh(geo, mats[i % mats.length]); mountain.position.set(x, getTerrainHeight(x, z) + 95 + i % 7 * 19, z); mountain.scale.set(95 + i % 5 * 24, 115 + i % 7 * 22, 75 + i % 4 * 18); this.mountains.push(mountain); this.scene.add(mountain); }
  }
  private makeCar() {
    const red = new THREE.MeshStandardMaterial({ color: '#d83d32', roughness: 0.66, flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: '#171b1b', roughness: 0.92, flatShading: true }), carbon = new THREE.MeshStandardMaterial({ color: '#303635', roughness: 0.95, flatShading: true }), gold = new THREE.MeshStandardMaterial({ color: '#e2bc48', roughness: 0.72, metalness: 0.28 }), white = new THREE.MeshStandardMaterial({ color: '#f0ead8', roughness: 0.7 });
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.car.add(m); return m; };
    const strut = (a: THREE.Vector3, b: THREE.Vector3, radius = 0.035) => { const d = b.clone().sub(a), rod = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius, d.length(), 5), carbon); rod.position.copy(a).add(b).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); this.car.add(rod); };
    // Low floor and narrow center spine give the body real open-wheel proportions.
    mesh(new THREE.BoxGeometry(1.55, 0.16, 3.9), carbon, 0, -0.16, -0.05);
    mesh(new THREE.BoxGeometry(0.72, 0.34, 2.45), red, 0, 0.02, -0.05);
    const nose = mesh(new THREE.ConeGeometry(0.38, 2.3, 5), red, 0, 0.02, 2.25); nose.rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.72, 0.11, 0.92), red, 0, -0.015, 3.38);
    // Sculpted sidepods sit between the exposed front and rear wheels.
    for (const side of [-1, 1]) {
      const pod = mesh(new THREE.BoxGeometry(0.78, 0.46, 1.55), red, side * 0.93, -0.01, -0.23); pod.rotation.y = side * -0.04;
      mesh(new THREE.BoxGeometry(0.17, 0.3, 0.74), dark, side * 1.25, -0.005, -0.31);
      mesh(new THREE.BoxGeometry(0.16, 0.17, 0.8), white, side * 1.02, 0.234, -0.29);
    }
    mesh(new THREE.BoxGeometry(0.46, 0.29, 0.73), dark, 0, 0.22, -0.35); // cockpit tub
    this.driverHelmet = mesh(new THREE.SphereGeometry(0.19, 7, 5), gold, 0, 0.47, -0.28); // helmet
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 5, 12, Math.PI), carbon); halo.position.set(0, 0.52, -0.25); halo.rotation.z = Math.PI; this.car.add(halo);
    // A small driver eye box adds a wheel, dash and live instruments to cockpit view.
    this.cockpitInterior.name = 'cockpit-interior';
    this.cockpitInterior.visible = false;
    const rubber = new THREE.MeshStandardMaterial({ color: '#111615', roughness: 0.92, side: THREE.DoubleSide });
    const carbonBlack = new THREE.MeshStandardMaterial({ color: '#242a28', roughness: 0.86, flatShading: true });
    const dashboard = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.23, 0.43), carbonBlack);
    dashboard.position.set(0, 0.42, 0.39); this.cockpitInterior.add(dashboard);
    const wheel = new THREE.Group(); wheel.name = 'steering-wheel'; wheel.position.set(0, 0.67, 0.11); this.cockpitInterior.add(wheel);
    this.steeringWheel = wheel;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 5, 16), rubber); wheel.add(rim);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.045), carbonBlack); wheel.add(crossbar);
    const lowerSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.19, 0.045), carbonBlack); lowerSpoke.position.y = -0.075; wheel.add(lowerSpoke);
    const thumbL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.07), new THREE.MeshStandardMaterial({ color: '#db3930', flatShading: true })); thumbL.position.set(-0.17, 0.02, 0.025); wheel.add(thumbL);
    const thumbR = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.07), new THREE.MeshStandardMaterial({ color: '#e4bc42', flatShading: true })); thumbR.position.set(0.17, 0.02, 0.025); wheel.add(thumbR);
    const displayCanvas = document.createElement('canvas'); displayCanvas.width = 320; displayCanvas.height = 160;
    const displayContext = displayCanvas.getContext('2d');
    if (displayContext) {
      displayContext.fillStyle = '#101815'; displayContext.fillRect(0, 0, 320, 160);
      const displayTexture = new THREE.CanvasTexture(displayCanvas); displayTexture.colorSpace = THREE.SRGBColorSpace;
      const display = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.18), new THREE.MeshBasicMaterial({ map: displayTexture, side: THREE.DoubleSide })); display.position.set(0, 0.45, 0.615); display.rotation.y = Math.PI; this.cockpitInterior.add(display);
      this.cockpitDisplay = { canvas: displayCanvas, texture: displayTexture, context: displayContext };
    }
    for (let i = 0; i < 4; i++) { const button = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), new THREE.MeshBasicMaterial({ color: ['#db493a', '#56c5b2', '#e5bc45', '#7598dd'][i] })); button.position.set((i - 1.5) * 0.11, 0.34, 0.63); this.cockpitInterior.add(button); }
    this.car.add(this.cockpitInterior);
    this.drawCockpitDisplay({ speed: 0, gear: 1, rpm: 1_050 });
    // Slim front and rear wings, with endplates and a raised rear element.
    mesh(new THREE.BoxGeometry(2.08, 0.1, 0.4), carbon, 0, 0.05, 3.55);
    mesh(new THREE.BoxGeometry(1.84, 0.1, 0.34), red, 0, 0.17, 3.49);
    mesh(new THREE.BoxGeometry(1.92, 0.11, 0.4), carbon, 0, 0.34, -2.12);
    mesh(new THREE.BoxGeometry(1.8, 0.1, 0.33), red, 0, 0.94, -2.08);
    const brakeMaterial = new THREE.MeshStandardMaterial({ color: '#7c211b', emissive: '#ff3020', emissiveIntensity: 0.08 });
    for (const side of [-1, 1]) this.brakeLights.push(mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), brakeMaterial, side * 0.48, 0.18, -1.98));
    for (const side of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.08, 0.48, 0.42), carbon, side * 0.97, 0.29, 3.54);
      mesh(new THREE.BoxGeometry(0.08, 0.72, 0.38), red, side * 0.91, 0.62, -2.08);
    }
    for (const x of [-0.96, 0.96]) for (const z of [-1.45, 1.48]) {
      const rear = z < 0, radius = rear ? 0.4 : 0.36, tireWidth = rear ? 0.36 : 0.29;
      const wheelMount = new THREE.Group(); wheelMount.name = rear ? 'rear-wheel' : 'front-wheel'; wheelMount.position.set(x, -0.02, z); this.car.add(wheelMount);
      const spin = new THREE.Group(); spin.name = 'tire-spin'; spin.userData.radius = radius; wheelMount.add(spin); this.tireSpins.push({ group: spin, radius });
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tireWidth, 10), dark); wheel.rotation.z = Math.PI / 2; spin.add(wheel);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, tireWidth + 0.012, 8), gold); rim.rotation.z = Math.PI / 2; spin.add(rim);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, tireWidth + 0.025, 6), carbon); hub.rotation.z = Math.PI / 2; spin.add(hub);
      if (!rear) this.frontWheels.push(wheelMount);
      const attach = new THREE.Vector3(x * 0.45, 0.02, z + (rear ? 0.05 : -0.05)), axle = new THREE.Vector3(x * 0.92, -0.02, z);
      strut(attach, axle); strut(new THREE.Vector3(x * 0.42, -0.12, z - 0.22), axle);
    }
  }

  private drawCockpitDisplay(vehicle: Pick<Vehicle, 'speed' | 'gear' | 'rpm'>) {
    const display = this.cockpitDisplay;
    if (!display) return;
    const { canvas, context, texture } = display;
    context.fillStyle = '#101815'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#6cae91'; context.font = '700 17px monospace'; context.fillText(`APX 26  ·  ${trackName.replace('*', '')}`, 16, 24);
    context.fillStyle = '#f4f0df'; context.font = '700 59px monospace'; context.fillText(String(Math.round(Math.abs(vehicle.speed) * 3.6)).padStart(3, '0'), 17, 91);
    context.fillStyle = '#edc24b'; context.font = '700 22px monospace'; context.fillText(`GEAR ${vehicle.gear}`, 20, 126);
    context.fillStyle = '#d77a59'; context.fillText(`${Math.round(vehicle.rpm / 100) / 10}k RPM`, 170, 126);
    context.fillStyle = '#d9f2df'; context.font = '13px monospace'; context.fillText('km/h', 215, 91);
    context.fillStyle = '#738077'; context.fillRect(16, 139, 288, 7);
    context.fillStyle = '#edc24b'; context.fillRect(16, 139, 288 * Math.min(vehicle.rpm / 12_500, 1), 7);
    texture.needsUpdate = true;
  }
}

