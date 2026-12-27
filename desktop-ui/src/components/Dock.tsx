import React from 'react';
import { useWindowStore, type AppId } from '../state/windowStore';

interface DockItemDef {
  id: AppId;
  label: string;
  windowTitle: string;
}

const PRIMARY_ITEMS: DockItemDef[] = [
  { id: 'finder', label: 'Files', windowTitle: 'Files' },
  { id: 'terminal', label: 'Terminal', windowTitle: 'Terminal' },
  { id: 'editor', label: 'Editor', windowTitle: 'Code Editor' },
  { id: 'browser', label: 'Browser', windowTitle: 'Browser' },
];

const SYSTEM_ITEMS: DockItemDef[] = [
  { id: 'vms', label: 'VMs', windowTitle: 'Virtual Machines' },
  { id: 'apps', label: 'Services', windowTitle: 'Services' },
  { id: 'monitor', label: 'Activity', windowTitle: 'Activity Monitor' },
  { id: 'settings', label: 'Settings', windowTitle: 'System Settings' },
];

export const Dock: React.FC = () => {
  const { windows, activeId, openWindow, restoreWindow } = useWindowStore();

  const handleLaunch = (item: DockItemDef) => {
    if (item.id === 'browser') {
      if (window.SpaceOsBridge) {
        window.SpaceOsBridge.openBrowser('https://duckduckgo.com');
        return;
      }
      openWindow('browser', item.windowTitle, {}, window.innerWidth, window.innerHeight);
      return;
    }
    const minimized = windows.find((w) => w.appId === item.id && w.minimized);
    if (minimized) {
      restoreWindow(minimized.id);
      return;
    }
    openWindow(item.id, item.windowTitle, {}, window.innerWidth, window.innerHeight);
  };

  const renderItem = (item: DockItemDef) => {
    const isOpen = windows.some((w) => w.appId === item.id);
    const isActive = windows.some((w) => w.id === activeId && w.appId === item.id);
    return (
      <button
        key={item.id}
        className={`dock-item ${isActive ? 'dock-item-active' : ''}`}
        onClick={() => handleLaunch(item)}
      >
        {item.label}
        {isOpen && <span className="dock-dot" />}
      </button>
    );
  };

  return (
    <div className="dock-wrap">
      <nav className="dock" aria-label="SpaceOS Dock">
        {PRIMARY_ITEMS.map(renderItem)}
        <span className="dock-sep" />
        {SYSTEM_ITEMS.map(renderItem)}
      </nav>
    </div>
  );
};
