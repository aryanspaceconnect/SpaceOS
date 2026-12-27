import React, { useEffect, useState } from 'react';
import { useOsStore } from '../state/osStore';
import { useWindowStore } from '../state/windowStore';
import type { SystemStats } from '../api/client';

interface MenuBarProps {
  stats: SystemStats | null;
  engineOnline: boolean;
  onOpenSetup: () => void;
}

export const MenuBar: React.FC<MenuBarProps> = ({ stats, engineOnline, onOpenSetup }) => {
  const { setSpotlightOpen, controlCenterOpen, setControlCenterOpen, setLocked } = useOsStore();
  const { windows, activeId, openWindow } = useWindowStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [clock, setClock] = useState(() => formatClock());

  useEffect(() => {
    const id = setInterval(() => setClock(formatClock()), 15000);
    return () => clearInterval(id);
  }, []);

  const activeWin = windows.find((w) => w.id === activeId);
  const activeLabel = activeWin ? activeWin.title.split('—')[0].trim() : 'Files';

  return (
    <header className="menubar">
      <div className="menubar-group" style={{ position: 'relative' }}>
        <button
          className="menu-item menu-brand"
          onClick={() => setMenuOpen((v) => !v)}
        >
          SpaceOS
        </button>
        {menuOpen && (
          <div
            className="modal-card"
            style={{
              position: 'absolute',
              top: 32,
              left: 0,
              width: 224,
              padding: 6,
              borderRadius: 12,
              zIndex: 9999,
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
            }}
            onMouseLeave={() => setMenuOpen(false)}
          >
            <button
              className="sidebar-item"
              onClick={() => {
                setMenuOpen(false);
                openWindow('settings', 'System Settings');
              }}
            >
              System Settings…
            </button>
            <button
              className="sidebar-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenSetup();
              }}
            >
              Software Packs…
            </button>
            <button
              className="sidebar-item"
              onClick={() => {
                setMenuOpen(false);
                openWindow('monitor', 'Activity Monitor');
              }}
            >
              Activity Monitor
            </button>
            <div style={{ height: 0.5, background: 'var(--hairline)', margin: '4px 8px' }} />
            <button
              className="sidebar-item"
              onClick={() => {
                setMenuOpen(false);
                setLocked(true);
              }}
            >
              Lock Screen
            </button>
          </div>
        )}
        <span className="menu-item menu-active-app" style={{ cursor: 'default' }}>
          {activeLabel}
        </span>
        <button className="menu-item" onClick={() => openWindow('finder', 'Files')}>
          File
        </button>
        <button className="menu-item" onClick={() => openWindow('terminal', 'Terminal')}>
          Shell
        </button>
        <button className="menu-item" onClick={() => openWindow('vms', 'Virtual Machines')}>
          Machines
        </button>
        <button className="menu-item" onClick={() => openWindow('apps', 'Services')}>
          Services
        </button>
      </div>

      <div className="menubar-group">
        <button
          className="menu-item menu-status"
          onClick={() => openWindow('monitor', 'Activity Monitor')}
        >
          <span
            className="status-pill-dot"
            style={{ background: engineOnline ? 'var(--ok)' : 'var(--warn)' }}
          />
          {engineOnline ? 'Online' : 'Offline'}
        </button>
        {stats && (
          <button
            className="menu-item menu-status tabular"
            onClick={() => openWindow('monitor', 'Activity Monitor')}
          >
            {(stats.memUsedMb / 1024).toFixed(1)} GB
          </button>
        )}
        <button className="menu-item" onClick={() => setSpotlightOpen(true)}>
          Search
        </button>
        <button className="menu-item" onClick={() => setControlCenterOpen(!controlCenterOpen)}>
          Controls
        </button>
        <span className="menu-item tabular" style={{ cursor: 'default', paddingRight: 4 }}>
          {clock}
        </span>
      </div>
    </header>
  );
};

function formatClock(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
