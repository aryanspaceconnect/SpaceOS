import React, { useEffect, useRef, useState } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { getApiClient } from '../api/client';

const SOFT_KEYS: { label: string; data: string }[] = [
  { label: 'esc', data: '\x1b' },
  { label: 'tab', data: '\t' },
  { label: 'ctrl-c', data: '\x03' },
  { label: 'ctrl-d', data: '\x04' },
  { label: 'ctrl-l', data: '\x0c' },
  { label: 'up', data: '\x1b[A' },
  { label: 'down', data: '\x1b[B' },
  { label: 'left', data: '\x1b[D' },
  { label: 'right', data: '\x1b[C' },
  { label: '|', data: '|' },
  { label: '/', data: '/' },
  { label: '~', data: '~' },
];

export const TerminalApp: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const [status, setStatus] = useState<'connecting' | 'live' | 'closed'>('connecting');
  const [dims, setDims] = useState('100×32');
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new XTerm({
      fontSize: 13.5,
      lineHeight: 1.28,
      fontFamily: '"SF Mono", ui-monospace, Menlo, monospace',
      cursorBlink: true,
      cursorStyle: 'bar',
      theme: {
        background: '#0d0f14',
        foreground: '#f5f5f7',
        cursor: '#0a84ff',
        selectionBackground: 'rgba(10, 132, 255, 0.35)',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    fit.fit();
    setDims(`${term.cols}×${term.rows}`);
    termRef.current = term;

    const client = getApiClient();
    const ws = new WebSocket(client.terminalWsUrl(term.cols, term.rows));
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    setStatus('connecting');

    ws.onopen = () => {
      setStatus('live');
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
      term.writeln('\r\n\x1b[38;5;214mUnable to reach local PTY daemon. Tap Reconnect or restart SpaceOS.\x1b[0m');
    };

    ws.onclose = () => setStatus('closed');

    const inputSub = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(new TextEncoder().encode(data));
      }
    });

    const resizeSub = term.onResize(({ cols, rows }) => {
      setDims(`${cols}×${rows}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'resize', cols, rows }));
      }
    });

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        // ignore resize race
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
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#0d0f14' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 14px',
          fontSize: 11.5,
          color: 'rgba(245,245,247,0.58)',
          borderBottom: '0.5px solid rgba(255,255,255,0.08)',
        }}
      >
        <span className="tabular">
          <span
            className="status-pill-dot"
            style={{
              display: 'inline-block',
              marginRight: 7,
              background: status === 'live' ? '#30d158' : status === 'connecting' ? '#ffd60a' : '#ff453a',
            }}
          />
          {status} · {dims}
        </span>
        <button
          className="btn btn-subtle"
          style={{ padding: '2px 8px', fontSize: 11.5, color: 'rgba(245,245,247,0.8)' }}
          onClick={() => setNonce((n) => n + 1)}
        >
          Reconnect
        </button>
      </div>
      <div ref={containerRef} style={{ flex: 1, minHeight: 0, padding: '8px 10px' }} />
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '7px 10px',
          overflowX: 'auto',
          background: 'rgba(20, 22, 28, 0.96)',
          borderTop: '0.5px solid rgba(255,255,255,0.08)',
        }}
      >
        {SOFT_KEYS.map((k) => (
          <button
            key={k.label}
            className="btn mono"
            style={{
              padding: '4px 10px',
              fontSize: 11,
              borderRadius: 6,
              flexShrink: 0,
              background: 'rgba(255,255,255,0.07)',
              color: '#e5e5ea',
            }}
            onClick={() => sendKey(k.data)}
          >
            {k.label}
          </button>
        ))}
      </div>
    </div>
  );
};
