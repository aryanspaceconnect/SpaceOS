import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useOsStore } from '../state/osStore';
import { useWindowStore, type AppId } from '../state/windowStore';

const COMMANDS: { label: string; appId: AppId; hint: string }[] = [
  { label: 'Finder', appId: 'finder', hint: 'Isolated File Manager' },
  { label: 'Terminal — bash', appId: 'terminal', hint: 'Ubuntu ARM64 Shell' },
  { label: 'Code Editor', appId: 'editor', hint: 'Built-in Editor & VS Code' },
  { label: 'VM Manager', appId: 'vms', hint: 'QEMU Linux Virtual Machines' },
  { label: 'App Hub (Project Zero)', appId: 'apps', hint: 'Services, Postgres & Hux' },
  { label: 'Activity Monitor', appId: 'monitor', hint: 'RAM, Disk & Processes' },
  { label: 'Settings', appId: 'settings', hint: 'Packs, HyperOS 2 & Backups' },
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
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 10 }}>
          <Search size={18} color="#38bdf8" />
          <input
            autoFocus
            className="input"
            style={{ flex: 1, fontSize: 15 }}
            placeholder="Spotlight Search — open app or command…"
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
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {filtered.map((c) => (
            <button
              key={c.appId}
              className="btn"
              style={{ justifyContent: 'space-between', padding: '10px 12px' }}
              onClick={() => {
                openWindow(c.appId, c.label);
                setSpotlightOpen(false);
                setQuery('');
              }}
            >
              <span>{c.label}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>{c.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
