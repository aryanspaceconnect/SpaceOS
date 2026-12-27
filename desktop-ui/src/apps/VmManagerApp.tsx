import React, { useState } from 'react';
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
    <div style={{ flex: 1, overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>
            Virtual Machines
          </h3>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            QEMU ARM64 separate-kernel Linux VMs (supports bwrap and Docker inside the VM).
          </div>
        </div>
        <button className="btn" onClick={() => setSetupOpen(true)}>Install QEMU Pack</button>
      </div>

      <div className="group-card">
        <div className="group-row">
          <div>
            <div className="group-label">VM Name</div>
            <div className="group-desc">Folder under /home/space/VMs</div>
          </div>
          <input className="input" style={{ width: 200 }} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="group-row">
          <div>
            <div className="group-label">Local SSH Port</div>
            <div className="group-desc">Forwarded strictly to 127.0.0.1</div>
          </div>
          <input
            type="number"
            className="input tabular"
            style={{ width: 120 }}
            value={sshPort}
            onChange={(e) => setSshPort(Number(e.target.value))}
          />
        </div>
        <div className="group-row">
          <div>
            <div className="group-label tabular">Memory — {ramMb} MB</div>
            <div className="group-desc">Multi-threaded TCG software emulation (no /dev/kvm on unrooted Android)</div>
          </div>
          <input
            type="range"
            min={256}
            max={3072}
            step={256}
            value={ramMb}
            onChange={(e) => setRamMb(Number(e.target.value))}
            style={{ width: 180 }}
          />
        </div>
        <div className="group-row">
          <div>
            <div className="group-label tabular">Disk — {diskGb} GB (qcow2)</div>
            <div className="group-desc">Thin-provisioned virtual storage</div>
          </div>
          <input
            type="range"
            min={2}
            max={32}
            step={2}
            value={diskGb}
            onChange={(e) => setDiskGb(Number(e.target.value))}
            style={{ width: 180 }}
          />
        </div>
      </div>

      <div className="group-card">
        <div className="group-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>Create VM</span>
          <code className="mono" style={{ fontSize: 12 }}>{createCmd}</code>
        </div>
        <div className="group-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>Start Console</span>
          <code className="mono" style={{ fontSize: 12 }}>{startCmd}</code>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary" onClick={() => openWindow('terminal', `Terminal — ${name}`)}>
          Open Terminal
        </button>
        <button className="btn" onClick={() => openWindow('terminal', 'SSH Client')}>
          SSH 127.0.0.1:{sshPort}
        </button>
      </div>
    </div>
  );
};
