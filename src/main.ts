import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AudioManager } from './audio';
import { RaceCar } from './car';
import {
  DEFAULT_CUSTOMIZATION,
  DEFAULT_OWNED_IDS,
  computeCustomizationBonuses,
} from './catalog';
import { GateManager, LAP_GATE_FRACS, TOTAL_QUESTIONS } from './gates';
import { loadRecords, registerAutoSave, saveRecords, setTouchGamepadMode } from './platform';
import { pickRaceQuestions } from './problems';
import { COURSE_THEMES, CourseTheme, pickRandomTheme } from './themes';
import { LANE_OFFSET, RaceTrack, TRACK_WIDTH } from './track';
import { CarCustomization, MathProblem, SaveData, ScreenState, ShopItem } from './types';
import { GameUI } from './ui';

const TOTAL_LAPS = 2;
const BASE_CORRECT_COINS = 2;
const MAX_LANE_OFFSET = TRACK_WIDTH * 0.5 - 1.5;
const EDGE_CUSHION_ZONE = 1.25;

// Smooth slow-motion tuning when approaching a math gate (cancelable anytime!)
const SLOWMO_APPROACH_DIST = 62; // Start smoothly slowing down 62m before the gate
const SLOWMO_FULL_DIST = 36;     // Reach full slow-motion 36m before the gate
const SLOWMO_MIN_SCALE = 0.26;   // 26% forward speed during slow-mo for calm reading & steering

class SansuRushGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private timer = new THREE.Timer();

  private track: RaceTrack;
  private car: RaceCar;
  private gates: GateManager;
  private audio: AudioManager;
  private ui: GameUI;

  private activeTheme: CourseTheme = COURSE_THEMES[0];
  private hasPlayedFirstRace = false;

  // Game state
  private screen: ScreenState = 'title';
  private paused = false;
  private lap = 1;
  private score = 0;
  private coins = 0;
  private streak = 0;
  private bestStreakThisRace = 0;
  private raceCoinsEarned = 0;
  private raceCorrectCount = 0;
  private questionOffset = 0;
  // 今のレースの5問（旧サイトの問題データから選ぶ）
  private raceQuestions: MathProblem[] = [];

  private records: SaveData = {
    schemaVersion: 2,
    highScore: 0,
    bestLap: 1,
    totalCorrect: 0,
    totalPurchased: 0,
    coins: 0,
    ownedIds: [...DEFAULT_OWNED_IDS],
    customization: { ...DEFAULT_CUSTOMIZATION },
  };

  // Persistent upgrades & stats
  private ownedIds = new Set<string>(DEFAULT_OWNED_IDS);
  private customization: CarCustomization = { ...DEFAULT_CUSTOMIZATION };
  private bonusSpeed = 0;
  private bonusBoost = 0;

  // Car kinematics along spline
  private trackDistance = 18;
  private laneOffset = 0;
  private laneVelocity = 0;
  private speedMps = 32;
  private slowMoFactor = 1.0;
  private boostTimer = 0;
  private spinoutTimer = 0;
  private spinAngle = 0;
  private cameraShake = 0;
  private elapsedTime = 0;
  private showcaseAngle = 0.55;

  // Input state
  private keys = new Set<string>();
  private touchSteer = 0;
  private pointerActive = false;
  private pointerStartX = 0;
  private gamepadCancelWasDown = false;

  // Camera smoothing
  private camPos = new THREE.Vector3(0, 6, -12);
  private camLook = new THREE.Vector3(0, 1.5, 10);

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.activeTheme.skyColor);
    this.scene.fog = new THREE.Fog(
      this.activeTheme.fogColor,
      this.activeTheme.fogNear,
      this.activeTheme.fogFar
    );

    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.2, 650);

    // Theme-driven arcade lighting
    this.hemiLight = new THREE.HemisphereLight(
      this.activeTheme.hemiSky,
      this.activeTheme.hemiGround,
      this.activeTheme.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      this.activeTheme.sunColor,
      this.activeTheme.sunIntensity
    );
    this.sunLight.position.set(35, 62, 24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 180;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.track = new RaceTrack();
    this.car = new RaceCar();
    this.gates = new GateManager(this.track);
    this.audio = new AudioManager();
    this.ui = new GameUI();

    this.scene.add(this.track.group);
    this.scene.add(this.gates.group);
    this.scene.add(this.car.root);

    this.bindEvents();
    this.handleResize();
    this.registerWindowHandle();
  }

  async init(): Promise<void> {
    const gltfLoader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    // Wait for OFL fonts so CanvasTextures on 3D billboards render crisp numbers
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 800)),
    ]);

    await Promise.all([
      this.track.init(gltfLoader, texLoader),
      this.car.init(gltfLoader),
    ]);

    this.applySceneTheme(this.activeTheme);
    this.car.applyCustomization(this.customization, false);
    this.raceQuestions = pickRaceQuestions('both', 'all', TOTAL_QUESTIONS);
    this.gates.setupForLap(1, 0, this.raceQuestions);
    this.positionCarOnTrack();

    // Hydrate saved coins, custom parts, and records asynchronously
    loadRecords().then((rec) => {
      this.records = rec;
      this.coins = rec.coins;
      this.ownedIds = new Set<string>(rec.ownedIds);
      this.customization = { ...rec.customization };
      this.recomputeBonuses();
      this.car.applyCustomization(this.customization, false);
      this.ui.setTitleStats(this.coins, this.records.highScore);
      if (this.screen === 'shop') {
        this.ui.renderShop({
          coins: this.coins,
          ownedIds: this.ownedIds,
          customization: this.customization,
        });
      }
      this.syncGameHandle();
    });
    registerAutoSave(() => this.buildSaveSnapshot());

    this.ui.setTitleStats(this.coins, this.records.highScore);
    this.ui.setScreen('title');
    this.syncGameHandle();

    this.renderer.setAnimationLoop(this.tick);
  }

  private applySceneTheme(theme: CourseTheme): void {
    this.activeTheme = theme;
    this.scene.background = new THREE.Color(theme.skyColor);
    this.scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.sunLight.color.setHex(theme.sunColor);
    this.sunLight.intensity = theme.sunIntensity;
  }

  private recomputeBonuses(): void {
    const b = computeCustomizationBonuses(this.customization);
    this.bonusSpeed = b.speedBonus;
    this.bonusBoost = b.boostBonus;
  }

  private buildSaveSnapshot(): SaveData {
    return {
      schemaVersion: 2,
      highScore: this.records.highScore,
      bestLap: this.records.bestLap,
      totalCorrect: this.records.totalCorrect,
      totalPurchased: this.records.totalPurchased,
      coins: this.coins,
      ownedIds: Array.from(this.ownedIds),
      customization: { ...this.customization },
    };
  }

  private persistState(): void {
    this.records = this.buildSaveSnapshot();
    saveRecords(this.records);
    this.ui.setTitleStats(this.coins, this.records.highScore);
  }

  private tryCancelSlowMo(): boolean {
    if (this.screen !== 'playing' || this.paused) return false;
    const nextGate = this.gates.getNextGate();
    if (!nextGate || nextGate.slowMoCancelled) return false;
    const distToGate = nextGate.distance - this.trackDistance;
    if (distToGate <= 0 || distToGate >= SLOWMO_APPROACH_DIST) return false;

    nextGate.slowMoCancelled = true;
    this.slowMoFactor = 1.0;
    const baseCruise = 33 + (this.lap - 1) * 2.5 + Math.min(12, this.bonusSpeed);
    this.speedMps = Math.max(this.speedMps, baseCruise * 1.24);
    this.boostTimer = Math.max(this.boostTimer, 0.45);
    this.cameraShake = Math.max(this.cameraShake, 0.14);
    this.ui.setSlowMoVisual(false);
    this.ui.triggerBoostFlash();
    this.audio.playSfx('boost');
    return true;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      const wasDown = this.keys.has(e.code);
      this.keys.add(e.code);

      if (this.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        this.audio.unlock();
        this.audio.playSfx('go');
        this.startNewRun();
        return;
      }

      if (this.screen === 'playing') {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        // Cancel slow-motion immediately when the player presses Space, Enter, Up, or W
        if (!wasDown && (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'KeyW')) {
          this.audio.unlock();
          this.tryCancelSlowMo();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Direct touch/pointer drag steering on canvas for mobile friendliness
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'playing') return;
      this.audio.unlock();
      this.pointerActive = true;
      this.pointerStartX = e.clientX;
      const normX = (e.clientX / window.innerWidth) * 2 - 1;
      if (Math.abs(normX) > 0.12) {
        this.touchSteer = normX > 0 ? 1 : -1;
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pointerActive || this.screen !== 'playing') return;
      const dx = e.clientX - this.pointerStartX;
      if (Math.abs(dx) > 10) {
        this.touchSteer = THREE.MathUtils.clamp(dx / 70, -1, 1);
      }
    });
    const endPointer = () => {
      this.pointerActive = false;
      this.touchSteer = 0;
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);

    // UI callbacks
    this.ui.onStartClick = () => {
      this.audio.unlock();
      this.audio.playSfx('go');
      this.startNewRun();
    };
    this.ui.onOpenShopClick = () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.enterShop();
    };
    this.ui.onShopBackClick = () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.enterTitle();
    };
    this.ui.onShopRaceClick = () => {
      this.audio.unlock();
      this.audio.playSfx('go');
      this.startNewRun();
    };
    this.ui.onExitRaceClick = () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.persistState();
      this.enterTitle();
    };
    this.ui.onResultRetryClick = () => {
      this.audio.unlock();
      this.audio.playSfx('go');
      this.startNewRun();
    };
    this.ui.onResultShopClick = () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.enterShop();
    };
    this.ui.onResultTitleClick = () => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.enterTitle();
    };
    this.ui.onCancelSlowMoClick = () => {
      this.audio.unlock();
      this.tryCancelSlowMo();
    };
    this.ui.onMuteClick = () => {
      this.audio.unlock();
      return this.audio.toggleMute();
    };
    this.ui.onUiClick = () => {
      this.audio.unlock();
      this.audio.playSfx('click');
    };
    this.ui.onBuyItem = (item) => this.handleBuyItem(item);
    this.ui.onEquipItem = (item) => this.handleEquipItem(item);
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.ui.resizeSpeedLines();
  };

  private enterTitle(): void {
    this.screen = 'title';
    this.slowMoFactor = 1.0;
    this.boostTimer = 0;
    this.spinoutTimer = 0;
    this.spinAngle = 0;
    this.trackDistance = 18;
    this.laneOffset = 0;
    this.positionCarOnTrack();
    this.snapShowcaseCamera(8.2, 3.2, 0);
    this.audio.updateEngine(false, 0);
    this.audio.playBgm('none');
    setTouchGamepadMode('hidden');
    this.ui.setTitleStats(this.coins, this.records.highScore);
    this.ui.setScreen('title');
    this.syncGameHandle();
  }

  private startNewRun(): void {
    // Pick a fresh random scenery & course variation for each race!
    const nextTheme = pickRandomTheme(this.hasPlayedFirstRace ? this.activeTheme.id : undefined);
    this.hasPlayedFirstRace = true;
    this.applySceneTheme(nextTheme);
    this.track.buildCourse(nextTheme);

    this.lap = 1;
    this.questionOffset = 0;
    this.score = 0;
    this.streak = 0;
    this.bestStreakThisRace = 0;
    this.raceCoinsEarned = 0;
    this.raceCorrectCount = 0;

    this.screen = 'playing';
    this.trackDistance = 6;
    this.laneOffset = 0;
    this.laneVelocity = 0;
    this.speedMps = 32;
    this.slowMoFactor = 1.0;
    this.boostTimer = 0.85;
    this.spinoutTimer = 0;
    this.spinAngle = 0;

    for (const pad of this.track.boostPads) {
      pad.cooldown = 0;
    }

    this.recomputeBonuses();
    this.car.applyCustomization(this.customization, false);
    // タイトル画面で選んだ教科・レベルで、今のレースの5問を選び直す
    this.raceQuestions = pickRaceQuestions(
      this.ui.getSubjectFilter(),
      this.ui.getGradeFilter(),
      TOTAL_QUESTIONS
    );
    this.gates.setupForLap(1, 0, this.raceQuestions);
    this.positionCarOnTrack();
    this.snapChaseCamera();

    const firstGate = this.gates.getNextGate();
    this.ui.setScreen('playing');
    this.ui.updateMathBanner(firstGate?.problem ?? null, firstGate?.questionNumber ?? 1, TOTAL_QUESTIONS, false);
    this.ui.updateHud(this.lap, TOTAL_LAPS, this.coins, this.streak, this.speedMps * 4.5, true);
    this.ui.showToast(
      `${nextTheme.icon} ${nextTheme.name}`,
      `全 ${TOTAL_QUESTIONS} もん（${TOTAL_LAPS}しゅう）！ 2たくゲートへ ダッシュ！`,
      'info'
    );

    setTouchGamepadMode('racing');
    this.audio.playBgm('race');
    this.syncGameHandle();
  }

  private enterShop(): void {
    this.screen = 'shop';
    this.showcaseAngle = 0.65;
    this.spinAngle = 0;
    this.boostTimer = 0;
    this.spinoutTimer = 0;
    this.slowMoFactor = 1.0;

    this.trackDistance = 18;
    this.laneOffset = 0;
    this.positionCarOnTrack();
    this.snapShowcaseCamera(8.2, 2.85, 2.35);

    this.audio.updateEngine(false, 0);
    this.audio.playBgm('shop');
    setTouchGamepadMode('hidden');

    this.ui.setScreen('shop');
    this.ui.openShop({
      coins: this.coins,
      ownedIds: this.ownedIds,
      customization: this.customization,
    });
    this.syncGameHandle();
  }

  private enterResults(): void {
    this.screen = 'gameover';
    this.slowMoFactor = 1.0;
    this.boostTimer = 0;
    this.spinoutTimer = 0;
    this.spinAngle = 0;
    this.showcaseAngle = 0.55;
    this.trackDistance = 18;
    this.laneOffset = 0;
    this.positionCarOnTrack();
    this.snapShowcaseCamera(8.2, 3.2, 0);

    const isNewHighScore = this.score > this.records.highScore;
    if (isNewHighScore) {
      this.records.highScore = this.score;
    }
    if (TOTAL_LAPS > this.records.bestLap) {
      this.records.bestLap = TOTAL_LAPS;
    }
    this.persistState();

    this.audio.updateEngine(false, 0);
    this.audio.playSfx('lap');
    this.audio.playBgm('shop');
    setTouchGamepadMode('hidden');

    this.ui.showResults({
      lapsCompleted: TOTAL_LAPS,
      totalLaps: TOTAL_LAPS,
      correctCount: this.raceCorrectCount,
      totalQuestions: TOTAL_QUESTIONS,
      coinsEarned: this.raceCoinsEarned,
      totalCoins: this.coins,
      score: this.score,
      bestStreak: this.bestStreakThisRace,
      isNewHighScore,
    });
    this.ui.setScreen('gameover');
    this.syncGameHandle();
  }

  private handleBuyItem(item: ShopItem): void {
    if (this.coins < item.price) return;
    if (this.ownedIds.has(item.id)) return;

    this.coins -= item.price;
    this.records.totalPurchased += 1;
    this.ownedIds.add(item.id);

    this.equipSlot(item);
    this.recomputeBonuses();
    this.car.applyCustomization(this.customization, true);
    this.persistState();

    this.audio.playSfx('buy');
    this.ui.showToast(`🎉 ${item.name} ゲット！`, item.perkLabel, 'good');

    this.ui.renderShop({
      coins: this.coins,
      ownedIds: this.ownedIds,
      customization: this.customization,
    });
    this.syncGameHandle();
  }

  private handleEquipItem(item: ShopItem): void {
    if (!this.ownedIds.has(item.id)) return;
    this.equipSlot(item);
    this.recomputeBonuses();
    this.car.applyCustomization(this.customization, true);
    this.persistState();
    this.audio.playSfx('click');
    this.ui.renderShop({
      coins: this.coins,
      ownedIds: this.ownedIds,
      customization: this.customization,
    });
  }

  private equipSlot(item: ShopItem): void {
    if (item.category === 'paint') this.customization.paintId = item.id;
    else if (item.category === 'wing') this.customization.wingId = item.id;
    else if (item.category === 'exhaust') this.customization.exhaustId = item.id;
    else if (item.category === 'tires') this.customization.tiresId = item.id;
    else if (item.category === 'turbo') this.customization.turboId = item.id;
    else if (item.category === 'roof') this.customization.roofId = item.id;
    else if (item.category === 'glow') this.customization.glowId = item.id;
  }

  private readControls(): { steer: number; throttle: number; gamepadCancelPressed: boolean } {
    let steer = 0;
    let throttle = 0;
    let gamepadCancelDown = false;

    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) steer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) steer += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) throttle += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) throttle -= 1;

    if (Math.abs(this.touchSteer) > 0.05) {
      steer = THREE.MathUtils.clamp(steer + this.touchSteer, -1, 1);
    }

    // Hardware gamepad support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      if (Math.abs(pad.axes[0] || 0) > 0.18) {
        steer = THREE.MathUtils.clamp(steer + pad.axes[0], -1, 1);
      }
      if (pad.buttons[14]?.pressed) steer -= 1;
      if (pad.buttons[15]?.pressed) steer += 1;
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) {
        throttle += 1;
        gamepadCancelDown = true;
      }
      if (pad.buttons[1]?.pressed || pad.buttons[6]?.pressed) throttle -= 1;
    }

    const gamepadCancelPressed = gamepadCancelDown && !this.gamepadCancelWasDown;
    this.gamepadCancelWasDown = gamepadCancelDown;

    return {
      steer: THREE.MathUtils.clamp(steer, -1, 1),
      throttle: THREE.MathUtils.clamp(throttle, -1, 1),
      gamepadCancelPressed,
    };
  }

  private stepSimulation(dt: number): void {
    this.elapsedTime += dt;
    this.gates.updateHover(this.elapsedTime);
    this.track.updateDecor(this.elapsedTime);

    if (this.screen === 'title' || this.screen === 'gameover') {
      this.showcaseAngle += dt * 0.42;
      this.car.updateVisuals(dt, 6, 0, false, 0);
      this.updateShowcaseCamera(dt, 8.2, 3.2, 0);
      return;
    }

    if (this.screen === 'shop') {
      this.showcaseAngle += dt * 0.55;
      this.car.updateVisuals(dt, 4, 0, false, 0);
      this.updateShowcaseCamera(dt, 8.2, 2.85, 2.35);
      return;
    }

    if (this.screen !== 'playing' || this.paused) return;

    const { steer, throttle, gamepadCancelPressed } = this.readControls();
    if (gamepadCancelPressed) {
      this.tryCancelSlowMo();
    }

    // Smooth slow-motion when approaching an unpassed math gate (unless player cancelled it!)
    const nextGate = this.gates.getNextGate();
    let targetSlowMo = 1.0;
    if (nextGate && !nextGate.slowMoCancelled) {
      const distToGate = nextGate.distance - this.trackDistance;
      if (distToGate > 0 && distToGate < SLOWMO_APPROACH_DIST) {
        const t = THREE.MathUtils.clamp(
          (distToGate - SLOWMO_FULL_DIST) / (SLOWMO_APPROACH_DIST - SLOWMO_FULL_DIST),
          0,
          1
        );
        targetSlowMo = THREE.MathUtils.lerp(SLOWMO_MIN_SCALE, 1.0, t);
      }
    }
    const slowMoLerpRate = targetSlowMo < this.slowMoFactor ? 5.5 : 10.5;
    this.slowMoFactor = THREE.MathUtils.lerp(this.slowMoFactor, targetSlowMo, Math.min(1, dt * slowMoLerpRate));
    const isSlowMoActive = this.slowMoFactor < 0.78;
    this.ui.setSlowMoVisual(isSlowMoActive);

    // Effective forward dt slows smoothly during gate approach, while steering stays crisp & responsive!
    const forwardDt = dt * this.slowMoFactor;
    const steerDt = dt * (0.75 + 0.25 * this.slowMoFactor);

    // Brisk arcade cruise speed + exhilarating boost
    const baseCruise = 33 + (this.lap - 1) * 2.5 + Math.min(12, this.bonusSpeed);
    let targetSpeed = baseCruise + throttle * 7.5;

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - forwardDt);
      targetSpeed = baseCruise * 1.62 + Math.min(12, this.bonusBoost);
    }

    if (this.spinoutTimer > 0) {
      this.spinoutTimer = Math.max(0, this.spinoutTimer - dt);
      targetSpeed = baseCruise * 0.42;
      const progress = 1 - this.spinoutTimer / 0.9;
      this.spinAngle = Math.min(1, progress) * Math.PI * 2;
      if (this.spinoutTimer <= 0) {
        this.spinAngle = 0;
      }
    }

    const accelRate = this.spinoutTimer > 0 ? 7.0 : this.boostTimer > 0 ? 8.5 : 4.2;
    this.speedMps = THREE.MathUtils.lerp(this.speedMps, targetSpeed, Math.min(1, dt * accelRate));

    // Smooth, forgiving arcade steering with soft curb/edge cushion (zero edge spin-out!)
    const steerAuthority = this.spinoutTimer > 0 ? 0.6 : 1.0;
    let effectiveSteer = steer;
    const softStart = MAX_LANE_OFFSET - EDGE_CUSHION_ZONE;
    if (this.laneOffset > softStart && effectiveSteer > 0) {
      const edgeT = THREE.MathUtils.clamp((this.laneOffset - softStart) / EDGE_CUSHION_ZONE, 0, 1);
      effectiveSteer *= 1 - edgeT * 0.85;
    } else if (this.laneOffset < -softStart && effectiveSteer < 0) {
      const edgeT = THREE.MathUtils.clamp((-this.laneOffset - softStart) / EDGE_CUSHION_ZONE, 0, 1);
      effectiveSteer *= 1 - edgeT * 0.85;
    }

    const targetLaneVel = effectiveSteer * 16.5 * steerAuthority;
    this.laneVelocity = THREE.MathUtils.lerp(this.laneVelocity, targetLaneVel, Math.min(1, steerDt * 13));

    let nextLane = this.laneOffset + this.laneVelocity * steerDt;
    if (nextLane > MAX_LANE_OFFSET) {
      nextLane = MAX_LANE_OFFSET;
      this.laneVelocity = Math.min(0, this.laneVelocity * 0.3);
    } else if (nextLane < -MAX_LANE_OFFSET) {
      nextLane = -MAX_LANE_OFFSET;
      this.laneVelocity = Math.max(0, this.laneVelocity * 0.3);
    }
    this.laneOffset = nextLane;

    const prevDist = this.trackDistance;
    this.trackDistance += this.speedMps * forwardDt;

    // Check fun road boost pads between gates
    for (const pad of this.track.boostPads) {
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
      if (
        pad.cooldown <= 0 &&
        prevDist < pad.distance &&
        this.trackDistance >= pad.distance &&
        Math.abs(this.laneOffset - pad.laneOffset) < pad.width
      ) {
        pad.cooldown = 3.0;
        this.boostTimer = Math.max(this.boostTimer, 1.35);
        this.cameraShake = Math.max(this.cameraShake, 0.24);
        this.ui.triggerBoostFlash();
        this.car.spawnCelebrationBurst(14);
        this.audio.playSfx('boost');
      }
    }

    // Check gate crossings
    for (const gate of this.gates.gates) {
      if (!gate.passed && prevDist < gate.distance && this.trackDistance >= gate.distance) {
        this.handleGateCrossed(gate);
      }
    }

    // Check seamless lap completion
    if (this.trackDistance >= this.track.length) {
      this.trackDistance -= this.track.length;
      if (this.lap >= TOTAL_LAPS) {
        this.enterResults();
        return;
      }
      this.questionOffset += (LAP_GATE_FRACS[this.lap]?.length ?? 0);
      this.lap += 1;
      if (this.lap > this.records.bestLap) {
        this.records.bestLap = this.lap;
      }
      this.gates.setupForLap(this.lap, this.questionOffset, this.raceQuestions);
      this.audio.playSfx('lap');
      this.persistState();

      const isFinal = this.lap === TOTAL_LAPS;
      const lapFirstGate = this.gates.getNextGate();
      this.ui.showToast(
        isFinal ? '🔥 ファイナルラップ！' : `🏁 ラップ ${this.lap} / ${TOTAL_LAPS}`,
        isFinal ? 'あと 2もん！ ゴールへ ダッシュ！' : 'いいちょうし！ このまま ゴー！',
        'info'
      );
      this.ui.updateMathBanner(
        lapFirstGate?.problem ?? null,
        lapFirstGate?.questionNumber ?? TOTAL_QUESTIONS,
        TOTAL_QUESTIONS,
        isFinal
      );
    }

    this.positionCarOnTrack();
    const displaySpeedMps = this.speedMps * this.slowMoFactor;
    const isBoostingNow = this.boostTimer > 0 && !isSlowMoActive;
    this.car.updateVisuals(dt, displaySpeedMps, steer, isBoostingNow, this.spinAngle);

    // Speed lines intensity scales with speed and flares brightly on boost!
    const speedIntensity = isSlowMoActive
      ? 0
      : isBoostingNow
        ? 1.0
        : THREE.MathUtils.clamp((displaySpeedMps - 28) / 26, 0.12, 0.55);
    this.ui.updateSpeedLines(dt, speedIntensity, isBoostingNow);

    // Update engine audio & HUD
    this.audio.updateEngine(true, displaySpeedMps / 30);
    this.ui.updateHud(this.lap, TOTAL_LAPS, this.coins, this.streak, displaySpeedMps * 4.5, isBoostingNow);

    // Update chase camera
    this.updateChaseCamera(dt, steer, isSlowMoActive, isBoostingNow, displaySpeedMps);
    this.syncGameHandle();
  }

  private handleGateCrossed(gate: (typeof this.gates.gates)[number]): void {
    const chosenLane: 0 | 1 = this.laneOffset < 0 ? 0 : 1;
    const isCorrect = chosenLane === gate.problem.correctLane;
    this.gates.markGateResult(gate, chosenLane, isCorrect);

    if (isCorrect) {
      this.streak += 1;
      this.bestStreakThisRace = Math.max(this.bestStreakThisRace, this.streak);
      const earned = BASE_CORRECT_COINS;
      this.coins += earned;
      this.raceCoinsEarned += earned;
      this.raceCorrectCount += 1;
      this.score += 100 + Math.min(100, (this.streak - 1) * 20);
      this.records.totalCorrect += 1;
      if (this.score > this.records.highScore) {
        this.records.highScore = this.score;
      }
      this.slowMoFactor = 1.0;
      this.boostTimer = 2.0;
      this.cameraShake = 0.32;

      this.car.spawnCelebrationBurst(32);
      this.ui.triggerBoostFlash();
      this.audio.playSfx('correct');
      this.audio.playSfx('boost');
      this.persistState();

      const main = this.streak >= 3 ? '🔥 HYPER BOOST!!' : '🚀 SUPER BOOST!!';
      const sub =
        this.streak >= 2
          ? `⭕ せいかい！ +${earned} コイン（${this.streak}れんぞく！）`
          : `⭕ せいかい！ +${earned} コイン！`;
      this.ui.showToast(main, sub, 'boost');
    } else {
      this.streak = 0;
      this.spinoutTimer = 0.9;
      this.boostTimer = 0;
      this.cameraShake = 0.35;

      this.car.spawnSpinoutSmoke(14);
      this.audio.playSfx('wrong');
      const explain = gate.problem.explanation
        ? `　${gate.problem.explanation}`
        : '';
      this.ui.showToast('✕ ざんねん！', `こたえは「${gate.problem.answer}」だよ！${explain}`, 'bad');
    }

    const nextGate = this.gates.getNextGate();
    this.ui.updateMathBanner(
      nextGate?.problem ?? null,
      nextGate ? nextGate.questionNumber : TOTAL_QUESTIONS,
      TOTAL_QUESTIONS,
      this.lap === TOTAL_LAPS
    );
  }

  private positionCarOnTrack(): void {
    const s = this.track.sample(this.trackDistance);
    const pos = s.position.clone().addScaledVector(s.right, this.laneOffset);
    this.car.root.position.copy(pos);

    const lookAtPt = pos.clone().add(s.tangent);
    this.car.root.lookAt(lookAtPt);

    const [ox, oy, oz] = this.activeTheme.sunOffset;
    this.sunLight.position.set(pos.x + ox, pos.y + oy, pos.z + oz);
    this.sunLight.target.position.copy(pos);
    this.sunLight.target.updateMatrixWorld();
  }

  private updateChaseCamera(
    dt: number,
    steer: number,
    isSlowMoActive: boolean,
    isBoostingNow: boolean,
    displaySpeedMps: number
  ): void {
    const s = this.track.sample(this.trackDistance);
    const carPos = this.car.root.position;

    // Pull camera back and slightly lower on boost for exhilarating arcade sense of speed
    const backDist = isBoostingNow ? 9.1 : isSlowMoActive ? 7.5 : 7.8;
    const height = isBoostingNow ? 3.2 : isSlowMoActive ? 3.85 : 3.5;
    const desiredPos = carPos
      .clone()
      .addScaledVector(s.tangent, -backDist)
      .addScaledVector(s.up, height)
      .addScaledVector(s.right, steer * 0.72);

    const desiredLook = carPos
      .clone()
      .addScaledVector(s.tangent, isSlowMoActive ? 18 : isBoostingNow ? 16 : 14)
      .addScaledVector(s.up, 2.0);

    const lerpAlpha = Math.min(1, dt * (isBoostingNow ? 10.5 : 8.5));
    this.camPos.lerp(desiredPos, lerpAlpha);
    this.camLook.lerp(desiredLook, lerpAlpha);

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.5);
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * this.cameraShake,
        this.camPos.y + (Math.random() - 0.5) * this.cameraShake,
        this.camPos.z
      );
    } else {
      this.camera.position.copy(this.camPos);
    }

    // Dynamic FOV: narrows in slow-mo for focus, kicks dramatically wide during boost!
    const speedFovAdd = THREE.MathUtils.clamp((displaySpeedMps - 30) * 0.28, 0, 6);
    const targetFov = isSlowMoActive ? 56 : isBoostingNow ? 84 : 65 + speedFovAdd;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * (isBoostingNow ? 9 : 6)));
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.camLook);
  }

  private snapChaseCamera(): void {
    const s = this.track.sample(this.trackDistance);
    const carPos = this.car.root.position;
    this.camPos
      .copy(carPos)
      .addScaledVector(s.tangent, -7.8)
      .addScaledVector(s.up, 3.5);
    this.camLook
      .copy(carPos)
      .addScaledVector(s.tangent, 14)
      .addScaledVector(s.up, 2.0);
    this.camera.fov = 65;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private snapShowcaseCamera(radius: number, height: number, lateralBias = 0): void {
    const carPos = this.car.root.position;
    this.camPos.set(
      carPos.x + Math.sin(this.showcaseAngle) * radius,
      carPos.y + height,
      carPos.z + Math.cos(this.showcaseAngle) * radius
    );
    const camRight = new THREE.Vector3(Math.cos(this.showcaseAngle), 0, -Math.sin(this.showcaseAngle));
    this.camLook.copy(carPos).add(new THREE.Vector3(0, 1.0, 0)).addScaledVector(camRight, lateralBias);
    this.camera.fov = 54;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateShowcaseCamera(dt: number, radius: number, height: number, lateralBias = 0): void {
    const carPos = this.car.root.position;
    const desiredPos = new THREE.Vector3(
      carPos.x + Math.sin(this.showcaseAngle) * radius,
      carPos.y + height,
      carPos.z + Math.cos(this.showcaseAngle) * radius
    );
    const camRight = new THREE.Vector3(Math.cos(this.showcaseAngle), 0, -Math.sin(this.showcaseAngle));
    const desiredLook = carPos.clone().add(new THREE.Vector3(0, 1.0, 0)).addScaledVector(camRight, lateralBias);

    this.camPos.lerp(desiredPos, Math.min(1, dt * 6));
    this.camLook.lerp(desiredLook, Math.min(1, dt * 6));
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, Math.min(1, dt * 5));
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private tick = (time: number): void => {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: this.screen,
        score: this.score,
        lives: 3,
        lap: this.lap,
        totalLaps: TOTAL_LAPS,
        coins: this.coins,
        streak: this.streak,
        speedKmh: 0,
        slowMoFactor: this.slowMoFactor,
        boosting: false,
        gateIndex: 0,
        totalGates: LAP_GATE_FRACS[1].length,
        questionNumber: 1,
        totalQuestions: TOTAL_QUESTIONS,
        courseId: this.activeTheme.id,
        courseName: this.activeTheme.name,
        currentProblem: '',
        correctLane: 0,
        player: { x: 0, y: 0, z: 0, laneOffset: 0, trackDistance: 0 },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        const fixedDt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(fixedDt);
        }
        this.renderer.render(this.scene, this.camera);
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      openShopNow: () => {
        this.coins = Math.max(this.coins, 40);
        this.enterShop();
      },
      steerToCorrectGate: () => {
        const nextGate = this.gates.getNextGate();
        if (nextGate) {
          this.laneOffset = nextGate.problem.correctLane === 0 ? -LANE_OFFSET : LANE_OFFSET;
          this.positionCarOnTrack();
          this.syncGameHandle();
        }
      },
      cancelSlowMo: () => this.tryCancelSlowMo(),
    };
  }

  private syncGameHandle(): void {
    if (!window.game) return;
    const nextGate = this.gates.getNextGate();
    const st = window.game.state;
    st.screen = this.screen;
    st.score = this.score;
    st.lap = this.lap;
    st.totalLaps = TOTAL_LAPS;
    st.coins = this.coins;
    st.streak = this.streak;
    st.speedKmh = Math.round(this.speedMps * this.slowMoFactor * 4.5);
    st.slowMoFactor = Math.round(this.slowMoFactor * 100) / 100;
    st.boosting = this.boostTimer > 0 && this.slowMoFactor >= 0.78;
    st.gateIndex = nextGate ? nextGate.index : this.gates.gates.length;
    st.totalGates = this.gates.gates.length;
    st.questionNumber = nextGate ? nextGate.questionNumber : TOTAL_QUESTIONS;
    st.totalQuestions = TOTAL_QUESTIONS;
    st.courseId = this.activeTheme.id;
    st.courseName = this.activeTheme.name;
    st.currentProblem = nextGate ? nextGate.problem.displayText : '';
    st.correctLane = nextGate ? nextGate.problem.correctLane : 0;
    st.player.x = Math.round(this.car.root.position.x * 100) / 100;
    st.player.y = Math.round(this.car.root.position.y * 100) / 100;
    st.player.z = Math.round(this.car.root.position.z * 100) / 100;
    st.player.laneOffset = Math.round(this.laneOffset * 100) / 100;
    st.player.trackDistance = Math.round(this.trackDistance * 100) / 100;
  }
}

const app = new SansuRushGame();
app.init().catch((err) => {
  console.error('SansuRush init failed:', err);
});
