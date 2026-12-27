import React, { useEffect, useRef, useState } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { RotateCw } from 'lucide-react';
import { getApiClient } from '../api/client';

const SOFT_KEYS: { label: string; data: string }[] = [
  { label: 'Esc', data: '\x1b' },
  { label: 'Tab', data: '\t' },
  { label: 'Ctrl+C', data: '\x03' },
  { label: 'Ctrl+D', data: '\x04' },
  { label: '↑', data: '\x1b[A' },
  { label: '↓', data: '\x1b[B' },
  { label: '←', data: '\x1b[D' },
  { label: '→', data: '\x1b[C' },
  { label: '|', data: '|' },
  { label: '/', data: '/' },
  { label: '~', data: '~' },
];

export const TerminalApp: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const [status, setStatus] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new XTerm({
      fontSize: 13.5,
      fontFamily: '"SF Mono", "JetBrains Mono", Menlo, monospace',
      cursorBlink: true,
      theme: {
        background: '#0b0f19',
        foreground: '#e2e8f0',
        cursor: '#38bdf8',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    fit.fit();
    termRef.current = term;

    const client = getApiClient();
    const ws = new WebSocket(client.terminalWsUrl(term.cols, term.rows));
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    setStatus('connecting');

    ws.onopen = () => {
      setStatus('open');
      ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
    };

    ws.onmessage = (evt) => {
      if (evt.data instanceof ArrayBuffer) {
        term.write(new Uint8Array(evt.data));
      } else if (typeof evt.data === 'string') {
        term.write(evt.data);
      }
    };

    ws.onerror = () => {
      setStatus('closed');
      term.writeln('\r\n\x1b[33m[SpaceOS] Terminal daemon offline (normal in browser preview).\x1b[0m');
    };

    ws.onclose = () => setStatus('closed');

    const inputSub = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(new TextEncoder().encode(data));
      }
    });

    const resizeSub = term.onResize(({ cols, rows }) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'resize', cols, rows }));
      }
    });

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        // ignore layout race
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      inputSub.dispose();
      resizeSub.dispose();
      ws.close();
      term.dispose();
    };
  }, [nonce]);

  const sendKey = (data: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(new TextEncoder().encode(data));
    }
    termRef.current?.focus();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#0b0f19' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 10px',
          fontSize: 11,
          color: 'var(--text-muted)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <span>
          <span
            className="status-dot"
            style={{
              background: status === 'open' ? '#28c840' : status === 'connecting' ? '#febc2e' : '#ff5f57',
              marginRight: 6,
            }}
          />
          PTY Session ({status})
        </span>
        <button className="menu-btn" onClick={() => setNonce((n) => n + 1)} style={{ color: '#e2e8f0' }}>
          <RotateCw size={11} /> Reconnect
        </button>
      </div>
      <div ref={containerRef} style={{ flex: 1, minHeight: 0, padding: 4 }} />
      <div
        style={{
          display: 'flex',
          gap: 5,
          padding: '6px 8px',
          overflowX: 'auto',
          background: 'rgba(15,23,42,0.95)',
          borderTop: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        {SOFT_KEYS.map((k) => (
          <button
            key={k.label}
            className="btn"
            style={{ padding: '4px 9px', fontSize: 11.5, fontFamily: 'var(--font-mono)', flexShrink: 0 }}
            onClick={() => sendKey(k.data)}
          >
            {k.label}
          </button>
        ))}
      </div>
    </div>
  );
};
