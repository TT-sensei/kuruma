export type ScreenState = 'title' | 'playing' | 'shop' | 'gameover';

export type MathOp = '+' | '-' | '×' | '÷';

// 旧くるまスタディの問題（国語・算数・理科・社会の2択）をそのまま使う。
// 選択肢は数字とは限らないので、答え・選択肢とも文字列で持つ。
export interface MathProblem {
  subject: string;
  topic: string;
  explanation: string;
  answer: string;
  choices: [string, string];
  correctLane: 0 | 1;
  displayText: string;
  opName: string;
  questionNumber: number;
}

export type ShopCategory = 'paint' | 'wing' | 'exhaust' | 'tires' | 'turbo' | 'roof' | 'glow';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  price: number;
  perkLabel: string;
  speedBonus?: number;
  boostBonus?: number;
  colorHex?: string;
  icon?: string;
  meshKey?: string;
}

export interface CarCustomization {
  paintId: string;
  wingId: string;
  exhaustId: string;
  tiresId: string;
  turboId: string;
  roofId: string;
  glowId: string;
}

export interface SaveData {
  schemaVersion: number;
  highScore: number;
  bestLap: number;
  totalCorrect: number;
  totalPurchased: number;
  coins: number;
  ownedIds: string[];
  customization: CarCustomization;
}

export interface RaceResultSummary {
  lapsCompleted: number;
  totalLaps: number;
  correctCount: number;
  totalQuestions: number;
  coinsEarned: number;
  totalCoins: number;
  score: number;
  bestStreak: number;
  isNewHighScore: boolean;
}

export interface GameHandle {
  state: {
    screen: ScreenState;
    score: number;
    lives: number;
    lap: number;
    totalLaps: number;
    coins: number;
    streak: number;
    speedKmh: number;
    slowMoFactor: number;
    boosting: boolean;
    gateIndex: number;
    totalGates: number;
    questionNumber: number;
    totalQuestions: number;
    courseId: string;
    courseName: string;
    currentProblem: string;
    correctLane: number;
    player: {
      x: number;
      y: number;
      z: number;
      laneOffset: number;
      trackDistance: number;
    };
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  openShopNow(): void;
  steerToCorrectGate(): void;
  cancelSlowMo(): boolean;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?: (
          callback: (reason: string) => Record<string, unknown> | void,
          options?: { intervalMs?: number; key?: string }
        ) => () => void;
      };
      gamepad?: {
        setControls(controls: Record<string, unknown> | null): void;
      };
    };
  }
}
