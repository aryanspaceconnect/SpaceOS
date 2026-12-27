import React, { useEffect, useState } from 'react';
import { useOsStore } from './state/osStore';
import { useWindowStore } from './state/windowStore';
import { getApiClient, type SystemStats } from './api/client';
import { MenuBar } from './components/MenuBar';
import { Dock } from './components/Dock';
import { WindowFrame } from './components/WindowFrame';
import { Spotlight } from './components/Spotlight';
import { ControlCenter } from './components/ControlCenter';
import { SetupAssistant } from './components/SetupAssistant';
import { LockScreen } from './components/LockScreen';
import { FinderApp } from './apps/FinderApp';
import { TerminalApp } from './apps/TerminalApp';
import { EditorApp } from './apps/EditorApp';
import { VmManagerApp } from './apps/VmManagerApp';
import { ProjectZeroApp } from './apps/ProjectZeroApp';
import { ActivityMonitorApp } from './apps/ActivityMonitorApp';
import { SettingsApp } from './apps/SettingsApp';

export const App: React.FC = () => {
  const { theme, wallpaper, uiScale, setSpotlightOpen, setSetupOpen } = useOsStore();
  const { windows, openWindow, clampAllToViewport } = useWindowStore();
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [online, setOnline] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (useWindowStore.getState().windows.length === 0) {
      openWindow('finder', 'Files', {}, window.innerWidth, window.innerHeight);
    }

    const onResize = () => clampAllToViewport(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', onResize);

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);

    const poll = async () => {
      try {
        const s = await getApiClient().systemStats();
        setStats(s);
        setOnline(true);
      } catch {
        setOnline(false);
      }
    };
    poll();
    const timer = setInterval(poll, 4000);

    // Trigger quiet background OTA check when autoCheck & token are configured
    getApiClient()
      .otaStatus()
      .then((s) => {
        if (s.autoCheck && s.tokenConfigured) {
          getApiClient().otaCheck().catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const renderApp = (appId: string, props: Record<string, unknown>) => {
    switch (appId) {
      case 'finder':
        return <FinderApp />;
      case 'terminal':
        return <TerminalApp />;
      case 'editor':
        return <EditorApp initialPath={typeof props.path === 'string' ? props.path : undefined} />;
      case 'vms':
        return <VmManagerApp />;
      case 'apps':
        return <ProjectZeroApp />;
      case 'monitor':
        return <ActivityMonitorApp stats={stats} />;
      case 'settings':
        return <SettingsApp />;
      default:
        return (
          <div style={{ padding: 20, fontSize: 13, color: 'var(--text-secondary)' }}>
            Browser opens in an isolated Android process on the tablet.
          </div>
        );
    }
  };

  return (
    <div className={`desktop-root wp-${wallpaper}`} style={{ fontSize: `${uiScale}%` }}>
      <MenuBar stats={stats} engineOnline={online} onOpenSetup={() => setSetupOpen(true)} />

      {windows.map((win) => (
        <WindowFrame key={win.id} win={win}>
          {renderApp(win.appId, win.props)}
        </WindowFrame>
      ))}

      <Dock />
      <Spotlight />
      <ControlCenter />
      <SetupAssistant />
      <LockScreen />
    </div>
  );
};
