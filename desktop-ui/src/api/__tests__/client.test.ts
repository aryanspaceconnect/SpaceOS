import { describe, it, expect, vi } from 'vitest';
import { createApiClient } from '../client';

describe('apiClient', () => {
  it('attaches Bearer token header and parses JSON responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const client = createApiClient({
      baseUrl: 'http://127.0.0.1:41234',
      token: 'secret-token',
      fetchImpl: fetchMock,
    });

    const data = await client.health();
    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:41234/api/health',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer secret-token',
        }),
      })
    );
  });

  it('builds authenticated WebSocket URL for terminal PTY', () => {
    const client = createApiClient({
      baseUrl: 'http://127.0.0.1:41234',
      token: 'abc+123',
    });
    expect(client.terminalWsUrl(120, 40)).toBe(
      'ws://127.0.0.1:41234/ws/terminal?token=abc%2B123&cols=120&rows=40'
    );
  });

  it('throws descriptive error on HTTP 403 or 413', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'File too large' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const client = createApiClient({
      baseUrl: 'http://127.0.0.1:41234',
      token: 'secret',
      fetchImpl: fetchMock,
    });

    await expect(client.readFile('/home/space/huge.bin')).rejects.toThrow('File too large');
  });
});
