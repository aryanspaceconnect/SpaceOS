import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light';
export type WallpaperId = 'nebula' | 'aurora' | 'sequoia' | 'slate';

interface OsState {
  theme: ThemeMode;
  wallpaper: WallpaperId;
  uiScale: number;
  clipboardShared: boolean;
  locked: boolean;
  pinHash: string | null;
  spotlightOpen: boolean;
  controlCenterOpen: boolean;
  missionControlOpen: boolean;
  setupOpen: boolean;
  setTheme: (theme: ThemeMode) => void;
  setWallpaper: (wp: WallpaperId) => void;
  setUiScale: (scale: number) => void;
  setClipboardShared: (v: boolean) => void;
  setLocked: (v: boolean) => void;
  setPin: (pin: string | null) => void;
  setSpotlightOpen: (v: boolean) => void;
  setControlCenterOpen: (v: boolean) => void;
  setMissionControlOpen: (v: boolean) => void;
  setSetupOpen: (v: boolean) => void;
}

function loadPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`spaceos.${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function savePref<T>(key: string, val: T) {
  try {
    localStorage.setItem(`spaceos.${key}`, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

function simplePinDigest(pin: string): string {
  let h = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a:${(h >>> 0).toString(16)}`;
}

export function verifyPin(pin: string, stored: string | null): boolean {
  if (!stored) return true;
  return simplePinDigest(pin) === stored;
}

export const useOsStore = create<OsState>((set) => ({
  theme: loadPref<ThemeMode>('theme', 'dark'),
  wallpaper: loadPref<WallpaperId>('wallpaper', 'nebula'),
  // Default 110% tuned for Xiaomi Pad 7 11.2" 3:2 3200x2136 display
  uiScale: loadPref<number>('uiScale', 110),
  clipboardShared: loadPref<boolean>('clipboardShared', true),
  locked: false,
  pinHash: loadPref<string | null>('pinHash', null),
  spotlightOpen: false,
  controlCenterOpen: false,
  missionControlOpen: false,
  setupOpen: false,
  setTheme: (theme) => {
    savePref('theme', theme);
    set({ theme });
  },
  setWallpaper: (wallpaper) => {
    savePref('wallpaper', wallpaper);
    set({ wallpaper });
  },
  setUiScale: (uiScale) => {
    savePref('uiScale', uiScale);
    set({ uiScale });
  },
  setClipboardShared: (clipboardShared) => {
    savePref('clipboardShared', clipboardShared);
    set({ clipboardShared });
  },
  setLocked: (locked) => set({ locked }),
  setPin: (pin) => {
    const hash = pin ? simplePinDigest(pin) : null;
    savePref('pinHash', hash);
    set({ pinHash: hash });
  },
  setSpotlightOpen: (spotlightOpen) => set({ spotlightOpen }),
  setControlCenterOpen: (controlCenterOpen) => set({ controlCenterOpen }),
  setMissionControlOpen: (missionControlOpen) => set({ missionControlOpen }),
  setSetupOpen: (setupOpen) => set({ setupOpen }),
}));
