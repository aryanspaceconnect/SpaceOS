import React, { useEffect, useState } from 'react';
import { Download, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { getApiClient, type BootstrapStatus } from '../api/client';
import { useOsStore } from '../state/osStore';

const PACKS = [
  { id: 'dev', label: 'Dev Essentials', desc: 'git, gcc, python3, vim, tmux, ripgrep, sqlite3, ssh' },
  { id: 'node22', label: 'Node.js 22 + pnpm + sqlite3', desc: 'Ready for TypeScript, React & Project Zero' },
  { id: 'postgres16', label: 'PostgreSQL 16 (SCRAM Auth)', desc: 'Full relational DB with random 256-bit password' },
  { id: 'codeserver', label: 'VS Code (code-server ARM64)', desc: 'Full VS Code IDE running locally inside SpaceOS' },
  { id: 'qemu', label: 'Virtual Machines (QEMU ARM64)', desc: 'Create real separate-kernel Linux VMs (supports bwrap/Docker)' },
];

export const SetupAssistant: React.FC = () => {
  const { setupOpen, setSetupOpen } = useOsStore();
  const [status, setStatus] = useState<BootstrapStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const poll = async () => {
    try {
      const s = await getApiClient().bootstrapStatus();
      setStatus(s);
    } catch {
      // preview mode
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
    <div className="modal-overlay">
      <div className="modal-card" style={{ width: 'min(620px, 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>SpaceOS Setup Assistant</h3>
          <button className="menu-btn" onClick={() => setSetupOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: 12.5, marginTop: 0 }}>
          Bootstrap an isolated <strong>Ubuntu 24.04 LTS ARM64</strong> userspace strictly inside the app sandbox (zero Android storage access).
        </p>

        {err && (
          <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
            <AlertTriangle size={14} /> {err}
          </div>
        )}

        <div className="btn" style={{ width: '100%', justifyContent: 'space-between', marginBottom: 12, cursor: 'default' }}>
          <div>
            <strong>Base OS: Ubuntu 24.04 ARM64</strong>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {status ? `${status.stage} (${status.progress}%)` : 'Connect on tablet to download & verify SHA-256'}
            </div>
          </div>
          {status?.rootfsReady ? (
            <span style={{ color: '#28c840', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <CheckCircle2 size={16} /> Installed
            </span>
          ) : (
            <button className="btn btn-primary" disabled={status?.busy} onClick={startRootfs}>
              <Download size={14} /> {status?.busy ? 'Installing…' : 'Install OS'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {PACKS.map((p) => {
            const installed = status?.installedPacks.includes(p.id) ?? false;
            return (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--surface-alt)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 12.5 }}>{p.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.desc}</div>
                </div>
                {installed ? (
                  <span style={{ color: '#28c840', fontSize: 12 }}>Installed</span>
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
