import React, { useEffect, useState } from 'react';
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
      setServices(await getApiClient().services());
    } catch {
      // keep existing state
    }
  };

  const loadLogs = async (id: string) => {
    try {
      setLogs(await getApiClient().serviceLogs(id, 0));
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
      setMsg('Saved .env (mode 0600)');
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const openUi = () => {
    if (!selected?.port) return;
    const url = `http://127.0.0.1:${selected.port}`;
    if (window.SpaceOsBridge) window.SpaceOsBridge.openBrowser(url);
    else window.open(url, '_blank');
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <aside className="sidebar" style={{ width: 188 }}>
        <div className="sidebar-section">Services</div>
        {services.map((s) => (
          <button
            key={s.id}
            className={`sidebar-item ${selectedId === s.id ? 'sidebar-item-active' : ''}`}
            onClick={() => setSelectedId(s.id)}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
            <span
              className="status-pill-dot"
              style={{ background: s.running ? 'var(--ok)' : 'var(--text-tertiary)' }}
            />
          </button>
        ))}
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 16, gap: 12, minWidth: 0 }}>
        {!selected ? (
          <div style={{ color: 'var(--text-tertiary)', fontSize: 13 }}>No services loaded.</div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>
                  {selected.name}
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {selected.description}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button className="btn btn-primary" onClick={start}>Start</button>
                <button className="btn btn-danger" onClick={stop}>Stop</button>
                {selected.port && selected.id !== 'postgresql' && (
                  <button className="btn" onClick={openUi}>Open :{selected.port}</button>
                )}
              </div>
            </div>

            {selected.sandboxNote && (
              <div
                style={{
                  fontSize: 12,
                  lineHeight: 1.4,
                  color: 'var(--text-secondary)',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--card-bg)',
                  border: '0.5px solid var(--hairline)',
                }}
              >
                {selected.sandboxNote}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="segmented">
                <button
                  className={`seg-btn ${tab === 'logs' ? 'seg-btn-active' : ''}`}
                  onClick={() => setTab('logs')}
                >
                  Logs
                </button>
                <button
                  className={`seg-btn ${tab === 'env' ? 'seg-btn-active' : ''}`}
                  onClick={() => setTab('env')}
                >
                  Environment
                </button>
              </div>
              {msg && <span style={{ fontSize: 12, color: 'var(--accent)' }}>{msg}</span>}
            </div>

            {tab === 'logs' ? (
              <pre
                className="mono"
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflow: 'auto',
                  margin: 0,
                  padding: 12,
                  borderRadius: 10,
                  background: '#0d0f14',
                  color: '#d1d1d6',
                  fontSize: 11.5,
                  border: '0.5px solid var(--hairline)',
                }}
              >
                {logs.length > 0 ? logs.map((l) => l.text).join('\n') : 'No output yet.'}
              </pre>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                <textarea
                  className="textarea mono"
                  style={{ flex: 1, fontSize: 12, resize: 'none' }}
                  value={envText}
                  onChange={(e) => setEnvText(e.target.value)}
                  placeholder="KEY=value"
                />
                <div>
                  <button className="btn btn-primary" onClick={saveEnv}>Save Environment</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
