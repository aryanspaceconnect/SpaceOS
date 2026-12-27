import React, { useEffect, useState } from 'react';
import { getApiClient, type FsEntry } from '../api/client';
import { useWindowStore } from '../state/windowStore';

const LOCATIONS = [
  { label: 'Home', path: '/home/space' },
  { label: 'Desktop', path: '/home/space/Desktop' },
  { label: 'Documents', path: '/home/space/Documents' },
  { label: 'Projects', path: '/home/space/Projects' },
  { label: 'VMs', path: '/home/space/VMs' },
  { label: 'Downloads', path: '/home/space/Downloads' },
  { label: 'Trash', path: '/home/space/.Trash' },
];

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function fmtDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const FinderApp: React.FC = () => {
  const { openWindow } = useWindowStore();
  const [cwd, setCwd] = useState('/home/space');
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<FsEntry | null>(null);

  const load = async (path: string) => {
    setError(null);
    setCwd(path);
    setSelected(null);
    try {
      setEntries(await getApiClient().listDir(path));
    } catch (e) {
      setEntries([]);
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    load(cwd);
  }, []);

  const createFolder = async () => {
    const name = prompt('New folder name');
    if (!name?.trim()) return;
    try {
      await getApiClient().mkdir(`${cwd}/${name.trim()}`);
      load(cwd);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const createFile = async () => {
    const name = prompt('New file name');
    if (!name?.trim()) return;
    try {
      await getApiClient().writeFile(`${cwd}/${name.trim()}`, '');
      load(cwd);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const trashSelected = async () => {
    if (!selected) return;
    try {
      await getApiClient().trash(selected.path);
      load(cwd);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const unzipSelected = async () => {
    if (!selected || !selected.name.endsWith('.zip')) return;
    try {
      await getApiClient().extractZip(selected.path, cwd);
      load(cwd);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openEntry = (entry: FsEntry) => {
    if (entry.isDirectory) {
      load(entry.path);
      return;
    }
    openWindow('editor', `Code Editor — ${entry.name}`, { path: entry.path });
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <aside className="sidebar" style={{ width: 164 }}>
        <div className="sidebar-section">Favorites</div>
        {LOCATIONS.map((item) => (
          <button
            key={item.path}
            className={`sidebar-item ${cwd === item.path ? 'sidebar-item-active' : ''}`}
            onClick={() => load(item.path)}
          >
            {item.label}
          </button>
        ))}
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '10px 14px',
            borderBottom: '0.5px solid var(--hairline)',
          }}
        >
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {cwd}
          </span>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button className="btn" onClick={createFolder}>New Folder</button>
            <button className="btn" onClick={createFile}>New File</button>
            <button className="btn" onClick={() => window.SpaceOsBridge?.importFileSaf()}>Import</button>
            <button className="btn" onClick={() => openWindow('terminal', 'Terminal', { cwd })}>Terminal</button>
            <button className="btn btn-subtle" onClick={() => load(cwd)}>Refresh</button>
          </div>
        </div>

        {error && (
          <div style={{ padding: '8px 14px', fontSize: 12, color: 'var(--danger)', borderBottom: '0.5px solid var(--hairline)' }}>
            {error}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 84px 96px 148px',
            padding: '7px 14px',
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--text-tertiary)',
            borderBottom: '0.5px solid var(--hairline)',
          }}
        >
          <span>Name</span>
          <span>Kind</span>
          <span style={{ textAlign: 'right' }}>Size</span>
          <span style={{ textAlign: 'right' }}>Modified</span>
        </div>

        <div style={{ flex: 1, overflow: 'auto' }}>
          {entries.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13 }}>
              No items in this folder.
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isSel = selected?.path === entry.path;
              return (
                <button
                  key={entry.path}
                  onClick={() => setSelected(entry)}
                  onDoubleClick={() => openEntry(entry)}
                  style={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: '1fr 84px 96px 148px',
                    padding: '9px 14px',
                    border: 'none',
                    fontFamily: 'inherit',
                    fontSize: 13,
                    textAlign: 'left',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    background: isSel
                      ? 'var(--accent-soft)'
                      : idx % 2 === 1
                        ? 'rgba(128,128,128,0.03)'
                        : 'transparent',
                  }}
                >
                  <span style={{ fontWeight: entry.isDirectory ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {entry.name}
                  </span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    {entry.isDirectory ? 'Folder' : 'File'}
                  </span>
                  <span className="tabular" style={{ textAlign: 'right', color: 'var(--text-secondary)', fontSize: 12 }}>
                    {entry.isDirectory ? '—' : fmtBytes(entry.size)}
                  </span>
                  <span className="tabular" style={{ textAlign: 'right', color: 'var(--text-tertiary)', fontSize: 11.5 }}>
                    {fmtDate(entry.modifiedAt)}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {selected && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 14px',
              borderTop: '0.5px solid var(--hairline)',
              background: 'var(--win-sidebar)',
              fontSize: 12,
            }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>{selected.name}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn" onClick={() => openEntry(selected)}>Open</button>
              {selected.name.endsWith('.zip') && (
                <button className="btn" onClick={unzipSelected}>Extract</button>
              )}
              <button className="btn btn-danger" onClick={trashSelected}>Move to Trash</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
