import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COURSE_THEMES, CourseTheme, buildThemeVectors } from './themes';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

export interface BoostPad {
  distance: number;
  laneOffset: number;
  width: number;
  cooldown: number;
}

export const TRACK_WIDTH = 14.4;
export const LANE_OFFSET = 3.5; // 2-choice lanes: Left = -3.5, Right = +3.5

function makeBoostPadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(34, 238, 255, 0.22)');
  grad.addColorStop(0.5, 'rgba(255, 212, 38, 0.48)');
  grad.addColorStop(1, 'rgba(34, 238, 255, 0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(16, 0, 224, 512);

  for (let i = 0; i < 3; i++) {
    const cy = 110 + i * 150;
    ctx.beginPath();
    ctx.moveTo(42, cy + 52);
    ctx.lineTo(128, cy - 36);
    ctx.lineTo(214, cy + 52);
    ctx.lineTo(214, cy + 92);
    ctx.lineTo(128, cy + 4);
    ctx.lineTo(42, cy + 92);
    ctx.closePath();
    ctx.fillStyle = i === 1 ? '#ffd426' : '#32f0ff';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeStartBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const sq = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#111827' : '#ffffff';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  ctx.fillStyle = 'rgba(255, 212, 38, 0.95)';
  ctx.fillRect(110, 26, 292, 76);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 6;
  ctx.strokeRect(110, 26, 292, 76);
  ctx.fillStyle = '#111827';
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START / GOAL', 256, 65);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeThemedGroundTexture(themeId: CourseTheme['id']): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  if (themeId === 'neon_city') {
    ctx.fillStyle = '#11162c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.34)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.strokeStyle = 'rgba(255, 46, 245, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
  } else if (themeId === 'canyon') {
    ctx.fillStyle = '#d87a45';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#c96834';
    for (let i = 0; i < 18; i++) {
      ctx.fillRect(0, i * 16, 256, 6);
    }
    ctx.fillStyle = 'rgba(255, 214, 150, 0.25)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      ctx.fillRect(x, y, 8, 4);
    }
  } else if (themeId === 'alpine') {
    ctx.fillStyle = '#ebf5ff';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#d7ebff';
    for (let i = 0; i < 36; i++) {
      const x = (i * 61) % 256;
      const y = (i * 83) % 256;
      ctx.beginPath();
      ctx.arc(x, y, 10 + (i % 7) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Beach golden sand
    ctx.fillStyle = '#f5d68a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ebca78';
    for (let i = 0; i < 48; i++) {
      const x = (i * 47) % 256;
      const y = (i * 71) % 256;
      ctx.fillRect(x, y, 10, 4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(72, 72);
  tex.anisotropy = 4;
  return tex;
}

function makeBuildingWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141a38';
  ctx.fillRect(0, 0, 128, 256);
  const colors = ['#00f5ff', '#ff2ef5', '#ffe14d', '#58b4ff'];
  for (let y = 10; y < 246; y += 22) {
    for (let x = 10; x < 118; x += 22) {
      if ((x * 7 + y * 13) % 5 !== 0) {
        ctx.fillStyle = colors[(x + y) % colors.length];
        ctx.fillRect(x, y, 12, 12);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class RaceTrack {
  readonly group = new THREE.Group();
  private courseGroup = new THREE.Group();

  curve: THREE.CatmullRomCurve3;
  length: number;
  currentTheme: CourseTheme = COURSE_THEMES[0];
  readonly boostPads: BoostPad[] = [];

  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private boostPadMeshes: THREE.Mesh[] = [];
  private disposableTextures: THREE.Texture[] = [];

  // Shared loaded assets
  private roadTex!: THREE.Texture;
  private grassTex!: THREE.Texture;
  private boostPadTex!: THREE.CanvasTexture;
  private startBannerTex!: THREE.CanvasTexture;
  private buildingWindowTex!: THREE.CanvasTexture;
  private treeProto!: THREE.Object3D;
  private standProto!: THREE.Object3D;

  constructor() {
    this.group.add(this.courseGroup);
    this.curve = new THREE.CatmullRomCurve3(buildThemeVectors(this.currentTheme), true, 'catmullrom', 0.45);
    this.length = this.curve.getLength();
  }

  async init(loader: GLTFLoader, texLoader: THREE.TextureLoader): Promise<void> {
    const [roadTex, grassTex, treeGltf, standGltf] = await Promise.all([
      texLoader.loadAsync('assets/textures/road_asphalt.png'),
      texLoader.loadAsync('assets/textures/grass_terrain.png'),
      loader.loadAsync('assets/models/scenery_tree.glb'),
      loader.loadAsync('assets/models/scenery_grandstand.glb'),
    ]);

    roadTex.colorSpace = THREE.SRGBColorSpace;
    roadTex.wrapS = THREE.ClampToEdgeWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = 8;

    grassTex.colorSpace = THREE.SRGBColorSpace;
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(76, 76);
    grassTex.anisotropy = 4;

    this.roadTex = roadTex;
    this.grassTex = grassTex;
    this.boostPadTex = makeBoostPadTexture();
    this.startBannerTex = makeStartBannerTexture();
    this.buildingWindowTex = makeBuildingWindowTexture();

    this.treeProto = this.prepProto(treeGltf.scene, 1.35);
    this.standProto = this.prepProto(standGltf.scene, 1.05);

    this.buildCourse(COURSE_THEMES[0]);
  }

  private prepProto(obj: THREE.Object3D, scale: number): THREE.Object3D {
    obj.scale.setScalar(scale);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    obj.position.y -= box.min.y;
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return obj;
  }

  private clearCourse(): void {
    const sharedTex = new Set<THREE.Texture>([
      this.roadTex,
      this.grassTex,
      this.boostPadTex,
      this.startBannerTex,
      this.buildingWindowTex,
    ]);
    for (const tex of this.disposableTextures) {
      if (!sharedTex.has(tex)) tex.dispose();
    }
    this.disposableTextures = [];

    this.courseGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m.userData.keepSharedGeometry !== true && m.geometry) {
          m.geometry.dispose();
        }
        if (m.userData.keepSharedMaterial !== true && m.material) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) mat.dispose();
        }
      }
    });
    this.courseGroup.clear();
    this.boostPads.length = 0;
    this.boostPadMeshes.length = 0;
  }

  buildCourse(theme: CourseTheme): void {
    this.clearCourse();
    this.currentTheme = theme;
    this.curve = new THREE.CatmullRomCurve3(buildThemeVectors(theme), true, 'catmullrom', 0.45);
    this.length = this.curve.getLength();

    this.buildGround(theme);
    this.buildRoadRibbon(theme);
    this.buildStartFinishArch(theme);
    this.buildBoostPads(theme);
    this.buildScenery(theme);
    this.buildSkyDecor(theme);
  }

  sample(distance: number): TrackSample {
    const wrapped = ((distance % this.length) + this.length) % this.length;
    const u = wrapped / this.length;
    const position = this.curve.getPointAt(u);
    const tangent = this.curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, this.upVec).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    return { position, tangent, right, up };
  }

  updateDecor(timeSec: number): void {
    const pulse = 0.72 + Math.sin(timeSec * 7.0) * 0.24;
    for (const mesh of this.boostPadMeshes) {
      (mesh.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
  }

  private buildGround(theme: CourseTheme): void {
    const geo = new THREE.PlaneGeometry(1600, 1600);
    geo.rotateX(-Math.PI / 2);

    let mapTex: THREE.Texture;
    if (theme.useGrassTexture) {
      mapTex = this.grassTex;
    } else {
      mapTex = makeThemedGroundTexture(theme.id);
      this.disposableTextures.push(mapTex);
    }

    const mat = new THREE.MeshStandardMaterial({
      map: mapTex,
      color: theme.useGrassTexture ? theme.groundColor : 0xffffff,
      roughness: theme.id === 'alpine' ? 0.55 : theme.id === 'neon_city' ? 0.4 : 0.92,
      metalness: theme.id === 'neon_city' ? 0.25 : 0.0,
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.position.set(100, -0.1, 45);
    ground.receiveShadow = true;
    this.courseGroup.add(ground);

    // Sparkling turquoise ocean border for coastal beach theme
    if (theme.id === 'beach') {
      const seaGeo = new THREE.RingGeometry(245, 850, 48);
      seaGeo.rotateX(-Math.PI / 2);
      const seaMat = new THREE.MeshStandardMaterial({
        color: 0x00b4d8,
        roughness: 0.22,
        metalness: 0.15,
      });
      const sea = new THREE.Mesh(seaGeo, seaMat);
      sea.position.set(100, -0.02, 45);
      this.courseGroup.add(sea);
    }
  }

  private buildRoadRibbon(theme: CourseTheme): void {
    const segments = 420;
    const halfW = TRACK_WIDTH * 0.5;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const repeatPerMeter = 1 / 12;

    for (let i = 0; i <= segments; i++) {
      const dist = (i / segments) * this.length;
      const s = this.sample(dist);
      const leftPt = s.position.clone().addScaledVector(s.right, -halfW);
      const rightPt = s.position.clone().addScaledVector(s.right, halfW);
      const v = dist * repeatPerMeter;

      positions.push(leftPt.x, leftPt.y, leftPt.z);
      positions.push(rightPt.x, rightPt.y, rightPt.z);
      normals.push(s.up.x, s.up.y, s.up.z, s.up.x, s.up.y, s.up.z);
      uvs.push(0, v, 1, v);

      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    const mat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      color: theme.roadTint,
      roughness: theme.id === 'neon_city' ? 0.55 : 0.78,
      metalness: theme.id === 'neon_city' ? 0.18 : 0.04,
      side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(geo, mat);
    roadMesh.receiveShadow = true;
    this.courseGroup.add(roadMesh);

    // Roadside guard posts (extra dense for thrilling speed sensation!)
    const postGeo = new THREE.CylinderGeometry(0.16, 0.18, theme.postEmissive ? 1.45 : 1.05, 8);
    const matA = theme.postEmissive
      ? new THREE.MeshBasicMaterial({ color: theme.postColorA })
      : new THREE.MeshStandardMaterial({ color: theme.postColorA, roughness: 0.4 });
    const matB = theme.postEmissive
      ? new THREE.MeshBasicMaterial({ color: theme.postColorB })
      : new THREE.MeshStandardMaterial({ color: theme.postColorB, roughness: 0.4 });

    const postCount = 140;
    const meshA = new THREE.InstancedMesh(postGeo, matA, postCount);
    const meshB = new THREE.InstancedMesh(postGeo, matB, postCount);
    const dummy = new THREE.Object3D();
    let idxA = 0;
    let idxB = 0;

    for (let i = 0; i < postCount; i++) {
      const dist = (i / postCount) * this.length;
      const s = this.sample(dist);
      for (const side of [-1, 1]) {
        const p = s.position.clone().addScaledVector(s.right, side * (halfW + 0.95));
        dummy.position.set(p.x, p.y + (theme.postEmissive ? 0.7 : 0.5), p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        if ((i + (side > 0 ? 1 : 0)) % 2 === 0 && idxA < postCount) {
          meshA.setMatrixAt(idxA++, dummy.matrix);
        } else if (idxB < postCount) {
          meshB.setMatrixAt(idxB++, dummy.matrix);
        }
      }
    }
    meshA.count = idxA;
    meshB.count = idxB;
    meshA.castShadow = !theme.postEmissive;
    meshB.castShadow = !theme.postEmissive;
    this.courseGroup.add(meshA, meshB);
  }

  private buildBoostPads(theme: CourseTheme): void {
    const padGeo = new THREE.PlaneGeometry(3.8, 9.0);
    padGeo.rotateX(-Math.PI / 2);

    for (const spec of theme.boostPads) {
      const dist = spec.frac * this.length;
      const s = this.sample(dist);
      const mat = new THREE.MeshBasicMaterial({
        map: this.boostPadTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(padGeo, mat);
      const pos = s.position.clone().addScaledVector(s.right, spec.laneOffset);
      mesh.position.set(pos.x, pos.y + 0.09, pos.z);
      const lookTarget = pos.clone().add(s.tangent);
      mesh.lookAt(lookTarget);
      this.courseGroup.add(mesh);
      this.boostPadMeshes.push(mesh);
      this.boostPads.push({
        distance: dist,
        laneOffset: spec.laneOffset,
        width: 2.7,
        cooldown: 0,
      });
    }
  }

  private buildStartFinishArch(theme: CourseTheme): void {
    const s = this.sample(0);
    const archGroup = new THREE.Group();
    archGroup.position.copy(s.position);
    const lookTarget = s.position.clone().add(s.tangent);
    archGroup.lookAt(lookTarget);

    const pillarMat = theme.postEmissive
      ? new THREE.MeshBasicMaterial({ color: theme.archPillarColor })
      : new THREE.MeshStandardMaterial({ color: theme.archPillarColor, roughness: 0.35, metalness: 0.25 });
    const pillarGeo = new THREE.BoxGeometry(0.9, 8.2, 0.9);
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-TRACK_WIDTH * 0.5 - 0.6, 4.1, 0);
    leftP.castShadow = true;
    const rightP = leftP.clone();
    rightP.position.x = TRACK_WIDTH * 0.5 + 0.6;
    archGroup.add(leftP, rightP);

    const bannerGeo = new THREE.BoxGeometry(TRACK_WIDTH + 2.2, 2.1, 0.7);
    const bannerMat = new THREE.MeshStandardMaterial({ map: this.startBannerTex, roughness: 0.4 });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 7.6, 0);
    banner.castShadow = true;
    archGroup.add(banner);

    this.courseGroup.add(archGroup);
  }

  private cloneShared(proto: THREE.Object3D): THREE.Object3D {
    const clone = proto.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.keepSharedGeometry = true;
        child.userData.keepSharedMaterial = true;
      }
    });
    return clone;
  }

  private buildScenery(theme: CourseTheme): void {
    // Place grandstands near start/finish and key curves
    const standSpots: { frac: number; side: number }[] = [
      { frac: 0.02, side: -1 },
      { frac: 0.02, side: 1 },
      { frac: 0.36, side: 1 },
      { frac: 0.64, side: -1 },
    ];
    for (const spot of standSpots) {
      const s = this.sample(spot.frac * this.length);
      const stand = this.cloneShared(this.standProto);
      const pos = s.position.clone().addScaledVector(s.right, spot.side * (TRACK_WIDTH * 0.5 + 11.5));
      stand.position.set(pos.x, Math.max(0, pos.y - 0.1), pos.z);
      stand.lookAt(s.position.x, stand.position.y, s.position.z);
      this.courseGroup.add(stand);
    }

    if (theme.id === 'grassland') {
      this.buildGrasslandTrees();
    } else if (theme.id === 'canyon') {
      this.buildCanyonProps();
    } else if (theme.id === 'neon_city') {
      this.buildNeonCityProps();
    } else if (theme.id === 'alpine') {
      this.buildAlpineProps();
    } else if (theme.id === 'beach') {
      this.buildBeachProps();
    }
  }

  private buildGrasslandTrees(): void {
    const count = 64;
    for (let i = 0; i < count; i++) {
      const dist = (i / count) * this.length;
      if (dist < 24 || dist > this.length - 20) continue;
      const s = this.sample(dist);
      const side = i % 2 === 0 ? 1 : -1;
      const offset = TRACK_WIDTH * 0.5 + 8.5 + ((i * 7) % 16);
      const pos = s.position.clone().addScaledVector(s.right, side * offset);
      const tree = this.cloneShared(this.treeProto);
      const scaleJitter = 0.85 + ((i * 13) % 5) * 0.12;
      tree.scale.multiplyScalar(scaleJitter);
      tree.position.set(pos.x, Math.max(-0.08, pos.y - 0.2), pos.z);
      tree.rotation.y = (i * 1.37) % (Math.PI * 2);
      this.courseGroup.add(tree);
    }
  }

  private buildCanyonProps(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xb84a27, roughness: 0.9 });
    const rockTopMat = new THREE.MeshStandardMaterial({ color: 0xd96b38, roughness: 0.85 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x2f8f46, roughness: 0.75 });

    // Stylized red-rock mesas & cacti along track edges
    const count = 48;
    for (let i = 0; i < count; i++) {
      const dist = (i / count) * this.length;
      if (dist < 22 || dist > this.length - 20) continue;
      const s = this.sample(dist);
      const side = i % 2 === 0 ? 1 : -1;
      const isMesa = i % 3 === 0;
      const offset = TRACK_WIDTH * 0.5 + (isMesa ? 18 + (i % 4) * 7 : 8 + (i % 5) * 3);
      const pos = s.position.clone().addScaledVector(s.right, side * offset);

      if (isMesa) {
        const h = 10 + (i % 5) * 4.5;
        const rBot = 6 + (i % 4) * 2.2;
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.65, rBot, h, 7), rockMat);
        mesa.position.set(pos.x, h * 0.5 - 0.3, pos.z);
        mesa.rotation.y = i * 0.7;
        mesa.castShadow = true;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 0.68, rBot * 0.68, 1.2, 7), rockTopMat);
        cap.position.set(pos.x, h - 0.3, pos.z);
        cap.rotation.y = i * 0.7;
        this.courseGroup.add(mesa, cap);
      } else {
        const grp = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 3.8, 7), cactusMat);
        trunk.position.y = 1.9;
        const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.5, 6), cactusMat);
        armL.position.set(-0.65, 2.2, 0);
        armL.rotation.z = 0.55;
        const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.3, 6), cactusMat);
        armR.position.set(0.65, 2.6, 0);
        armR.rotation.z = -0.55;
        grp.add(trunk, armL, armR);
        grp.position.set(pos.x, Math.max(-0.1, pos.y - 0.1), pos.z);
        grp.rotation.y = i * 1.1;
        this.courseGroup.add(grp);
      }
    }
  }

  private buildNeonCityProps(): void {
    const bldgMat = new THREE.MeshStandardMaterial({
      map: this.buildingWindowTex,
      emissive: new THREE.Color(0x22306b),
      emissiveMap: this.buildingWindowTex,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.4,
    });
    const cyanTrim = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const magentaTrim = new THREE.MeshBasicMaterial({ color: 0xff2ef5 });

    const count = 46;
    for (let i = 0; i < count; i++) {
      const dist = (i / count) * this.length;
      if (dist < 22 || dist > this.length - 20) continue;
      const s = this.sample(dist);
      const side = i % 2 === 0 ? 1 : -1;
      const w = 7 + (i % 4) * 2.5;
      const d = 7 + ((i + 2) % 3) * 2.5;
      const h = 16 + (i % 6) * 8;
      const offset = TRACK_WIDTH * 0.5 + 15 + (i % 3) * 6;
      const pos = s.position.clone().addScaledVector(s.right, side * offset);

      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bldgMat);
      tower.position.set(pos.x, h * 0.5 - 0.2, pos.z);
      tower.lookAt(s.position.x, h * 0.5 - 0.2, s.position.z);
      this.courseGroup.add(tower);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.4, 0.65, d + 0.4),
        i % 2 === 0 ? cyanTrim : magentaTrim
      );
      trim.position.set(pos.x, h - 0.2, pos.z);
      trim.rotation.copy(tower.rotation);
      this.courseGroup.add(trim);
    }
  }

  private buildAlpineProps(): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const mountainMat = new THREE.MeshStandardMaterial({ color: 0x7aa3cc, roughness: 0.85 });

    // Frosty pines along track
    const count = 54;
    for (let i = 0; i < count; i++) {
      const dist = (i / count) * this.length;
      if (dist < 22 || dist > this.length - 20) continue;
      const s = this.sample(dist);
      const side = i % 2 === 0 ? 1 : -1;
      const offset = TRACK_WIDTH * 0.5 + 8.5 + ((i * 7) % 14);
      const pos = s.position.clone().addScaledVector(s.right, side * offset);
      const tree = this.cloneShared(this.treeProto);
      const sc = 0.85 + ((i * 11) % 5) * 0.12;
      tree.scale.multiplyScalar(sc);
      tree.position.set(pos.x, Math.max(-0.08, pos.y - 0.2), pos.z);
      tree.rotation.y = (i * 1.37) % (Math.PI * 2);
      this.courseGroup.add(tree);

      // Snow cap perched on top of each pine
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.4 * sc, 2.2 * sc, 7), snowMat);
      cap.position.set(pos.x, Math.max(0, pos.y) + 5.8 * sc, pos.z);
      this.courseGroup.add(cap);
    }

    // Distant snowy alpine mountain peaks
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const rad = 265 + (i % 3) * 35;
      const h = 48 + (i % 4) * 18;
      const baseR = 32 + (i % 3) * 10;
      const mx = 100 + Math.cos(angle) * rad;
      const mz = 45 + Math.sin(angle) * rad;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(baseR, h, 6), mountainMat);
      peak.position.set(mx, h * 0.5 - 1, mz);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(baseR * 0.46, h * 0.44, 6), snowMat);
      snowCap.position.set(mx, h * 0.80 - 0.6, mz);
      this.courseGroup.add(peak, snowCap);
    }
  }

  private buildBeachProps(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xa66e38, roughness: 0.85 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x2ec44d, roughness: 0.65 });
    const umbrellaColors = [0xff4d6d, 0xffd166, 0x06d6a0, 0x118ab2];

    const count = 52;
    for (let i = 0; i < count; i++) {
      const dist = (i / count) * this.length;
      if (dist < 22 || dist > this.length - 20) continue;
      const s = this.sample(dist);
      const side = i % 2 === 0 ? 1 : -1;
      const offset = TRACK_WIDTH * 0.5 + 8.5 + ((i * 9) % 14);
      const pos = s.position.clone().addScaledVector(s.right, side * offset);

      if (i % 4 === 0) {
        // Beach umbrella
        const umb = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6), trunkMat);
        pole.position.y = 1.6;
        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(2.3, 0.9, 8),
          new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.5 })
        );
        canopy.position.y = 3.2;
        umb.add(pole, canopy);
        umb.position.set(pos.x, Math.max(-0.08, pos.y - 0.1), pos.z);
        this.courseGroup.add(umb);
      } else {
        // Stylized tropical palm tree
        const palm = new THREE.Group();
        const h = 6.2 + (i % 4) * 1.1;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, h, 7), trunkMat);
        trunk.position.y = h * 0.5;
        trunk.rotation.z = 0.12;
        palm.add(trunk);
        for (let f = 0; f < 6; f++) {
          const ang = (f / 6) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 3.2), frondMat);
          frond.position.set(Math.cos(ang) * 1.3 - 0.35, h - 0.1, Math.sin(ang) * 1.3);
          frond.rotation.y = -ang + Math.PI / 2;
          frond.rotation.x = 0.35;
          palm.add(frond);
        }
        palm.position.set(pos.x, Math.max(-0.08, pos.y - 0.15), pos.z);
        palm.rotation.y = i * 1.5;
        this.courseGroup.add(palm);
      }
    }
  }

  private buildSkyDecor(theme: CourseTheme): void {
    // Sunset glowing sun disc for canyon
    if (theme.id === 'canyon') {
      const sun = new THREE.Mesh(
        new THREE.CircleGeometry(42, 24),
        new THREE.MeshBasicMaterial({ color: 0xffe484, fog: false })
      );
      sun.position.set(-140, 75, 290);
      sun.lookAt(100, 10, 45);
      this.courseGroup.add(sun);
    }

    // Starfield dots for neon night city
    if (theme.id === 'neon_city') {
      const starGeo = new THREE.OctahedronGeometry(0.85, 0);
      const starMat = new THREE.MeshBasicMaterial({ color: 0xe6f4ff, fog: false });
      const stars = new THREE.InstancedMesh(starGeo, starMat, 70);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 70; i++) {
        const ang = (i / 70) * Math.PI * 2 + (i % 5) * 0.2;
        const rad = 260 + (i % 4) * 45;
        dummy.position.set(100 + Math.cos(ang) * rad, 65 + (i % 6) * 16, 45 + Math.sin(ang) * rad);
        dummy.scale.setScalar(0.7 + (i % 3) * 0.45);
        dummy.updateMatrix();
        stars.setMatrixAt(i, dummy.matrix);
      }
      this.courseGroup.add(stars);
      return;
    }

    // Puffy stylized clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: theme.cloudColor,
      roughness: 0.95,
      metalness: 0.0,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 18; i++) {
      const cloud = new THREE.Group();
      const angle = (i / 18) * Math.PI * 2;
      const rad = 230 + (i % 3) * 55;
      cloud.position.set(100 + Math.cos(angle) * rad, 52 + (i % 4) * 12, 45 + Math.sin(angle) * rad);
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const s = 6.0 + ((i + p) % 3) * 2.5;
        puff.scale.set(s * 1.4, s * 0.72, s);
        puff.position.set((p - 1.5) * 5.4, (p % 2) * 1.6, ((p * 3) % 3 - 1) * 2.2);
        cloud.add(puff);
      }
      this.courseGroup.add(cloud);
    }
  }
}
