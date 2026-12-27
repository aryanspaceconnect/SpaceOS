import React, { useEffect, useState } from 'react';
import {
  Folder,
  FileText,
  Home,
  Download,
  Trash2,
  FolderPlus,
  FilePlus,
  Upload,
  RefreshCw,
  Code2,
  Terminal,
  Archive,
} from 'lucide-react';
import { getApiClient, type FsEntry } from '../api/client';
import { useWindowStore } from '../state/windowStore';

const SIDEBAR = [
  { label: 'Home', path: '/home/space', icon: <Home size={14} /> },
  { label: 'Desktop', path: '/home/space/Desktop', icon: <Folder size={14} /> },
  { label: 'Documents', path: '/home/space/Documents', icon: <FileText size={14} /> },
  { label: 'Projects', path: '/home/space/Projects', icon: <Code2 size={14} /> },
  { label: 'VMs', path: '/home/space/VMs', icon: <Archive size={14} /> },
  { label: 'Downloads', path: '/home/space/Downloads', icon: <Download size={14} /> },
  { label: 'Trash', path: '/home/space/.Trash', icon: <Trash2 size={14} /> },
];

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
      const list = await getApiClient().listDir(path);
      setEntries(list);
    } catch (e) {
      setEntries([]);
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    load(cwd);
  }, []);

  const createFolder = async () => {
    const name = prompt('New folder name:');
    if (!name?.trim()) return;
    try {
      await getApiClient().mkdir(`${cwd}/${name.trim()}`);
      load(cwd);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const createFile = async () => {
    const name = prompt('New file name:');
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
      <aside
        style={{
          width: 158,
          background: 'var(--surface-alt)',
          borderRight: '1px solid var(--glass-border)',
          padding: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', padding: '4px 8px', fontWeight: 600 }}>
          FAVORITES
        </div>
        {SIDEBAR.map((item) => (
          <button
            key={item.path}
            className={`menu-btn`}
            style={{
              width: '100%',
              padding: '6px 8px',
              background: cwd === item.path ? 'rgba(56,189,248,0.22)' : 'transparent',
            }}
            onClick={() => load(item.path)}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </aside>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 10px',
            borderBottom: '1px solid var(--glass-border)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {cwd}
          </span>
          <button className="btn" onClick={() => load(cwd)} title="Refresh">
            <RefreshCw size={13} />
          </button>
          <button className="btn" onClick={createFolder} title="New Folder">
            <FolderPlus size={13} />
          </button>
          <button className="btn" onClick={createFile} title="New File">
            <FilePlus size={13} />
          </button>
          <button
            className="btn"
            title="Import file from tablet via SAF"
            onClick={() => window.SpaceOsBridge?.importFileSaf()}
          >
            <Upload size={13} /> Import
          </button>
          <button
            className="btn"
            title="Open Terminal here"
            onClick={() => openWindow('terminal', 'Terminal — bash', { cwd })}
          >
            <Terminal size={13} />
          </button>
          {selected && selected.name.endsWith('.zip') && (
            <button className="btn" onClick={unzipSelected}>
              Unzip
            </button>
          )}
          {selected && (
            <button className="btn btn-danger" onClick={trashSelected}>
              <Trash2 size={13} />
            </button>
          )}
        </div>

        {error && (
          <div style={{ padding: '6px 12px', fontSize: 12, color: '#fca5a5', borderBottom: '1px solid var(--glass-border)' }}>
            {error}
          </div>
        )}

        <div style={{ flex: 1, overflow: 'auto', padding: 8 }}>
          {entries.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
              Folder is empty. Create a file/folder or click <strong>Import</strong> to add files via Android&apos;s picker.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 8 }}>
              {entries.map((entry) => {
                const isSel = selected?.path === entry.path;
                return (
                  <button
                    key={entry.path}
                    className="btn"
                    style={{
                      flexDirection: 'column',
                      padding: 10,
                      textAlign: 'center',
                      background: isSel ? 'rgba(56,189,248,0.22)' : 'transparent',
                      borderColor: isSel ? 'var(--accent)' : 'transparent',
                    }}
                    onClick={() => setSelected(entry)}
                    onDoubleClick={() => openEntry(entry)}
                  >
                    {entry.isDirectory ? (
                      <Folder size={28} color="#38bdf8" />
                    ) : (
                      <FileText size={28} color="var(--text-muted)" />
                    )}
                    <span
                      style={{
                        fontSize: 11.5,
                        wordBreak: 'break-word',
                        maxWidth: '100%',
                      }}
                    >
                      {entry.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
