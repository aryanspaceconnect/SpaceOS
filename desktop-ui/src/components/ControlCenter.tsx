import React from 'react';
import { Moon, Sun, Lock, ClipboardCheck } from 'lucide-react';
import { useOsStore } from '../state/osStore';

export const ControlCenter: React.FC = () => {
  const {
    controlCenterOpen,
    setControlCenterOpen,
    theme,
    setTheme,
    uiScale,
    setUiScale,
    clipboardShared,
    setClipboardShared,
    setLocked,
  } = useOsStore();

  if (!controlCenterOpen) return null;

  return (
    <div
      className="modal-card"
      style={{
        position: 'fixed',
        top: 34,
        right: 10,
        width: 280,
        padding: 14,
        zIndex: 9600,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 13 }}>Control Center</strong>
        <button className="menu-btn" onClick={() => setControlCenterOpen(false)}>
          Done
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          className={`btn ${theme === 'dark' ? 'btn-primary' : ''}`}
          style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
          {theme === 'dark' ? 'Dark' : 'Light'}
        </button>
        <button
          className="btn"
          style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => {
            setControlCenterOpen(false);
            setLocked(true);
          }}
        >
          <Lock size={14} /> Lock
        </button>
      </div>

      <div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 6 }}>
          Tablet Scale ({uiScale}%)
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {[100, 110, 125].map((s) => (
            <button
              key={s}
              className={`btn ${uiScale === s ? 'btn-primary' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setUiScale(s)}
            >
              {s}%
            </button>
          ))}
        </div>
      </div>

      <button
        className={`btn ${clipboardShared ? 'btn-primary' : ''}`}
        style={{ justifyContent: 'space-between' }}
        onClick={() => setClipboardShared(!clipboardShared)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ClipboardCheck size={14} /> Shared Clipboard
        </span>
        <span>{clipboardShared ? 'ON' : 'ISOLATED'}</span>
      </button>
    </div>
  );
};
