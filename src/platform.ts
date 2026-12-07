import { DEFAULT_CUSTOMIZATION, DEFAULT_OWNED_IDS, getShopItem } from './catalog';
import { CarCustomization, SaveData } from './types';

const STORAGE_KEY = 'sansu_rush_records_v1';

const DEFAULT_SAVE: SaveData = {
  schemaVersion: 2,
  highScore: 0,
  bestLap: 1,
  totalCorrect: 0,
  totalPurchased: 0,
  coins: 0,
  ownedIds: [...DEFAULT_OWNED_IDS],
  customization: { ...DEFAULT_CUSTOMIZATION },
};

const memFallback = new Map<string, string>();

function readLocal(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    const m = memFallback.get(key);
    return m ? JSON.parse(m) : null;
  }
}

function writeLocal(key: string, value: unknown): void {
  const serialized = JSON.stringify(value);
  memFallback.set(key, serialized);
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Sandboxed iframe fallback already saved in memFallback
  }
}

function sanitizeCustomization(raw: unknown, owned: Set<string>): CarCustomization {
  const base = { ...DEFAULT_CUSTOMIZATION };
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<CarCustomization>;

  const pick = (val: unknown, fallback: string): string => {
    if (typeof val === 'string' && owned.has(val) && getShopItem(val)) {
      return val;
    }
    return fallback;
  };

  return {
    paintId: pick(r.paintId, base.paintId),
    wingId: pick(r.wingId, base.wingId),
    exhaustId: pick(r.exhaustId, base.exhaustId),
    tiresId: pick(r.tiresId, base.tiresId),
    turboId: pick(r.turboId, base.turboId),
    roofId: pick(r.roofId, base.roofId),
    glowId: pick(r.glowId, base.glowId),
  };
}

export async function loadRecords(): Promise<SaveData> {
  try {
    const storage = window.pillowfort?.storage;
    const raw = storage
      ? await Promise.race([
          storage.get<Partial<SaveData>>(STORAGE_KEY, null as unknown as Partial<SaveData>),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
        ])
      : (readLocal(STORAGE_KEY) as Partial<SaveData> | null);

    if (!raw || typeof raw !== 'object') {
      return {
        ...DEFAULT_SAVE,
        ownedIds: [...DEFAULT_OWNED_IDS],
        customization: { ...DEFAULT_CUSTOMIZATION },
      };
    }

    const ownedSet = new Set<string>(DEFAULT_OWNED_IDS);
    if (Array.isArray(raw.ownedIds)) {
      for (const id of raw.ownedIds) {
        if (typeof id === 'string' && getShopItem(id)) {
          ownedSet.add(id);
        }
      }
    }

    return {
      schemaVersion: 2,
      highScore: Number.isFinite(raw.highScore) ? Math.max(0, Number(raw.highScore)) : 0,
      bestLap: Number.isFinite(raw.bestLap) ? Math.max(1, Number(raw.bestLap)) : 1,
      totalCorrect: Number.isFinite(raw.totalCorrect) ? Math.max(0, Number(raw.totalCorrect)) : 0,
      totalPurchased: Number.isFinite(raw.totalPurchased) ? Math.max(0, Number(raw.totalPurchased)) : 0,
      coins: Number.isFinite(raw.coins) ? Math.max(0, Math.floor(Number(raw.coins))) : 0,
      ownedIds: Array.from(ownedSet),
      customization: sanitizeCustomization(raw.customization, ownedSet),
    };
  } catch {
    return {
      ...DEFAULT_SAVE,
      ownedIds: [...DEFAULT_OWNED_IDS],
      customization: { ...DEFAULT_CUSTOMIZATION },
    };
  }
}

export function saveRecords(data: SaveData): void {
  const storage = window.pillowfort?.storage;
  if (storage) {
    storage.set(STORAGE_KEY, data).catch(() => {});
  } else {
    writeLocal(STORAGE_KEY, data);
  }
}

export function registerAutoSave(getSnapshot: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({
        [STORAGE_KEY]: getSnapshot(),
      }),
      { intervalMs: 12000 }
    );
  }
  return () => {};
}

export function setTouchGamepadMode(mode: 'racing' | 'hidden'): void {
  if (mode === 'racing') {
    window.pillowfort?.gamepad?.setControls({
      dpad: 'arrows',
      a: { label: 'OK/解除', key: 'Space' },
    });
  } else {
    window.pillowfort?.gamepad?.setControls(null);
  }
}
