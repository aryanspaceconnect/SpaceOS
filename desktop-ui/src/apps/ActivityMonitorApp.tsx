import React from 'react';
import { Activity, ShieldAlert, Cpu, HardDrive, Network } from 'lucide-react';
import type { SystemStats } from '../api/client';

interface ActivityMonitorAppProps {
  stats: SystemStats | null;
}

export const ActivityMonitorApp: React.FC<ActivityMonitorAppProps> = ({ stats }) => {
  const memPct = stats && stats.memTotalMb > 0 ? Math.min(100, Math.round((stats.memUsedMb / stats.memTotalMb) * 100)) : 0;
  const diskTotal = stats ? stats.diskUsedMb + stats.diskFreeMb : 1;
  const diskPct = stats ? Math.min(100, Math.round((stats.diskUsedMb / Math.max(1, diskTotal)) * 100)) : 0;

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <Activity size={18} color="#f59e0b" /> Activity Monitor
      </h3>

      {!stats ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
          Telemetry is active once SpaceOS runs inside the Android APK.
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                <Cpu size={14} /> Memory ({memPct}%)
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, margin: '6px 0' }}>
                {(stats.memUsedMb / 1024).toFixed(2)} / {(stats.memTotalMb / 1024).toFixed(1)} GB
              </div>
              <div style={{ height: 7, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                <div style={{ width: `${memPct}%`, height: '100%', background: memPct > 85 ? '#ef4444' : '#38bdf8' }} />
              </div>
            </div>

            <div style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                <HardDrive size={14} /> Isolated Disk ({diskPct}%)
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, margin: '6px 0' }}>
                {(stats.diskUsedMb / 1024).toFixed(2)} GB used
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {(stats.diskFreeMb / 1024).toFixed(1)} GB free on device
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div className="btn" style={{ cursor: 'default', justifyContent: 'space-between' }}>
              <span>Terminal PTYs</span>
              <strong>{stats.activePtySessions}</strong>
            </div>
            <div className="btn" style={{ cursor: 'default', justifyContent: 'space-between' }}>
              <span>Child Procs</span>
              <strong>{stats.processCount} / 32</strong>
            </div>
            <div className="btn" style={{ cursor: 'default', justifyContent: 'space-between' }}>
              <span>Uptime</span>
              <strong>{Math.floor(stats.uptimeSeconds / 60)}m</strong>
            </div>
          </div>

          {stats.phantomProcessWarning && (
            <div
              style={{
                padding: 10,
                borderRadius: 10,
                background: 'rgba(239,68,68,0.18)',
                border: '1px solid rgba(239,68,68,0.4)',
                fontSize: 12,
                display: 'flex',
                gap: 8,
              }}
            >
              <ShieldAlert size={16} />
              Approaching Android 15&apos;s 32-process limit. Open Settings → HyperOS 2 Stability to disable child process restrictions.
            </div>
          )}

          <div style={{ padding: 12, borderRadius: 12, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              <Network size={14} /> Registered Preview Ports (127.0.0.1)
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {stats.registeredPorts.map((p) => (
                <button
                  key={p}
                  className="btn"
                  onClick={() => window.SpaceOsBridge?.openBrowser(`http://127.0.0.1:${p}`)}
                >
                  :{p}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
