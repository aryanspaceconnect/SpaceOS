import React, { useState } from 'react';
import { Settings, ShieldCheck, ArchiveRestore, Archive, Trash2, Download } from 'lucide-react';
import { useOsStore, type WallpaperId } from '../state/osStore';
import { getApiClient } from '../api/client';

const WALLPAPERS: { id: WallpaperId; label: string }[] = [
  { id: 'nebula', label: 'Nebula' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'sequoia', label: 'Sequoia' },
  { id: 'slate', label: 'Slate' },
];

export const SettingsApp: React.FC = () => {
  const {
    theme,
    setTheme,
    wallpaper,
    setWallpaper,
    uiScale,
    setUiScale,
    clipboardShared,
    setClipboardShared,
    setPin,
    setSetupOpen,
  } = useOsStore();
  const [pinInput, setPinInput] = useState('');
  const [resetText, setResetText] = useState('');
  const [wakeLock, setWakeLock] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const toggleWake = () => {
    const next = !wakeLock;
    setWakeLock(next);
    window.SpaceOsBridge?.setWakeLock(next);
  };

  const factoryReset = async () => {
    if (resetText !== 'RESET-SPACEOS') {
      setMsg('Type RESET-SPACEOS to confirm.');
      return;
    }
    try {
      await getApiClient().factoryReset();
      setMsg('SpaceOS reset complete. Restart app or run Setup Assistant.');
      setResetText('');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <Settings size={18} /> System Settings
      </h3>

      {msg && <div style={{ fontSize: 12, color: 'var(--accent)' }}>{msg}</div>}

      <section style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Appearance &amp; Xiaomi Pad 7 Display</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <button className={`btn ${theme === 'dark' ? 'btn-primary' : ''}`} onClick={() => setTheme('dark')}>Dark</button>
          <button className={`btn ${theme === 'light' ? 'btn-primary' : ''}`} onClick={() => setTheme('light')}>Light</button>
          {[100, 110, 125].map((s) => (
            <button key={s} className={`btn ${uiScale === s ? 'btn-primary' : ''}`} onClick={() => setUiScale(s)}>
              Scale {s}%
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {WALLPAPERS.map((w) => (
            <button key={w.id} className={`btn ${wallpaper === w.id ? 'btn-primary' : ''}`} onClick={() => setWallpaper(w.id)}>
              {w.label}
            </button>
          ))}
        </div>
      </section>

      <section style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <ShieldCheck size={15} color="#28c840" /> Xiaomi HyperOS 2 / Android 15 Stability
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
          Keep long dev builds, PostgreSQL, and VMs alive in the background: set Battery to <strong>No restrictions</strong>, enable <strong>Autostart</strong>, Lock SpaceOS in Recents, and optionally enable Developer Options → <strong>Disable child process restrictions</strong>.
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => window.SpaceOsBridge?.openBatterySettings()}>Battery Settings</button>
          <button className="btn" onClick={() => window.SpaceOsBridge?.openDeveloperOptions()}>Developer Options</button>
          <button className={`btn ${wakeLock ? 'btn-primary' : ''}`} onClick={toggleWake}>
            Keep CPU Awake: {wakeLock ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      <section style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>OS &amp; Software Packs</div>
        <button className="btn btn-primary" onClick={() => setSetupOpen(true)}>
          <Download size={13} /> Open Setup Assistant (Ubuntu / Node 22 / PG 16 / VS Code / QEMU)
        </button>
      </section>

      <section style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Isolation, Lock PIN &amp; Backups</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <button
            className={`btn ${clipboardShared ? 'btn-primary' : ''}`}
            onClick={() => setClipboardShared(!clipboardShared)}
          >
            Shared Clipboard: {clipboardShared ? 'ON' : 'OFF'}
          </button>
          <button className="btn" onClick={() => window.SpaceOsBridge?.exportBackupSaf()}>
            <Archive size={13} /> Export Backup (.tar.gz)
          </button>
          <button className="btn" onClick={() => window.SpaceOsBridge?.restoreBackupSaf()}>
            <ArchiveRestore size={13} /> Restore Backup
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="password"
            className="input"
            placeholder="Optional UI Lock PIN"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
          />
          <button
            className="btn"
            onClick={() => {
              setPin(pinInput || null);
              setPinInput('');
              setMsg(pinInput ? 'Lock PIN updated.' : 'Lock PIN cleared.');
            }}
          >
            Save PIN
          </button>
        </div>
      </section>

      <section style={{ padding: 12, borderRadius: 12, background: 'rgba(239,68,68,0.09)', border: '1px solid rgba(239,68,68,0.3)' }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6, color: '#fca5a5' }}>
          Danger Zone — Wipe &amp; Reset Computer
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="input"
            placeholder="Type RESET-SPACEOS"
            value={resetText}
            onChange={(e) => setResetText(e.target.value)}
          />
          <button className="btn btn-danger" onClick={factoryReset}>
            <Trash2 size={13} /> Reset OS
          </button>
        </div>
      </section>
    </div>
  );
};
