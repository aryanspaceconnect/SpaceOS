import React, { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, Lock, HardDrive, Cpu, Sparkles } from 'lucide-react';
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
  const activeLabel = activeWin ? activeWin.title.split('—')[0].trim() : 'Finder';

  return (
    <header className="menubar">
      <div className="menubar-group" style={{ position: 'relative' }}>
        <button
          className="menu-btn"
          style={{ fontWeight: 700 }}
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="SpaceOS Menu"
        >
          <Sparkles size={13} color="#38bdf8" />
          SpaceOS
        </button>
        {menuOpen && (
          <div
            className="modal-card"
            style={{
              position: 'absolute',
              top: 28,
              left: 0,
              width: 220,
              padding: 6,
              borderRadius: 10,
              zIndex: 9999,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
            onMouseLeave={() => setMenuOpen(false)}
          >
            <button
              className="menu-btn"
              onClick={() => {
                setMenuOpen(false);
                openWindow('settings', 'Settings');
              }}
            >
              System Settings…
            </button>
            <button
              className="menu-btn"
              onClick={() => {
                setMenuOpen(false);
                onOpenSetup();
              }}
            >
              Setup Assistant / OS Packs…
            </button>
            <button
              className="menu-btn"
              onClick={() => {
                setMenuOpen(false);
                openWindow('monitor', 'Activity Monitor');
              }}
            >
              Activity Monitor
            </button>
            <div style={{ height: 1, background: 'var(--glass-border)', margin: '3px 4px' }} />
            <button
              className="menu-btn"
              onClick={() => {
                setMenuOpen(false);
                setLocked(true);
              }}
            >
              <Lock size={12} /> Lock Desktop
            </button>
          </div>
        )}
        <span style={{ fontWeight: 600, fontSize: 12.5 }}>{activeLabel}</span>
        <button className="menu-btn" onClick={() => openWindow('finder', 'Finder')}>
          File
        </button>
        <button className="menu-btn" onClick={() => openWindow('terminal', 'Terminal — bash')}>
          Shell
        </button>
        <button className="menu-btn" onClick={() => openWindow('vms', 'VM Manager')}>
          VMs
        </button>
      </div>

      <div className="menubar-group">
        <span
          className="menu-btn"
          title={engineOnline ? 'Isolated Linux Engine Connected' : 'UI Preview / Offline Mode'}
          onClick={() => openWindow('monitor', 'Activity Monitor')}
        >
          <span
            className="status-dot"
            style={{ background: engineOnline ? '#28c840' : '#f59e0b' }}
          />
          {engineOnline ? 'Linux Ready' : 'Preview'}
        </span>
        {stats && (
          <>
            <span className="menu-btn" onClick={() => openWindow('monitor', 'Activity Monitor')}>
              <Cpu size={12} /> {(stats.memUsedMb / 1024).toFixed(1)}/{(stats.memTotalMb / 1024).toFixed(0)}G
            </span>
            <span className="menu-btn" onClick={() => openWindow('monitor', 'Activity Monitor')}>
              <HardDrive size={12} /> {(stats.diskUsedMb / 1024).toFixed(1)}G
            </span>
          </>
        )}
        <button
          className="menu-btn"
          onClick={() => setSpotlightOpen(true)}
          aria-label="Spotlight Search"
        >
          <Search size={13} />
        </button>
        <button
          className="menu-btn"
          onClick={() => setControlCenterOpen(!controlCenterOpen)}
          aria-label="Control Center"
        >
          <SlidersHorizontal size={13} />
        </button>
        <span style={{ fontSize: 12, fontWeight: 500, minWidth: 44, textAlign: 'right' }}>
          {clock}
        </span>
      </div>
    </header>
  );
};

function formatClock(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
