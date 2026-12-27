import React, { useEffect, useState } from 'react';
import { useOsStore, type WallpaperId } from '../state/osStore';
import { getApiClient, type OtaStatus } from '../api/client';

type Section = 'general' | 'display' | 'updates' | 'packs' | 'stability' | 'storage';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'display', label: 'Appearance' },
  { id: 'updates', label: 'Software Update' },
  { id: 'packs', label: 'Software Packs' },
  { id: 'stability', label: 'HyperOS 2 Stability' },
  { id: 'storage', label: 'Backup & Reset' },
];

const WALLPAPERS: { id: WallpaperId; label: string }[] = [
  { id: 'nebula', label: 'Nebula' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'sequoia', label: 'Sequoia' },
  { id: 'slate', label: 'Graphite' },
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

  const [section, setSection] = useState<Section>('updates');
  const [pinInput, setPinInput] = useState('');
  const [resetText, setResetText] = useState('');
  const [wakeLock, setWakeLock] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [ota, setOta] = useState<OtaStatus | null>(null);
  const [otaRepo, setOtaRepo] = useState('aryanspaceconnect/SpaceOS');
  const [otaToken, setOtaToken] = useState('');

  const loadOta = async () => {
    try {
      const s = await getApiClient().otaStatus();
      setOta(s);
      setOtaRepo(s.repo);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadOta();
    const t = setInterval(loadOta, 2500);
    return () => clearInterval(t);
  }, []);

  const saveOta = async (autoCheck: boolean) => {
    setMsg(null);
    try {
      const next = await getApiClient().otaSaveConfig(otaRepo, otaToken || null, autoCheck);
      setOta(next);
      setOtaToken('');
      setMsg('Update settings saved securely (mode 0600).');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const checkOta = async () => {
    setMsg(null);
    try {
      await getApiClient().otaCheck();
      loadOta();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const applyOta = async () => {
    setMsg(null);
    try {
      await getApiClient().otaApply();
      loadOta();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const rollbackOta = async () => {
    setMsg(null);
    try {
      await getApiClient().otaRollback();
      setMsg('Rolled back. Reload desktop to apply.');
      loadOta();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const reloadDesktop = () => {
    if (window.SpaceOsBridge?.reloadDesktop) window.SpaceOsBridge.reloadDesktop();
    else window.location.reload();
  };

  const factoryReset = async () => {
    if (resetText !== 'RESET-SPACEOS') {
      setMsg('Type RESET-SPACEOS to confirm.');
      return;
    }
    try {
      await getApiClient().factoryReset();
      setMsg('Reset complete.');
      setResetText('');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <aside className="sidebar" style={{ width: 176 }}>
        <div className="sidebar-section">Settings</div>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            className={`sidebar-item ${section === s.id ? 'sidebar-item-active' : ''}`}
            onClick={() => {
              setSection(s.id);
              setMsg(null);
            }}
          >
            {s.label}
          </button>
        ))}
      </aside>

      <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {msg && <div style={{ fontSize: 12, color: 'var(--accent)' }}>{msg}</div>}

        {section === 'general' && (
          <>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>General</h3>
            <div className="group-card">
              <div className="group-row">
                <div>
                  <div className="group-label">Shared Clipboard</div>
                  <div className="group-desc">Allow copying text between Android and SpaceOS.</div>
                </div>
                <button
                  className={`toggle ${clipboardShared ? 'toggle-on' : ''}`}
                  onClick={() => setClipboardShared(!clipboardShared)}
                />
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Lock Screen PIN</div>
                  <div className="group-desc">Optional in-app PIN gate when locking SpaceOS.</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="password"
                    className="input"
                    style={{ width: 120 }}
                    placeholder="PIN"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                  />
                  <button
                    className="btn"
                    onClick={() => {
                      setPin(pinInput || null);
                      setPinInput('');
                      setMsg(pinInput ? 'PIN saved.' : 'PIN cleared.');
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {section === 'display' && (
          <>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Appearance</h3>
            <div className="group-card">
              <div className="group-row">
                <span className="group-label">Mode</span>
                <div className="segmented">
                  <button className={`seg-btn ${theme === 'dark' ? 'seg-btn-active' : ''}`} onClick={() => setTheme('dark')}>Dark</button>
                  <button className={`seg-btn ${theme === 'light' ? 'seg-btn-active' : ''}`} onClick={() => setTheme('light')}>Light</button>
                </div>
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Interface Scale</div>
                  <div className="group-desc">110% is tuned for Xiaomi Pad 7 (3:2 3200×2136).</div>
                </div>
                <div className="segmented">
                  {[100, 110, 125].map((s) => (
                    <button key={s} className={`seg-btn ${uiScale === s ? 'seg-btn-active' : ''}`} onClick={() => setUiScale(s)}>
                      {s}%
                    </button>
                  ))}
                </div>
              </div>
              <div className="group-row">
                <span className="group-label">Wallpaper</span>
                <div className="segmented">
                  {WALLPAPERS.map((w) => (
                    <button key={w.id} className={`seg-btn ${wallpaper === w.id ? 'seg-btn-active' : ''}`} onClick={() => setWallpaper(w.id)}>
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {section === 'updates' && (
          <>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Software Update</h3>
            <div className="group-card">
              <div className="group-row">
                <div>
                  <div className="group-label">
                    SpaceOS {ota?.currentVersion ?? '1.1.0'}{' '}
                    <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>
                      ({ota?.source === 'ota' ? `OTA ${ota.currentCommit}` : 'bundled'})
                    </span>
                  </div>
                  <div className="group-desc">{ota?.stage ?? 'Checking update status…'}</div>
                  {ota?.error && <div style={{ color: 'var(--danger)', fontSize: 11.5, marginTop: 4 }}>{ota.error}</div>}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn" disabled={ota?.busy} onClick={checkOta}>Check Now</button>
                  {ota?.available && (
                    <button className="btn btn-primary" disabled={ota?.busy} onClick={applyOta}>
                      Update
                    </button>
                  )}
                </div>
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Apply UI Reload</div>
                  <div className="group-desc">Reload SpaceOS immediately after an OTA update installs.</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {ota?.canRollback && <button className="btn" onClick={rollbackOta}>Rollback</button>}
                  <button className="btn" onClick={reloadDesktop}>Reload</button>
                </div>
              </div>
            </div>

            <div className="group-card">
              <div className="group-row">
                <div>
                  <div className="group-label">GitHub Repository</div>
                  <div className="group-desc">Pulls signed desktop-bundle.tar.gz from release ota-latest</div>
                </div>
                <input
                  className="input mono"
                  style={{ width: 220, fontSize: 12 }}
                  value={otaRepo}
                  onChange={(e) => setOtaRepo(e.target.value)}
                />
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Read-Only Token</div>
                  <div className="group-desc">
                    {ota?.tokenConfigured ? 'Token saved (Contents: Read).' : 'Required for private repos.'}
                  </div>
                </div>
                <input
                  type="password"
                  className="input mono"
                  style={{ width: 220, fontSize: 12 }}
                  placeholder={ota?.tokenConfigured ? '••••••••' : 'github_pat_...'}
                  value={otaToken}
                  onChange={(e) => setOtaToken(e.target.value)}
                />
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Automatic Check on Launch</div>
                  <div className="group-desc">Downloads UI, script, and app-hub updates without reinstalling the APK.</div>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <button
                    className={`toggle ${(ota?.autoCheck ?? true) ? 'toggle-on' : ''}`}
                    onClick={() => saveOta(!(ota?.autoCheck ?? true))}
                  />
                  <button className="btn btn-primary" onClick={() => saveOta(ota?.autoCheck ?? true)}>Save</button>
                </div>
              </div>
            </div>
          </>
        )}

        {section === 'packs' && (
          <>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Software Packs</h3>
            <div className="group-card">
              <div className="group-row">
                <div>
                  <div className="group-label">Ubuntu 24.04.5 &amp; Optional Runtimes</div>
                  <div className="group-desc">Install Dev Essentials, Node 22, PostgreSQL 16, VS Code, and QEMU VMs.</div>
                </div>
                <button className="btn btn-primary" onClick={() => setSetupOpen(true)}>Manage Packs</button>
              </div>
            </div>
          </>
        )}

        {section === 'stability' && (
          <>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>HyperOS 2 Stability</h3>
            <div className="group-card">
              <div className="group-row">
                <div>
                  <div className="group-label">Background Battery Mode</div>
                  <div className="group-desc">Set to No restrictions and lock SpaceOS in Recents.</div>
                </div>
                <button className="btn" onClick={() => window.SpaceOsBridge?.openBatterySettings()}>Open</button>
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Child Process Restrictions (Android 15)</div>
                  <div className="group-desc">Toggle Disable child process restrictions for heavy builds and VMs.</div>
                </div>
                <button className="btn" onClick={() => window.SpaceOsBridge?.openDeveloperOptions()}>Open</button>
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Keep CPU Awake</div>
                  <div className="group-desc">Optional partial wake-lock while servers run.</div>
                </div>
                <button
                  className={`toggle ${wakeLock ? 'toggle-on' : ''}`}
                  onClick={() => {
                    const next = !wakeLock;
                    setWakeLock(next);
                    window.SpaceOsBridge?.setWakeLock(next);
                  }}
                />
              </div>
            </div>
          </>
        )}

        {section === 'storage' && (
          <>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Backup &amp; Reset</h3>
            <div className="group-card">
              <div className="group-row">
                <div>
                  <div className="group-label">Export Backup</div>
                  <div className="group-desc">Save /home/space as a .tar.gz via Android&apos;s file picker.</div>
                </div>
                <button className="btn" onClick={() => window.SpaceOsBridge?.exportBackupSaf()}>Export</button>
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label">Restore Backup</div>
                  <div className="group-desc">Import a previous SpaceOS backup archive.</div>
                </div>
                <button className="btn" onClick={() => window.SpaceOsBridge?.restoreBackupSaf()}>Restore</button>
              </div>
              <div className="group-row">
                <div>
                  <div className="group-label" style={{ color: 'var(--danger)' }}>Factory Reset</div>
                  <div className="group-desc">Type RESET-SPACEOS to wipe the isolated rootfs.</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    style={{ width: 140 }}
                    placeholder="RESET-SPACEOS"
                    value={resetText}
                    onChange={(e) => setResetText(e.target.value)}
                  />
                  <button className="btn btn-danger" onClick={factoryReset}>Reset</button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
