import React, { useState } from 'react';
import { Server, Play, Terminal, Info, Download } from 'lucide-react';
import { useOsStore } from '../state/osStore';
import { useWindowStore } from '../state/windowStore';

export const VmManagerApp: React.FC = () => {
  const { setSetupOpen } = useOsStore();
  const { openWindow } = useWindowStore();
  const [name, setName] = useState('alpine-dev');
  const [ramMb, setRamMb] = useState(1024);
  const [diskGb, setDiskGb] = useState(8);
  const [sshPort, setSshPort] = useState(2222);

  const createCmd = `spaceos-create-vm "${name}" ${ramMb} ${diskGb} ${sshPort}`;
  const startCmd = `/home/space/VMs/${name}/start.sh`;

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          <Server size={18} color="#10b981" /> Linux Virtual Machines (QEMU)
        </h3>
        <button className="btn" onClick={() => setSetupOpen(true)}>
          <Download size={13} /> Install QEMU Pack
        </button>
      </div>

      <div
        style={{
          padding: 10,
          borderRadius: 10,
          background: 'rgba(245, 158, 11, 0.14)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          fontSize: 12,
          display: 'flex',
          gap: 8,
        }}
      >
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Real Separate-Kernel VMs (TCG Emulation):</strong> Unrooted HyperOS 2 does not expose <code>/dev/kvm</code> to apps, so QEMU runs in multi-threaded TCG software mode. Use fast native Ubuntu <code>proot</code> for daily work, and boot a QEMU Alpine VM whenever you need its own Linux kernel, <code>bubblewrap</code> (<code>bwrap</code>), or Docker (<code>dockerd</code>).
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          VM Name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          Host SSH Port (127.0.0.1)
          <input
            type="number"
            className="input"
            value={sshPort}
            onChange={(e) => setSshPort(Number(e.target.value))}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          Memory: {ramMb} MB
          <input
            type="range"
            min={256}
            max={3072}
            step={256}
            value={ramMb}
            onChange={(e) => setRamMb(Number(e.target.value))}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          Virtual Disk (qcow2): {diskGb} GB
          <input
            type="range"
            min={2}
            max={32}
            step={2}
            value={diskGb}
            onChange={(e) => setDiskGb(Number(e.target.value))}
          />
        </label>
      </div>

      <div style={{ padding: 10, borderRadius: 10, background: 'var(--surface-alt)', border: '1px solid var(--glass-border)' }}>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
          1. Create VM in Terminal:
        </div>
        <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12, display: 'block', marginBottom: 8 }}>
          {createCmd}
        </code>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
          2. Boot VM console:
        </div>
        <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12, display: 'block' }}>
          {startCmd}
        </code>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          className="btn btn-primary"
          onClick={() => openWindow('terminal', `VM Console — ${name}`)}
        >
          <Play size={13} /> Open Terminal to Create / Boot
        </button>
        <button
          className="btn"
          onClick={() => openWindow('terminal', 'SSH Client')}
        >
          <Terminal size={13} /> SSH to 127.0.0.1:{sshPort}
        </button>
      </div>
    </div>
  );
};
