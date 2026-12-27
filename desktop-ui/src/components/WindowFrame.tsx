import React, { useRef } from 'react';
import { Columns2 } from 'lucide-react';
import { useWindowStore, type DesktopWindow } from '../state/windowStore';

interface WindowFrameProps {
  win: DesktopWindow;
  children: React.ReactNode;
}

export const WindowFrame: React.FC<WindowFrameProps> = ({ win, children }) => {
  const {
    activeId,
    focusWindow,
    closeWindow,
    minimizeWindow,
    toggleMaximizeWindow,
    moveResizeWindow,
    snapWindow,
  } = useWindowStore();

  const dragRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origin: DesktopWindow['rect'];
  } | null>(null);

  if (win.minimized) return null;

  const isActive = activeId === win.id;

  const startDrag = (mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    focusWindow(win.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origin: { ...win.rect },
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (d.mode === 'move') {
      moveResizeWindow(win.id, {
        ...d.origin,
        x: Math.min(Math.max(0, d.origin.x + dx), Math.max(0, vw - 120)),
        y: Math.min(Math.max(28, d.origin.y + dy), Math.max(28, vh - 48)),
      });
    } else {
      moveResizeWindow(win.id, {
        ...d.origin,
        width: Math.max(340, Math.min(vw - d.origin.x, d.origin.width + dx)),
        height: Math.max(240, Math.min(vh - d.origin.y, d.origin.height + dy)),
      });
    }
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <section
      className="win-frame"
      style={{
        left: win.rect.x,
        top: win.rect.y,
        width: win.rect.width,
        height: win.rect.height,
        zIndex: win.zIndex,
        opacity: isActive ? 1 : 0.96,
      }}
      onPointerDown={() => {
        if (!isActive) focusWindow(win.id);
      }}
    >
      <div
        className="win-titlebar"
        onPointerDown={startDrag('move')}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={() => toggleMaximizeWindow(win.id, window.innerWidth, window.innerHeight)}
      >
        <div className="traffic-lights">
          <button
            className="tl tl-close"
            aria-label="Close window"
            onClick={() => closeWindow(win.id)}
          />
          <button
            className="tl tl-min"
            aria-label="Minimize window"
            onClick={() => minimizeWindow(win.id)}
          />
          <button
            className="tl tl-max"
            aria-label="Maximize window"
            onClick={() => toggleMaximizeWindow(win.id, window.innerWidth, window.innerHeight)}
          />
        </div>
        <div className="win-title">{win.title}</div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className="menu-btn"
            title="Tile Left"
            onClick={() => snapWindow(win.id, 'left', window.innerWidth, window.innerHeight)}
          >
            <Columns2 size={12} />
          </button>
          <button
            className="menu-btn"
            title="Tile Right"
            onClick={() => snapWindow(win.id, 'right', window.innerWidth, window.innerHeight)}
            style={{ transform: 'scaleX(-1)' }}
          >
            <Columns2 size={12} />
          </button>
        </div>
      </div>

      <div className="win-body">{children}</div>

      <div
        className="win-resize-se"
        onPointerDown={startDrag('resize')}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      />
    </section>
  );
};
