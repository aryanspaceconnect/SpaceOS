import { create } from 'zustand';

export type AppId =
  | 'finder'
  | 'terminal'
  | 'editor'
  | 'browser'
  | 'vms'
  | 'apps'
  | 'monitor'
  | 'settings';

export type SnapZone = 'left' | 'right' | 'full';

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopWindow {
  id: string;
  appId: AppId;
  title: string;
  rect: WindowRect;
  preMaximizeRect?: WindowRect;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
  props: Record<string, unknown>;
}

export const MENU_BAR_HEIGHT = 28;
export const DOCK_RESERVE_HEIGHT = 72;
const MIN_WIDTH = 340;
const MIN_HEIGHT = 240;

const DEFAULT_SIZES: Record<AppId, { width: number; height: number }> = {
  finder: { width: 780, height: 500 },
  terminal: { width: 740, height: 460 },
  editor: { width: 820, height: 520 },
  browser: { width: 800, height: 520 },
  vms: { width: 760, height: 490 },
  apps: { width: 780, height: 520 },
  monitor: { width: 680, height: 460 },
  settings: { width: 740, height: 520 },
};

let seq = 1;

function clampRect(rect: WindowRect, vw: number, vh: number): WindowRect {
  const maxW = Math.max(MIN_WIDTH, vw);
  const maxH = Math.max(MIN_HEIGHT, vh - MENU_BAR_HEIGHT);
  const width = Math.min(Math.max(rect.width, MIN_WIDTH), maxW);
  const height = Math.min(Math.max(rect.height, MIN_HEIGHT), maxH);
  const x = Math.min(Math.max(0, rect.x), Math.max(0, vw - 120));
  const y = Math.min(Math.max(MENU_BAR_HEIGHT, rect.y), Math.max(MENU_BAR_HEIGHT, vh - 48));
  return { x, y, width, height };
}

interface WindowState {
  windows: DesktopWindow[];
  nextZ: number;
  activeId: string | null;
  openWindow: (
    appId: AppId,
    title: string,
    props?: Record<string, unknown>,
    vw?: number,
    vh?: number
  ) => string;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleMaximizeWindow: (id: string, vw: number, vh: number) => void;
  moveResizeWindow: (id: string, rect: WindowRect) => void;
  snapWindow: (id: string, zone: SnapZone, vw: number, vh: number) => void;
  clampAllToViewport: (vw: number, vh: number) => void;
}

export const useWindowStore = create<WindowState>((set, get) => ({
  windows: [],
  nextZ: 10,
  activeId: null,

  openWindow: (appId, title, props = {}, vw = 1280, vh = 854) => {
    const existing =
      appId === 'finder' || appId === 'monitor' || appId === 'settings' || appId === 'vms' || appId === 'apps'
        ? get().windows.find((w) => w.appId === appId)
        : undefined;
    if (existing) {
      get().restoreWindow(existing.id);
      return existing.id;
    }

    const id = `${appId}-${seq++}`;
    const size = DEFAULT_SIZES[appId];
    const offset = (get().windows.length % 6) * 28;
    const raw: WindowRect = {
      x: Math.max(16, Math.round((vw - size.width) / 2) + offset - 40),
      y: Math.max(MENU_BAR_HEIGHT + 16, Math.round((vh - DOCK_RESERVE_HEIGHT - size.height) / 2) + offset - 20),
      width: size.width,
      height: size.height,
    };
    const rect = clampRect(raw, vw, vh);
    const zIndex = get().nextZ + 1;
    const win: DesktopWindow = {
      id,
      appId,
      title,
      rect,
      minimized: false,
      maximized: false,
      zIndex,
      props,
    };
    set((s) => ({
      windows: [...s.windows, win],
      nextZ: zIndex,
      activeId: id,
    }));
    return id;
  },

  closeWindow: (id) =>
    set((s) => {
      const remaining = s.windows.filter((w) => w.id !== id);
      const nextActive =
        s.activeId === id
          ? remaining
              .filter((w) => !w.minimized)
              .sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null
          : s.activeId;
      return { windows: remaining, activeId: nextActive };
    }),

  focusWindow: (id) =>
    set((s) => {
      const z = s.nextZ + 1;
      return {
        windows: s.windows.map((w) => (w.id === id ? { ...w, zIndex: z, minimized: false } : w)),
        nextZ: z,
        activeId: id,
      };
    }),

  minimizeWindow: (id) =>
    set((s) => {
      const windows = s.windows.map((w) => (w.id === id ? { ...w, minimized: true } : w));
      const activeId =
        s.activeId === id
          ? windows
              .filter((w) => !w.minimized)
              .sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null
          : s.activeId;
      return { windows, activeId };
    }),

  restoreWindow: (id) =>
    set((s) => {
      const z = s.nextZ + 1;
      return {
        windows: s.windows.map((w) => (w.id === id ? { ...w, minimized: false, zIndex: z } : w)),
        nextZ: z,
        activeId: id,
      };
    }),

  toggleMaximizeWindow: (id, vw, vh) =>
    set((s) => {
      const availH = Math.max(MIN_HEIGHT, vh - MENU_BAR_HEIGHT - DOCK_RESERVE_HEIGHT);
      return {
        windows: s.windows.map((w) => {
          if (w.id !== id) return w;
          if (w.maximized) {
            return {
              ...w,
              maximized: false,
              rect: clampRect(w.preMaximizeRect ?? w.rect, vw, vh),
              preMaximizeRect: undefined,
            };
          }
          return {
            ...w,
            maximized: true,
            preMaximizeRect: w.rect,
            rect: { x: 0, y: MENU_BAR_HEIGHT, width: vw, height: availH },
          };
        }),
      };
    }),

  moveResizeWindow: (id, rect) =>
    set((s) => ({
      windows: s.windows.map((w) => (w.id === id ? { ...w, rect, maximized: false } : w)),
    })),

  snapWindow: (id, zone, vw, vh) =>
    set((s) => {
      const availH = Math.max(MIN_HEIGHT, vh - MENU_BAR_HEIGHT - DOCK_RESERVE_HEIGHT);
      const halfW = Math.floor(vw / 2);
      const rect: WindowRect =
        zone === 'left'
          ? { x: 0, y: MENU_BAR_HEIGHT, width: halfW, height: availH }
          : zone === 'right'
            ? { x: halfW, y: MENU_BAR_HEIGHT, width: vw - halfW, height: availH }
            : { x: 0, y: MENU_BAR_HEIGHT, width: vw, height: availH };
      return {
        windows: s.windows.map((w) =>
          w.id === id ? { ...w, rect, minimized: false, maximized: zone === 'full' } : w
        ),
      };
    }),

  clampAllToViewport: (vw, vh) =>
    set((s) => ({
      windows: s.windows.map((w) => ({
        ...w,
        rect: clampRect(w.rect, vw, vh),
      })),
    })),
}));
