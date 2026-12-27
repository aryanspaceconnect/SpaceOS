import React, { useEffect, useRef, useState } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { Save, ExternalLink } from 'lucide-react';
import { getApiClient } from '../api/client';

function langExt(path: string) {
  if (path.endsWith('.py')) return python();
  if (path.endsWith('.json')) return json();
  if (path.endsWith('.md')) return markdown();
  return javascript({ typescript: path.endsWith('.ts') || path.endsWith('.tsx'), jsx: path.endsWith('x') });
}

interface EditorAppProps {
  initialPath?: string;
}

export const EditorApp: React.FC<EditorAppProps> = ({ initialPath }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [path, setPath] = useState(initialPath ?? '/home/space/Projects/hello.ts');
  const [status, setStatus] = useState<string>('Ready');

  const mountEditor = (content: string, filePath: string) => {
    viewRef.current?.destroy();
    if (!hostRef.current) return;
    const state = EditorState.create({
      doc: content,
      extensions: [basicSetup, langExt(filePath), oneDark],
    });
    viewRef.current = new EditorView({ state, parent: hostRef.current });
  };

  const openFile = async (target: string) => {
    setStatus('Loading…');
    try {
      const res = await getApiClient().readFile(target);
      mountEditor(res.content, target);
      setStatus(`Loaded ${res.size} bytes`);
    } catch (e) {
      mountEditor(`// New file: ${target}\n`, target);
      setStatus((e as Error).message);
    }
  };

  const saveFile = async () => {
    const content = viewRef.current?.state.doc.toString() ?? '';
    setStatus('Saving…');
    try {
      await getApiClient().writeFile(path, content);
      setStatus('Saved');
    } catch (e) {
      setStatus(`Error: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    openFile(path);
    return () => {
      viewRef.current?.destroy();
    };
  }, []);

  const openVsCode = () => {
    const url = 'http://127.0.0.1:8080';
    if (window.SpaceOsBridge) {
      window.SpaceOsBridge.openBrowser(url);
    } else {
      window.open(url, '_blank');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 10px',
          borderBottom: '1px solid var(--glass-border)',
        }}
      >
        <input
          className="input"
          style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 12 }}
          value={path}
          onChange={(e) => setPath(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && openFile(path)}
        />
        <button className="btn" onClick={() => openFile(path)}>
          Open
        </button>
        <button className="btn btn-primary" onClick={saveFile}>
          <Save size={13} /> Save
        </button>
        <button className="btn" title="Open full VS Code (code-server)" onClick={openVsCode}>
          <ExternalLink size={13} /> VS Code
        </button>
      </div>
      <div ref={hostRef} style={{ flex: 1, minHeight: 0, overflow: 'auto', background: '#282c34' }} />
      <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '3px 10px', borderTop: '1px solid var(--glass-border)' }}>
        {status}
      </div>
    </div>
  );
};
