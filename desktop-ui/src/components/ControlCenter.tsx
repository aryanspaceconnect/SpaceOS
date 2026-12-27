import React from 'react';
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
        top: 36,
        right: 12,
        width: 288,
        padding: 14,
        borderRadius: 16,
        zIndex: 9600,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Controls</span>
        <button className="btn btn-subtle" style={{ padding: '3px 8px' }} onClick={() => setControlCenterOpen(false)}>
          Done
        </button>
      </div>

      <div className="group-card">
        <div className="group-row" style={{ padding: '10px 12px' }}>
          <span className="group-label">Appearance</span>
          <div className="segmented">
            <button
              className={`seg-btn ${theme === 'dark' ? 'seg-btn-active' : ''}`}
              onClick={() => setTheme('dark')}
            >
              Dark
            </button>
            <button
              className={`seg-btn ${theme === 'light' ? 'seg-btn-active' : ''}`}
              onClick={() => setTheme('light')}
            >
              Light
            </button>
          </div>
        </div>
        <div className="group-row" style={{ padding: '10px 12px' }}>
          <span className="group-label">Scale</span>
          <div className="segmented">
            {[100, 110, 125].map((s) => (
              <button
                key={s}
                className={`seg-btn ${uiScale === s ? 'seg-btn-active' : ''}`}
                onClick={() => setUiScale(s)}
              >
                {s}%
              </button>
            ))}
          </div>
        </div>
        <div className="group-row" style={{ padding: '10px 12px' }}>
          <span className="group-label">Shared Clipboard</span>
          <button
            className={`toggle ${clipboardShared ? 'toggle-on' : ''}`}
            aria-label="Toggle shared clipboard"
            onClick={() => setClipboardShared(!clipboardShared)}
          />
        </div>
      </div>

      <button
        className="btn"
        style={{ width: '100%' }}
        onClick={() => {
          setControlCenterOpen(false);
          setLocked(true);
        }}
      >
        Lock Screen
      </button>
    </div>
  );
};
