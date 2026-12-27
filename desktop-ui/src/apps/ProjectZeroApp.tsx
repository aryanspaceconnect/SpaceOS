import React, { useEffect, useState } from 'react';
import { Play, Square, ExternalLink, RefreshCw, KeyRound, AlertTriangle } from 'lucide-react';
import { getApiClient, type ServiceStatus, type LogEntry } from '../api/client';

export const ProjectZeroApp: React.FC = () => {
  const [services, setServices] = useState<ServiceStatus[]>([]);
  const [selectedId, setSelectedId] = useState<string>('project-zero');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [envText, setEnvText] = useState('');
  const [tab, setTab] = useState<'logs' | 'env'>('logs');
  const [msg, setMsg] = useState<string | null>(null);

  const loadServices = async () => {
    try {
      const list = await getApiClient().services();
      setServices(list);
    } catch {
      setServices([
        {
          id: 'project-zero',
          name: 'Project Zero (Hux)',
          description: 'Node 22 + Express + SQLite WAL (or optional PostgreSQL 16). Install via Terminal when ready.',
          running: false,
          pid: null,
          port: 3000,
          healthPath: '/api/health',
          sandboxNote:
            'Built-in bwrap cmd sandbox requires CLONE_NEWUSER (blocked on unrooted Android). Web UI/inference/SQLite run natively; use a QEMU Alpine VM or remote hux-envd for isolated cmd execution.',
        },
        {
          id: 'postgresql',
          name: 'PostgreSQL 16',
          description: 'Optional local PostgreSQL 16 with SCRAM-SHA-256 auth.',
          running: false,
          pid: null,
          port: 5432,
        },
        {
          id: 'code-server',
          name: 'VS Code (code-server)',
          description: 'Full local VS Code IDE.',
          running: false,
          pid: null,
          port: 8080,
        },
      ]);
    }
  };

  const loadLogs = async (id: string) => {
    try {
      const entries = await getApiClient().serviceLogs(id, 0);
      setLogs(entries);
    } catch {
      setLogs([]);
    }
  };

  const loadEnv = async (id: string) => {
    try {
      setEnvText(await getApiClient().readEnv(id));
    } catch {
      setEnvText('');
    }
  };

  useEffect(() => {
    loadServices();
    const timer = setInterval(() => {
      loadServices();
      loadLogs(selectedId);
    }, 2500);
    return () => clearInterval(timer);
  }, [selectedId]);

  useEffect(() => {
    loadLogs(selectedId);
    loadEnv(selectedId);
  }, [selectedId]);

  const selected = services.find((s) => s.id === selectedId) ?? services[0];

  const start = async () => {
    if (!selected) return;
    setMsg(null);
    try {
      await getApiClient().startService(selected.id);
      setMsg(`Started ${selected.name}`);
      loadServices();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const stop = async () => {
    if (!selected) return;
    setMsg(null);
    try {
      await getApiClient().stopService(selected.id);
      setMsg(`Stopped ${selected.name}`);
      loadServices();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const saveEnv = async () => {
    if (!selected) return;
    try {
      await getApiClient().writeEnv(selected.id, envText);
      setMsg('Saved .env (chmod 600)');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const openUi = () => {
    if (!selected?.port) return;
    const url = `http://127.0.0.1:${selected.port}`;
    if (window.SpaceOsBridge) {
      window.SpaceOsBridge.openBrowser(url);
    } else {
      window.open(url, '_blank');
    }
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <aside
        style={{
          width: 190,
          background: 'var(--surface-alt)',
          borderRight: '1px solid var(--glass-border)',
          padding: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', padding: '4px 8px', fontWeight: 600 }}>
          SERVICES &amp; APPS
        </div>
        {services.map((s) => (
          <button
            key={s.id}
            className="menu-btn"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              padding: '7px 8px',
              background: selectedId === s.id ? 'rgba(168,85,247,0.22)' : 'transparent',
            }}
            onClick={() => setSelectedId(s.id)}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
            <span className="status-dot" style={{ background: s.running ? '#28c840' : '#64748b' }} />
          </button>
        ))}
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 12, gap: 10, minWidth: 0 }}>
        {selected && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div>
                <h3 style={{ margin: 0 }}>{selected.name}</h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{selected.description}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button className="btn btn-primary" onClick={start}>
                  <Play size={13} /> Start
                </button>
                <button className="btn btn-danger" onClick={stop}>
                  <Square size={13} /> Stop
                </button>
                {selected.port && selected.id !== 'postgresql' && (
                  <button className="btn" onClick={openUi}>
                    <ExternalLink size={13} /> :{selected.port}
                  </button>
                )}
              </div>
            </div>

            {selected.sandboxNote && (
              <div
                style={{
                  fontSize: 11.5,
                  padding: '8px 10px',
                  borderRadius: 9,
                  background: 'rgba(245,158,11,0.14)',
                  border: '1px solid rgba(245,158,11,0.35)',
                  display: 'flex',
                  gap: 8,
                }}
              >
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{selected.sandboxNote}</span>
              </div>
            )}

            {msg && <div style={{ fontSize: 12, color: 'var(--accent)' }}>{msg}</div>}

            <div style={{ display: 'flex', gap: 6 }}>
              <button className={`btn ${tab === 'logs' ? 'btn-primary' : ''}`} onClick={() => setTab('logs')}>
                <RefreshCw size={12} /> Live Logs
              </button>
              <button className={`btn ${tab === 'env' ? 'btn-primary' : ''}`} onClick={() => setTab('env')}>
                <KeyRound size={12} /> .env Config
              </button>
            </div>

            {tab === 'logs' ? (
              <pre
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflow: 'auto',
                  margin: 0,
                  padding: 10,
                  borderRadius: 10,
                  background: '#0b0f19',
                  color: '#cbd5e1',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                }}
              >
                {logs.length > 0
                  ? logs.map((l) => l.text).join('\n')
                  : 'No logs yet. Install or start this service to stream stdout/stderr.'}
              </pre>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
                <textarea
                  className="textarea"
                  style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 12, resize: 'none' }}
                  value={envText}
                  onChange={(e) => setEnvText(e.target.value)}
                  placeholder="KEY=value"
                />
                <div>
                  <button className="btn btn-primary" onClick={saveEnv}>
                    Save .env (chmod 600)
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
