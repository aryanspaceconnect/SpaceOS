import React from 'react';
import {
  FolderOpen,
  Terminal,
  Code2,
  Globe,
  Server,
  Boxes,
  Activity,
  Settings,
} from 'lucide-react';
import { useWindowStore, type AppId } from '../state/windowStore';

interface DockItemDef {
  id: AppId;
  label: string;
  bg: string;
  icon: React.ReactNode;
}

const ITEMS: DockItemDef[] = [
  { id: 'finder', label: 'Finder', bg: 'linear-gradient(145deg,#38bdf8,#0284c7)', icon: <FolderOpen size={22} /> },
  { id: 'terminal', label: 'Terminal', bg: 'linear-gradient(145deg,#334155,#0f172a)', icon: <Terminal size={22} /> },
  { id: 'editor', label: 'Code Editor', bg: 'linear-gradient(145deg,#6366f1,#4338ca)', icon: <Code2 size={22} /> },
  { id: 'browser', label: 'Browser (Isolated)', bg: 'linear-gradient(145deg,#0ea5e9,#2563eb)', icon: <Globe size={22} /> },
  { id: 'vms', label: 'VM Manager', bg: 'linear-gradient(145deg,#10b981,#047857)', icon: <Server size={22} /> },
  { id: 'apps', label: 'App Hub', bg: 'linear-gradient(145deg,#a855f7,#7e22ce)', icon: <Boxes size={22} /> },
  { id: 'monitor', label: 'Activity Monitor', bg: 'linear-gradient(145deg,#f59e0b,#d97706)', icon: <Activity size={22} /> },
  { id: 'settings', label: 'Settings', bg: 'linear-gradient(145deg,#64748b,#334155)', icon: <Settings size={22} /> },
];

export const Dock: React.FC = () => {
  const { windows, openWindow, restoreWindow } = useWindowStore();

  const handleLaunch = (item: DockItemDef) => {
    if (item.id === 'browser') {
      if (window.SpaceOsBridge) {
        window.SpaceOsBridge.openBrowser('https://duckduckgo.com');
        return;
      }
      openWindow('browser', 'Isolated Browser', {}, window.innerWidth, window.innerHeight);
      return;
    }
    const minimized = windows.find((w) => w.appId === item.id && w.minimized);
    if (minimized) {
      restoreWindow(minimized.id);
      return;
    }
    openWindow(item.id, item.label, {}, window.innerWidth, window.innerHeight);
  };

  return (
    <div className="dock-wrap">
      <nav className="dock" aria-label="SpaceOS Dock">
        {ITEMS.map((item) => {
          const isOpen = windows.some((w) => w.appId === item.id);
          return (
            <button
              key={item.id}
              className="dock-item"
              style={{ background: item.bg }}
              title={item.label}
              aria-label={item.label}
              onClick={() => handleLaunch(item)}
            >
              {item.icon}
              {isOpen && <span className="dock-dot" />}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
