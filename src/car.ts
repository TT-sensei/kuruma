import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import gsap from 'gsap';
import { CarCustomization } from './types';
import { getShopItem } from './catalog';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: number;
}

export class RaceCar {
  readonly root = new THREE.Group();
  readonly bodyPivot = new THREE.Group();

  private model: THREE.Object3D | null = null;
  private paintMaterials: THREE.MeshStandardMaterial[] = [];
  private rimMaterials: THREE.MeshStandardMaterial[] = [];
  private neonRingMaterials: THREE.MeshStandardMaterial[] = [];
  private wheels: THREE.Object3D[] = [];
  private frontWheels: THREE.Object3D[] = [];
  private neonRings: THREE.Object3D[] = [];

  private partGroups: Record<string, THREE.Object3D | null> = {
    Wing_Sport: null,
    Wing_GT: null,
    Wing_Rocket: null,
    Wing_Cyber: null,
    Exhaust_Stock: null,
    Exhaust_Dual: null,
    Exhaust_Quad: null,
    Exhaust_Turbo: null,
    Turbo_Scoop: null,
    Turbo_Super: null,
    Turbo_Twin: null,
    Roof_Fin: null,
    Roof_Siren: null,
    Roof_Crown: null,
    Roof_Star: null,
  };

  // Dynamic animated custom attachments
  private sirenRedMat: THREE.MeshBasicMaterial | null = null;
  private sirenBlueMat: THREE.MeshBasicMaterial | null = null;
  private roofStarMesh: THREE.Object3D | null = null;
  private underglowMesh: THREE.Mesh | null = null;
  private underglowMat: THREE.MeshBasicMaterial | null = null;
  private flameOuterMat: THREE.MeshBasicMaterial | null = null;
  private flameInnerMat: THREE.MeshBasicMaterial | null = null;

  private isRainbowPaint = false;
  private isRainbowGlow = false;
  private animTime = 0;

