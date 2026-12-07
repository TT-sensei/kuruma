import * as THREE from 'three';

export type CourseThemeId = 'grassland' | 'canyon' | 'neon_city' | 'alpine' | 'beach';

export interface CourseTheme {
  id: CourseThemeId;
  name: string;
  icon: string;
  skyColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunOffset: [number, number, number];
  groundColor: number;
  useGrassTexture: boolean;
  roadTint: number;
  postColorA: number;
  postColorB: number;
  postEmissive: boolean;
  archPillarColor: number;
  cloudColor: number;
  points: [number, number, number][];
  boostPads: { frac: number; laneOffset: number }[];
}

export const COURSE_THEMES: CourseTheme[] = [
  {
    id: 'grassland',
    name: 'サニー草原サーキット',
    icon: '🌿',
    skyColor: 0x63c5ff,
    fogColor: 0x8fd6ff,
    fogNear: 130,
    fogFar: 380,
    hemiSky: 0xcbeeff,
    hemiGround: 0x4fb355,
    hemiIntensity: 1.7,
    sunColor: 0xfff6dc,
    sunIntensity: 2.7,
    sunOffset: [28, 52, 20],
    groundColor: 0xffffff,
    useGrassTexture: true,
    roadTint: 0xffffff,
    postColorA: 0xff3b4e,
    postColorB: 0xffffff,
    postEmissive: false,
    archPillarColor: 0x1e90ff,
    cloudColor: 0xffffff,
    // Brisk ~700m flowing circuit with sweeping S-curves and gentle crests
    points: [
      [0, 0.15, 0],
      [0, 0.15, 82],
      [34, 1.8, 152],
      [112, 3.0, 178],
      [186, 1.4, 140],
      [216, 0.6, 65],
      [196, 2.2, -18],
      [136, 1.4, -84],
      [54, 0.8, -104],
      [-16, 0.3, -64],
    ],
    boostPads: [
      { frac: 0.11, laneOffset: 0 },
      { frac: 0.42, laneOffset: 2.2 },
      { frac: 0.72, laneOffset: -2.0 },
    ],
  },
  {
    id: 'canyon',
    name: 'サンセット キャニオン',
    icon: '🏜️',
    skyColor: 0xff8c42,
    fogColor: 0xffb36b,
    fogNear: 120,
    fogFar: 360,
    hemiSky: 0xffd1a3,
    hemiGround: 0xb85228,
    hemiIntensity: 1.6,
    sunColor: 0xffcf70,
    sunIntensity: 3.0,
    sunOffset: [-35, 28, 30],
    groundColor: 0xd97843,
    useGrassTexture: false,
    roadTint: 0xf5dfcc,
    postColorA: 0xffa600,
    postColorB: 0xfff0c2,
    postEmissive: false,
    archPillarColor: 0xe85d04,
    cloudColor: 0xffd6a5,
    // Fast canyon hairpin & elevated ridge loop (~720m)
    points: [
      [0, 0.15, 0],
      [0, 0.4, 88],
      [-28, 2.6, 165],
      [38, 4.2, 210],
      [126, 2.8, 188],
      [184, 1.0, 118],
      [162, 0.5, 34],
      [188, 2.4, -46],
      [118, 1.8, -102],
      [32, 0.6, -86],
    ],
    boostPads: [
      { frac: 0.12, laneOffset: -1.8 },
      { frac: 0.45, laneOffset: 0 },
      { frac: 0.76, laneOffset: 2.2 },
    ],
  },
  {
    id: 'neon_city',
    name: 'ネオンナイト ハイウェイ',
    icon: '🌃',
    skyColor: 0x0b102c,
    fogColor: 0x161d4a,
    fogNear: 110,
    fogFar: 340,
    hemiSky: 0x5c7cff,
    hemiGround: 0x1d1438,
    hemiIntensity: 1.35,
    sunColor: 0x99d6ff,
    sunIntensity: 1.8,
    sunOffset: [22, 46, -24],
    groundColor: 0x141830,
    useGrassTexture: false,
    roadTint: 0xaab8dc,
    postColorA: 0x00f5ff,
    postColorB: 0xff2ef5,
    postEmissive: true,
    archPillarColor: 0x00e5ff,
    cloudColor: 0x2f3b78,
    // High-speed urban expressway with long straights and sweeping curves (~730m)
    points: [
      [0, 0.15, 0],
      [0, 0.15, 96],
      [22, 1.4, 178],
      [104, 2.8, 206],
      [194, 2.4, 166],
      [222, 0.8, 84],
      [178, 0.4, 4],
      [148, 1.8, -78],
      [68, 1.2, -106],
      [-12, 0.25, -62],
    ],
    boostPads: [
      { frac: 0.10, laneOffset: 0 },
      { frac: 0.40, laneOffset: -2.2 },
      { frac: 0.74, laneOffset: 2.0 },
    ],
  },
  {
    id: 'alpine',
    name: 'スノー アルプス',
    icon: '❄️',
    skyColor: 0x9bdcff,
    fogColor: 0xd9f2ff,
    fogNear: 120,
    fogFar: 350,
    hemiSky: 0xeef9ff,
    hemiGround: 0x9cc4e8,
    hemiIntensity: 1.85,
    sunColor: 0xffffff,
    sunIntensity: 2.5,
    sunOffset: [32, 48, 18],
    groundColor: 0xeef6ff,
    useGrassTexture: false,
    roadTint: 0xdce8f5,
    postColorA: 0x1e90ff,
    postColorB: 0xffffff,
    postEmissive: false,
    archPillarColor: 0x0096ff,
    cloudColor: 0xffffff,
    // Rolling mountain rollercoaster circuit (~710m)
    points: [
      [0, 0.15, 0],
      [0, 0.8, 80],
      [42, 3.6, 148],
      [124, 5.2, 162],
      [196, 2.2, 118],
      [212, 0.4, 38],
      [158, 2.8, -32],
      [104, 3.8, -96],
      [26, 1.4, -100],
      [-20, 0.4, -56],
    ],
    boostPads: [
      { frac: 0.13, laneOffset: 1.8 },
      { frac: 0.44, laneOffset: -1.8 },
      { frac: 0.75, laneOffset: 0 },
    ],
  },
  {
    id: 'beach',
    name: 'トロピカル ビーチ',
    icon: '🌴',
    skyColor: 0x3ec8ff,
    fogColor: 0x8ce2ff,
    fogNear: 135,
    fogFar: 390,
    hemiSky: 0xd6f4ff,
    hemiGround: 0xf4d38b,
    hemiIntensity: 1.8,
    sunColor: 0xfff8db,
    sunIntensity: 2.9,
    sunOffset: [26, 56, 28],
    groundColor: 0xf5d78e,
    useGrassTexture: false,
    roadTint: 0xffffff,
    postColorA: 0xff6b6b,
    postColorB: 0x2ec4b6,
    postEmissive: false,
    archPillarColor: 0x00b4d8,
    cloudColor: 0xffffff,
    // Wide coastal sweeper with gentle seaside bends (~700m)
    points: [
      [0, 0.15, 0],
      [0, 0.15, 86],
      [28, 1.0, 162],
      [106, 1.8, 192],
      [182, 1.2, 152],
      [208, 0.5, 72],
      [186, 0.9, -14],
      [126, 1.4, -84],
      [48, 0.7, -98],
      [-14, 0.25, -58],
    ],
    boostPads: [
      { frac: 0.11, laneOffset: 0 },
      { frac: 0.43, laneOffset: 2.0 },
      { frac: 0.73, laneOffset: -2.0 },
    ],
  },
];

export function pickRandomTheme(excludeId?: CourseThemeId): CourseTheme {
  const candidates = excludeId
    ? COURSE_THEMES.filter((t) => t.id !== excludeId)
    : COURSE_THEMES;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function buildThemeVectors(theme: CourseTheme): THREE.Vector3[] {
  return theme.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
}
