import { describe, it, expect, beforeEach } from 'vitest';
import { useWindowStore } from '../windowStore';

describe('windowStore', () => {
  beforeEach(() => {
    useWindowStore.setState({ windows: [], nextZ: 10, activeId: null });
  });

  it('opens a window, brings it to front, and increments z-index', () => {
    const store = useWindowStore.getState();
    const id1 = store.openWindow('finder', 'Finder', {}, 1200, 800);
    const id2 = store.openWindow('terminal', 'Terminal', {}, 1200, 800);

    const state = useWindowStore.getState();
    expect(state.windows).toHaveLength(2);
    expect(state.activeId).toBe(id2);
    const w1 = state.windows.find((w) => w.id === id1)!;
    const w2 = state.windows.find((w) => w.id === id2)!;
    expect(w2.zIndex).toBeGreaterThan(w1.zIndex);
  });

  it('minimizes and restores a window while preserving its rect', () => {
    const store = useWindowStore.getState();
    const id = store.openWindow('editor', 'Code Editor', {}, 1280, 854);
    store.moveResizeWindow(id, { x: 100, y: 80, width: 640, height: 480 });
    store.minimizeWindow(id);
    expect(useWindowStore.getState().windows[0].minimized).toBe(true);

    store.restoreWindow(id);
    const w = useWindowStore.getState().windows[0];
    expect(w.minimized).toBe(false);
    expect(w.rect).toEqual({ x: 100, y: 80, width: 640, height: 480 });
  });

  it('snaps window cleanly inside desktop area (28px menu bar, 72px dock)', () => {
    const store = useWindowStore.getState();
    const id = store.openWindow('finder', 'Finder', {}, 1200, 800);

    store.snapWindow(id, 'left', 1200, 800);
    expect(useWindowStore.getState().windows[0].rect).toEqual({
      x: 0,
      y: 28,
      width: 600,
      height: 700,
    });

    store.snapWindow(id, 'right', 1200, 800);
    expect(useWindowStore.getState().windows[0].rect).toEqual({
      x: 600,
      y: 28,
      width: 600,
      height: 700,
    });

    store.snapWindow(id, 'full', 1200, 800);
    expect(useWindowStore.getState().windows[0].rect).toEqual({
      x: 0,
      y: 28,
      width: 1200,
      height: 700,
    });
  });

  it('clamps off-screen window titlebars back inside shrunken IME viewport', () => {
    const store = useWindowStore.getState();
    const id = store.openWindow('terminal', 'Terminal', {}, 1200, 800);
    store.moveResizeWindow(id, { x: 1150, y: 760, width: 700, height: 500 });

    store.clampAllToViewport(800, 420);
    const w = useWindowStore.getState().windows[0];
    expect(w.rect.x).toBeLessThanOrEqual(800 - 120);
    expect(w.rect.x).toBeGreaterThanOrEqual(0);
    expect(w.rect.y).toBeGreaterThanOrEqual(28);
    expect(w.rect.y).toBeLessThanOrEqual(420 - 48);
  });
});
