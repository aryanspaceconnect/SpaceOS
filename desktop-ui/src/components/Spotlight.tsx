import React, { useMemo, useState } from 'react';
import { useOsStore } from '../state/osStore';
import { useWindowStore, type AppId } from '../state/windowStore';

const COMMANDS: { label: string; appId: AppId; hint: string }[] = [
  { label: 'Files', appId: 'finder', hint: 'Isolated File Manager' },
  { label: 'Terminal', appId: 'terminal', hint: 'Ubuntu ARM64 Shell' },
  { label: 'Code Editor', appId: 'editor', hint: 'Built-in Editor & VS Code' },
  { label: 'Virtual Machines', appId: 'vms', hint: 'QEMU Linux VMs' },
  { label: 'Services', appId: 'apps', hint: 'Project Zero, Postgres & Apps' },
  { label: 'Activity Monitor', appId: 'monitor', hint: 'Memory, Storage & Processes' },
  { label: 'System Settings', appId: 'settings', hint: 'Updates, Packs & HyperOS 2' },
];

export const Spotlight: React.FC = () => {
  const { spotlightOpen, setSpotlightOpen } = useOsStore();
  const { openWindow } = useWindowStore();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? COMMANDS.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q))
      : COMMANDS;
  }, [query]);

  if (!spotlightOpen) return null;

  return (
    <div className="modal-overlay" onClick={() => setSpotlightOpen(false)}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(540px, 100%)', padding: 14, borderRadius: 16 }}
      >
        <input
          autoFocus
          className="input"
          style={{
            width: '100%',
            fontSize: 18,
            fontWeight: 400,
            padding: '10px 14px',
            borderColor: 'transparent',
            background: 'transparent',
            boxShadow: 'none',
          }}
          placeholder="Search SpaceOS…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSpotlightOpen(false);
            if (e.key === 'Enter' && filtered[0]) {
              openWindow(filtered[0].appId, filtered[0].label);
              setSpotlightOpen(false);
              setQuery('');
            }
          }}
        />
        <div style={{ height: 0.5, background: 'var(--hairline)', margin: '4px 0 8px' }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {filtered.map((c, idx) => (
            <button
              key={c.appId}
              className={`sidebar-item ${idx === 0 && query ? 'sidebar-item-active' : ''}`}
              style={{ padding: '9px 12px' }}
              onClick={() => {
                openWindow(c.appId, c.label);
                setSpotlightOpen(false);
                setQuery('');
              }}
            >
              <span style={{ fontWeight: 500, color: 'var(--text)' }}>{c.label}</span>
              <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{c.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