  private flameGroup = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private boostRing: THREE.Mesh | null = null;
  private boostLight: THREE.PointLight | null = null;
  private boostTrailAccum = 0;
  private particleGroup = new THREE.Group();
  private particles: Particle[] = [];
  private starGeo = new THREE.OctahedronGeometry(0.28, 0);
  private sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.85);
  private smokeGeo = new THREE.SphereGeometry(0.26, 8, 6);

  constructor() {
    this.root.add(this.bodyPivot);
    this.root.add(this.particleGroup);
    this.buildFlames();
  }

  async init(loader: GLTFLoader): Promise<void> {
    const gltf = await loader.loadAsync('assets/models/race_car.glb');
    const scene = gltf.scene;

    // Ground to y = 0
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    scene.position.y -= box.min.y;
    scene.updateMatrixWorld(true);

    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && mat.name === 'CarPaint') {
          this.paintMaterials.push(mat);
        } else if (mat && mat.name === 'WheelRim') {
          this.rimMaterials.push(mat);
        }
      }

      if (obj.name in this.partGroups) {
        this.partGroups[obj.name] = obj;
      }
      if (obj.name === 'WheelFL' || obj.name === 'WheelFR' || obj.name === 'WheelRL' || obj.name === 'WheelRR') {
        this.wheels.push(obj);
        if (obj.name === 'WheelFL' || obj.name === 'WheelFR') {
          this.frontWheels.push(obj);
        }
      }
      if (obj.name.endsWith('_Neon')) {
        this.neonRings.push(obj);
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (m) this.neonRingMaterials.push(m);
          }
        });
      }
    });

    this.model = scene;
    this.bodyPivot.add(scene);
    this.bodyPivot.add(this.flameGroup);
    this.buildExtraCustomParts();
  }

  private buildExtraCustomParts(): void {
    // 1. Cyber Double-Deck Wing (Wing_Cyber)
    const cyberWing = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x161d2e, metalness: 0.78, roughness: 0.25 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x22eeff });
    const strutGeo = new THREE.BoxGeometry(0.1, 0.72, 0.36);
    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(strutGeo, darkMetal);
      strut.position.set(sx, 1.15, -2.05);
      strut.castShadow = true;
      cyberWing.add(strut);
    }
    const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 0.42), darkMetal);
    lowerBlade.position.set(0, 1.38, -2.08);
    lowerBlade.rotation.x = 0.12;
    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.09, 0.38), darkMetal);
    upperBlade.position.set(0, 1.62, -2.18);
    upperBlade.rotation.x = 0.18;
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.05, 0.08), neonCyan);
    trimBar.position.set(0, 1.66, -2.36);
    cyberWing.add(lowerBlade, upperBlade, trimBar);
    for (const ex of [-1.14, 1.14]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.56), neonCyan);
      endplate.position.set(ex, 1.5, -2.12);
      cyberWing.add(endplate);
    }
    cyberWing.visible = false;
    this.bodyPivot.add(cyberWing);
    this.partGroups['Wing_Cyber'] = cyberWing;

    // 2. Twin Turbo Hood Intakes (Turbo_Twin)
    const twinTurbo = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce6f7, metalness: 0.9, roughness: 0.16 });
    const glowOrange = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
    for (const tx of [-0.36, 0.36]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.62, 12), chromeMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(tx, 1.02, 1.05);
      housing.castShadow = true;
      const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16), glowOrange);
      intakeRing.position.set(tx, 1.02, 1.36);
      twinTurbo.add(housing, intakeRing);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.32), darkMetal);
    bridge.position.set(0, 0.98, 1.02);
    twinTurbo.add(bridge);
    twinTurbo.visible = false;
    this.bodyPivot.add(twinTurbo);
    this.partGroups['Turbo_Twin'] = twinTurbo;

    // 3. Roof Shark Fin (Roof_Fin)
    const roofFin = new THREE.Group();
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.75, 0);
    finShape.lineTo(0.1, 0.38);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 });
    finGeo.rotateY(Math.PI / 2);
    const finMesh = new THREE.Mesh(finGeo, darkMetal);
    finMesh.position.set(-0.035, 1.36, 0.25);
    finMesh.castShadow = true;
    roofFin.add(finMesh);
    roofFin.visible = false;
    this.bodyPivot.add(roofFin);
    this.partGroups['Roof_Fin'] = roofFin;

    // 4. Roof Police/Racing Siren (Roof_Siren)
    const roofSiren = new THREE.Group();
    const sirenBase = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.1, 0.32), darkMetal);
    sirenBase.position.set(0, 1.4, -0.15);
    this.sirenRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b3c });
    this.sirenBlueMat = new THREE.MeshBasicMaterial({ color: 0x1e90ff });
    const leftPod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.26), this.sirenRedMat);
    leftPod.position.set(-0.28, 1.5, -0.15);
    const rightPod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.26), this.sirenBlueMat);
    rightPod.position.set(0.28, 1.5, -0.15);
    const centerCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.28), chromeMat);
    centerCap.position.set(0, 1.5, -0.15);
    roofSiren.add(sirenBase, leftPod, rightPod, centerCap);
    roofSiren.visible = false;
    this.bodyPivot.add(roofSiren);
    this.partGroups['Roof_Siren'] = roofSiren;

    // 5. Roof Golden Crown (Roof_Crown)
    const roofCrown = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf26, metalness: 0.88, roughness: 0.18 });
    const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.22, 12, 1, true), goldMat);
    crownBand.material.side = THREE.DoubleSide;
    crownBand.position.set(0, 1.52, -0.12);
    roofCrown.add(crownBand);
    const crownFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xd91c36, roughness: 0.4 }));
    crownFloor.position.set(0, 1.44, -0.12);
    roofCrown.add(crownFloor);
    const spikeGeo = new THREE.ConeGeometry(0.08, 0.26, 6);
    const gemGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const gemMat = new THREE.MeshBasicMaterial({ color: 0x32f0ff });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const sx = Math.cos(ang) * 0.32;
      const sz = -0.12 + Math.sin(ang) * 0.32;
      const spike = new THREE.Mesh(spikeGeo, goldMat);
      spike.position.set(sx, 1.72, sz);
      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.set(sx, 1.85, sz);
      roofCrown.add(spike, gem);
    }
    roofCrown.visible = false;
    this.bodyPivot.add(roofCrown);
    this.partGroups['Roof_Crown'] = roofCrown;

    // 6. Roof Floating Spinning Star (Roof_Star)
    const roofStar = new THREE.Group();
    const starHolder = new THREE.Group();
    starHolder.position.set(0, 1.82, -0.15);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe033,
      emissive: 0xff9900,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.2,
    });
    const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), starMat);
    const starCore2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), starMat);
    starCore2.rotation.y = Math.PI / 4;
    starCore2.rotation.x = Math.PI / 4;
    starHolder.add(starCore, starCore2);
    roofStar.add(starHolder);
    roofStar.visible = false;
    this.roofStarMesh = starHolder;
    this.bodyPivot.add(roofStar);
    this.partGroups['Roof_Star'] = roofStar;

    // 7. Underglow Neon Pad beneath car
    const glowTex = this.makeUnderglowTexture();
    const glowGeo = new THREE.PlaneGeometry(3.2, 5.4);
    glowGeo.rotateX(-Math.PI / 2);
    this.underglowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0x22eeff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.underglowMesh = new THREE.Mesh(glowGeo, this.underglowMat);
    this.underglowMesh.position.set(0, 0.06, -0.05);
    this.underglowMesh.visible = false;
    this.bodyPivot.add(this.underglowMesh);
  }

  private makeUnderglowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 122);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildFlames(): void {
    const flameGeo = new THREE.ConeGeometry(0.32, 2.35, 10);
    flameGeo.rotateX(-Math.PI / 2); // Point backward (-Z)
    this.flameOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff8c00,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flameInnerMat = new THREE.MeshBasicMaterial({
      color: 0x70f8ff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (const x of [-0.48, 0.48]) {
      const f = new THREE.Mesh(flameGeo, this.flameOuterMat);
      f.position.set(x, 0.44, -2.95);
      const core = new THREE.Mesh(flameGeo, this.flameInnerMat);
      core.scale.set(0.62, 0.62, 0.78);
      core.position.z = 0.25;
      f.add(core);
      this.flameGroup.add(f);
      this.flames.push(f);
    }

    // Glowing radial exhaust shockwave ring
    const ringGeo = new THREE.TorusGeometry(0.75, 0.08, 8, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x5ef2ff,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.boostRing = new THREE.Mesh(ringGeo, ringMat);
    this.boostRing.position.set(0, 0.48, -2.65);
    this.flameGroup.add(this.boostRing);

    // Bright rear boost light illuminating the asphalt
    this.boostLight = new THREE.PointLight(0x32f0ff, 6.5, 16);
    this.boostLight.position.set(0, 0.7, -3.4);
    this.flameGroup.add(this.boostLight);

    this.flameGroup.visible = false;
  }

  applyCustomization(custom: CarCustomization, animatePop = false): void {
    // 1. Paint color
    const paintItem = getShopItem(custom.paintId);
    const hex = paintItem?.colorHex ?? '#f2242e';
    const isGold = custom.paintId === 'paint_gold';
    this.isRainbowPaint = custom.paintId === 'paint_rainbow';
    for (const mat of this.paintMaterials) {
      mat.color.set(hex);
      mat.metalness = isGold ? 0.85 : this.isRainbowPaint ? 0.55 : 0.28;
      mat.roughness = isGold ? 0.18 : 0.22;
    }

    // 2. Wings
    const wingKey = getShopItem(custom.wingId)?.meshKey ?? '';
    for (const k of ['Wing_Sport', 'Wing_GT', 'Wing_Rocket', 'Wing_Cyber']) {
      const grp = this.partGroups[k];
      if (grp) grp.visible = k === wingKey;
    }

    // 3. Exhausts
    const exKey = getShopItem(custom.exhaustId)?.meshKey ?? 'Exhaust_Stock';
    for (const k of ['Exhaust_Stock', 'Exhaust_Dual', 'Exhaust_Quad', 'Exhaust_Turbo']) {
      const grp = this.partGroups[k];
      if (grp) grp.visible = k === exKey;
    }

    // 4. Turbo hood
    const turboKey = getShopItem(custom.turboId)?.meshKey ?? '';
    for (const k of ['Turbo_Scoop', 'Turbo_Super', 'Turbo_Twin']) {
      const grp = this.partGroups[k];
      if (grp) grp.visible = k === turboKey;
    }

    // 5. Roof accessories
    const roofKey = getShopItem(custom.roofId)?.meshKey ?? '';
    for (const k of ['Roof_Fin', 'Roof_Siren', 'Roof_Crown', 'Roof_Star']) {
      const grp = this.partGroups[k];
      if (grp) grp.visible = k === roofKey;
    }

    // 6. Tires / Rims
    const isGoldRim = custom.tiresId === 'tires_gold';
    const isSportRim = custom.tiresId === 'tires_sport';
    const isRedRim = custom.tiresId === 'tires_red';
    const isNeon = custom.tiresId === 'tires_neon';
    for (const mat of this.rimMaterials) {
      if (isGoldRim) {
        mat.color.set('#ffd026');
        mat.metalness = 0.9;
      } else if (isSportRim) {
        mat.color.set('#262a34');
        mat.metalness = 0.7;
      } else if (isRedRim) {
        mat.color.set('#e62038');
        mat.metalness = 0.75;
      } else if (isNeon) {
        mat.color.set('#14f1ff');
        mat.metalness = 0.8;
      } else {
        mat.color.set('#d2d8e6');
        mat.metalness = 0.85;
      }
    }
    for (const ring of this.neonRings) {
      ring.visible = isNeon || isRedRim;
    }
    for (const m of this.neonRingMaterials) {
      m.color.set(isRedRim ? '#ff2b45' : '#14f1ff');
      if (m.emissive) m.emissive.set(isRedRim ? '#ff2b45' : '#14f1ff');
    }

    // 7. Underglow & Boost Flame Color
    const glowItem = getShopItem(custom.glowId);
    this.isRainbowGlow = custom.glowId === 'glow_rainbow';
    const hasGlow = Boolean(glowItem && custom.glowId !== 'glow_none');
    if (this.underglowMesh && this.underglowMat) {
      this.underglowMesh.visible = hasGlow;
      if (hasGlow && glowItem?.colorHex) {
        this.underglowMat.color.set(glowItem.colorHex);
      }
    }
    if (this.flameOuterMat && this.flameInnerMat) {
      if (hasGlow && glowItem?.colorHex) {
        this.flameOuterMat.color.set(glowItem.colorHex);
        this.flameInnerMat.color.set('#ffffff');
      } else {
        this.flameOuterMat.color.set('#ff9d00');
        this.flameInnerMat.color.set('#62f4ff');
      }
    }

    if (animatePop && this.model) {
      this.playUpgradeAnimation();
    }
  }

  playUpgradeAnimation(): void {
    gsap.killTweensOf(this.bodyPivot.position);
    gsap.killTweensOf(this.bodyPivot.scale);
    this.bodyPivot.position.y = 0;
    this.bodyPivot.scale.set(1, 1, 1);

    const tl = gsap.timeline();
    tl.to(this.bodyPivot.scale, { x: 1.12, y: 0.86, z: 1.12, duration: 0.1, ease: 'power2.out' })
      .to(this.bodyPivot.position, { y: 0.75, duration: 0.22, ease: 'power2.out' }, '<')
      .to(this.bodyPivot.scale, { x: 0.95, y: 1.12, z: 0.95, duration: 0.18, ease: 'power2.out' }, '<0.06')
      .to(this.bodyPivot.position, { y: 0, duration: 0.26, ease: 'bounce.out' })
      .to(this.bodyPivot.scale, { x: 1, y: 1, z: 1, duration: 0.2, ease: 'elastic.out(1, 0.5)' }, '<');

    this.spawnCelebrationBurst(24);
  }

  spawnCelebrationBurst(count = 18): void {
    const colors = [0xffd426, 0x2be374, 0x32c5ff, 0xff5ea8, 0xffffff];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 3.0 + Math.random() * 4.5;
      mesh.position.set(Math.cos(angle) * 0.6, 0.8 + Math.random() * 0.6, Math.sin(angle) * 0.8);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 4.2 + Math.random() * 3.5, Math.sin(angle) * spd),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        spin: (Math.random() - 0.5) * 10,
      });
    }
  }

  spawnSpinoutSmoke(count = 12): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xff6b72 : 0xe8edf5,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.position.set((Math.random() - 0.5) * 1.8, 0.35, (Math.random() - 0.5) * 2.2);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.2, 1.8 + Math.random() * 2.2, (Math.random() - 0.5) * 4.2),
        life: 0,
        maxLife: 0.6 + Math.random() * 0.3,
        spin: 2,
      });
    }
  }

  updateVisuals(dt: number, speedMps: number, steerInput: number, boosting: boolean, spinAngle: number): void {
    this.animTime += dt;

    // Rainbow paint & neon glow cycling
    if (this.isRainbowPaint) {
      const hue = (this.animTime * 0.22) % 1;
      for (const mat of this.paintMaterials) {
        mat.color.setHSL(hue, 0.9, 0.55);
      }
    }
    if (this.isRainbowGlow && this.underglowMat) {
      const hue = (this.animTime * 0.35) % 1;
      this.underglowMat.color.setHSL(hue, 1.0, 0.55);
      if (this.flameOuterMat) {
        this.flameOuterMat.color.setHSL(hue, 1.0, 0.55);
      }
    }

    // Animated roof attachments
    if (this.partGroups['Roof_Siren']?.visible && this.sirenRedMat && this.sirenBlueMat) {
      const blink = Math.floor(this.animTime * 7) % 2 === 0;
      this.sirenRedMat.color.setHex(blink ? 0xff2b3c : 0x551018);
      this.sirenBlueMat.color.setHex(blink ? 0x102855 : 0x22a6ff);
    }
    if (this.partGroups['Roof_Star']?.visible && this.roofStarMesh) {
      this.roofStarMesh.rotation.y += dt * 3.2;
      this.roofStarMesh.position.y = 1.82 + Math.sin(this.animTime * 4.5) * 0.08;
    }

    // Spin wheels forward (+X rotation in glTF right-handed coords)
    const wheelDelta = (speedMps * dt) / 0.4;
    for (const w of this.wheels) {
      w.rotation.x += wheelDelta;
    }
    for (const fw of this.frontWheels) {
      fw.rotation.y = THREE.MathUtils.lerp(fw.rotation.y, -steerInput * 0.42, Math.min(1, dt * 12));
    }

    // Subtle arcade body roll + spin-out yaw
    const targetRoll = steerInput * 0.085;
    this.bodyPivot.rotation.z = THREE.MathUtils.lerp(this.bodyPivot.rotation.z, targetRoll, Math.min(1, dt * 10));
    this.bodyPivot.rotation.y = spinAngle;

    // Supercharged turbo flames + shockwave ring + trailing sparks
    this.flameGroup.visible = boosting;
    if (boosting) {
      const pulse = 1.15 + Math.sin(this.animTime * 48) * 0.42;
      const spread = 1.0 + Math.cos(this.animTime * 36) * 0.16;
      for (const f of this.flames) {
        f.scale.set(spread, spread, pulse);
      }
      if (this.boostRing) {
        const ringPulse = 0.85 + Math.sin(this.animTime * 32) * 0.25;
        this.boostRing.scale.set(ringPulse, ringPulse, 1);
        this.boostRing.rotation.z += dt * 12;
      }
      if (this.boostLight) {
        this.boostLight.intensity = 6.0 + Math.sin(this.animTime * 44) * 2.5;
      }

      // Emit glowing high-speed spark streaks behind exhausts
      this.boostTrailAccum += dt;
      while (this.boostTrailAccum >= 0.028) {
        this.boostTrailAccum -= 0.028;
        const sparkColors = [0x5ef2ff, 0xffd426, 0xffffff, 0xff7a18];
        const mat = new THREE.MeshBasicMaterial({
          color: sparkColors[Math.floor(Math.random() * sparkColors.length)],
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.sparkGeo, mat);
        const sideX = (Math.random() < 0.5 ? -0.52 : 0.52) + (Math.random() - 0.5) * 0.45;
        mesh.position.set(sideX, 0.35 + Math.random() * 0.4, -2.85);
        this.particleGroup.add(mesh);
        this.particles.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 2.6, 0.8 + Math.random() * 1.4, -14 - Math.random() * 8),
          life: 0,
          maxLife: 0.28 + Math.random() * 0.14,
          spin: 0,
        });
      }
    } else {
      this.boostTrailAccum = 0;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particleGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += p.spin * dt;
      p.mesh.rotation.x += p.spin * 0.7 * dt;
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(1 - t * 0.6);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
    }
  }
}
