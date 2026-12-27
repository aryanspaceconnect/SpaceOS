import React from 'react';
import type { SystemStats } from '../api/client';

interface ActivityMonitorAppProps {
  stats: SystemStats | null;
}

export const ActivityMonitorApp: React.FC<ActivityMonitorAppProps> = ({ stats }) => {
  const memPct = stats && stats.memTotalMb > 0 ? Math.min(100, Math.round((stats.memUsedMb / stats.memTotalMb) * 100)) : 0;
  const diskTotal = stats ? stats.diskUsedMb + stats.diskFreeMb : 1;
  const diskPct = stats ? Math.min(100, Math.round((stats.diskUsedMb / Math.max(1, diskTotal)) * 100)) : 0;

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>Activity Monitor</h3>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
          Live telemetry from the SpaceOS engine.
        </div>
      </div>

      {!stats ? (
        <div className="group-card">
          <div className="group-row" style={{ color: 'var(--text-secondary)' }}>
            Waiting for SpaceOS engine telemetry…
          </div>
        </div>
      ) : (
        <>
          <div className="group-card">
            <div className="group-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span className="group-label">Memory Pressure</span>
                <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                  {(stats.memUsedMb / 1024).toFixed(2)} / {(stats.memTotalMb / 1024).toFixed(1)} GB ({memPct}%)
                </span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'var(--hairline)', overflow: 'hidden' }}>
                <div style={{ width: `${memPct}%`, height: '100%', background: memPct > 85 ? 'var(--danger)' : 'var(--accent)' }} />
              </div>
            </div>

            <div className="group-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span className="group-label">Isolated Disk</span>
                <span className="tabular" style={{ color: 'var(--text-secondary)' }}>
                  {(stats.diskUsedMb / 1024).toFixed(2)} GB used · {(stats.diskFreeMb / 1024).toFixed(1)} GB free ({diskPct}%)
                </span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'var(--hairline)', overflow: 'hidden' }}>
                <div style={{ width: `${diskPct}%`, height: '100%', background: 'var(--ok)' }} />
              </div>
            </div>
          </div>

          <div className="group-card">
            <div className="group-row">
              <span className="group-label">Terminal Sessions</span>
              <span className="tabular">{stats.activePtySessions}</span>
            </div>
            <div className="group-row">
              <span className="group-label">Tracked Processes</span>
              <span className="tabular">{stats.processCount} / 32</span>
            </div>
            <div className="group-row">
              <span className="group-label">Uptime</span>
              <span className="tabular">{Math.floor(stats.uptimeSeconds / 60)} min</span>
            </div>
            <div className="group-row">
              <span className="group-label">Preview Ports</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {stats.registeredPorts.map((p) => (
                  <button
                    key={p}
                    className="btn tabular"
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    onClick={() => window.SpaceOsBridge?.openBrowser(`http://127.0.0.1:${p}`)}
                  >
                    :{p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {stats.phantomProcessWarning && (
            <div style={{ fontSize: 12, color: 'var(--danger)' }}>
              Approaching Android 15&apos;s 32-process limit. Open System Settings → Stability to disable child process restrictions.
            </div>
          )}
        </>
      )}
    </div>
  );
};
