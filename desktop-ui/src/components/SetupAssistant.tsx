import React, { useEffect, useState } from 'react';
import { getApiClient, type BootstrapStatus } from '../api/client';
import { useOsStore } from '../state/osStore';

const PACKS = [
  { id: 'dev', label: 'Dev Essentials', desc: 'git, gcc, python3, vim, tmux, ripgrep, sqlite3, ssh' },
  { id: 'node22', label: 'Node.js 22 & TypeScript', desc: 'Node 22 LTS, npm, pnpm, tsx, sqlite3' },
  { id: 'postgres16', label: 'PostgreSQL 16', desc: 'Relational database with SCRAM-SHA-256 auth' },
  { id: 'codeserver', label: 'VS Code (code-server)', desc: 'Full local VS Code IDE on 127.0.0.1:8080' },
  { id: 'qemu', label: 'Virtual Machines (QEMU)', desc: 'Real separate-kernel Alpine Linux VMs' },
];

export const SetupAssistant: React.FC = () => {
  const { setupOpen, setSetupOpen } = useOsStore();
  const [status, setStatus] = useState<BootstrapStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const poll = async () => {
    try {
      setStatus(await getApiClient().bootstrapStatus());
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    if (!setupOpen) return;
    poll();
    const id = setInterval(poll, 2000);
    return () => clearInterval(id);
  }, [setupOpen]);

  if (!setupOpen) return null;

  const startRootfs = async () => {
    setErr(null);
    try {
      await getApiClient().startRootfsSetup();
      poll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const installPack = async (packId: string) => {
    setErr(null);
    try {
      await getApiClient().installPack(packId);
      poll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setSetupOpen(false)}>
      <div className="modal-card" style={{ width: 'min(600px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600, letterSpacing: '-0.02em' }}>
            Software Packs
          </h3>
          <button className="btn btn-subtle" onClick={() => setSetupOpen(false)}>
            Close
          </button>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 12.5, marginTop: 0, marginBottom: 14 }}>
          Isolated Ubuntu 24.04.5 LTS ARM64 installed strictly inside the SpaceOS sandbox.
        </p>

        {err && <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 10 }}>{err}</div>}

        <div className="group-card" style={{ marginBottom: 14 }}>
          <div className="group-row">
            <div>
              <div className="group-label">Base OS — Ubuntu 24.04.5 ARM64</div>
              <div className="group-desc">
                {status ? `${status.stage} · ${status.progress}%` : 'Ready to download (SHA-256 verified)'}
              </div>
            </div>
            {status?.rootfsReady ? (
              <span style={{ color: 'var(--ok)', fontSize: 12.5, fontWeight: 600 }}>Installed</span>
            ) : (
              <button className="btn btn-primary" disabled={status?.busy} onClick={startRootfs}>
                {status?.busy ? 'Installing…' : 'Install'}
              </button>
            )}
          </div>
          {status?.busy && (
            <div style={{ height: 3, background: 'var(--hairline)' }}>
              <div style={{ width: `${status.progress}%`, height: '100%', background: 'var(--accent)', transition: 'width 200ms ease-out' }} />
            </div>
          )}
        </div>

        <div className="group-card">
          {PACKS.map((p) => {
            const installed = status?.installedPacks.includes(p.id) ?? false;
            return (
              <div key={p.id} className="group-row">
                <div>
                  <div className="group-label">{p.label}</div>
                  <div className="group-desc">{p.desc}</div>
                </div>
                {installed ? (
                  <span style={{ color: 'var(--ok)', fontSize: 12.5, fontWeight: 600 }}>Installed</span>
                ) : (
                  <button
                    className="btn"
                    disabled={!status?.rootfsReady || status?.busy}
                    onClick={() => installPack(p.id)}
                  >
                    Install
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
