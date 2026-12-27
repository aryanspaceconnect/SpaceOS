export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: number;
}

export interface FileContent {
  path: string;
  content: string;
  size: number;
}

export interface ServiceStatus {
  id: string;
  name: string;
  description: string;
  running: boolean;
  pid: number | null;
  port: number | null;
  healthPath?: string | null;
  sandboxNote?: string | null;
}

export interface LogEntry {
  seq: number;
  text: string;
}

export interface SystemStats {
  memTotalMb: number;
  memUsedMb: LongNum;
  diskUsedMb: number;
  diskFreeMb: number;
  uptimeSeconds: number;
  activePtySessions: number;
  registeredPorts: number[];
  processCount: number;
  phantomProcessWarning: boolean;
}

type LongNum = number;

export interface BootstrapStatus {
  rootfsReady: boolean;
  busy: boolean;
  stage: string;
  progress: number;
  error: string | null;
  installedPacks: string[];
  bwrapAvailable: boolean;
}

export interface OtaManifest {
  version: string;
  commit: string;
  sha256: string;
  assetName: string;
  changelog: string;
  updatedAt: string;
}

export interface OtaStatus {
  source: string;
  currentVersion: string;
  currentCommit: string;
  repo: string;
  tokenConfigured: boolean;
  autoCheck: boolean;
  busy: boolean;
  stage: string;
  available: OtaManifest | null;
  canRollback: boolean;
  error: string | null;
}

export interface SpaceOsNativeBridge {
  getDaemonBaseUrl(): string;
  getSessionToken(): string;
  reloadDesktop?: () => void;
  openBrowser(url: string): void;
  importFileSaf(): void;
  exportBackupSaf(): void;
  restoreBackupSaf(): void;
  readClipboard(): string;
  writeClipboard(text: string): void;
  setWakeLock(enabled: boolean): void;
  openBatterySettings(): void;
  openDeveloperOptions(): void;
  getDeviceSummary(): string;
}

declare global {
  interface Window {
    SpaceOsBridge?: SpaceOsNativeBridge;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  token: string;
  fetchImpl?: typeof fetch;
}

export function createApiClient(cfg: ApiClientConfig) {
  const baseUrl = cfg.baseUrl.replace(/\/+$/, '');
  const fetchFn = cfg.fetchImpl ?? fetch.bind(globalThis);

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}),
      ...(init.headers as Record<string, string> | undefined),
    };
    if (init.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetchFn(`${baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'same-origin',
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(msg);
    }
    return (await res.json()) as T;
  }

  return {
    baseUrl,
    token: cfg.token,
    health: () => request<{ ok: boolean }>('/api/health'),
    listDir: (path: string) =>
      request<{ entries: FsEntry[] }>(`/api/fs/list?path=${encodeURIComponent(path)}`).then(
        (r) => r.entries
      ),
    readFile: (path: string) =>
      request<FileContent>(`/api/fs/read?path=${encodeURIComponent(path)}`),
    writeFile: (path: string, content: string) =>
      request<{ ok: boolean }>('/api/fs/write', {
        method: 'POST',
        body: JSON.stringify({ path, content }),
      }),
    mkdir: (path: string) =>
      request<{ ok: boolean }>('/api/fs/mkdir', {
        method: 'POST',
        body: JSON.stringify({ path }),
      }),
    rename: (from: string, to: string) =>
      request<{ ok: boolean }>('/api/fs/rename', {
        method: 'POST',
        body: JSON.stringify({ from, to }),
      }),
    trash: (path: string) =>
      request<{ trashedPath: string }>('/api/fs/trash', {
        method: 'POST',
        body: JSON.stringify({ path }),
      }),
    extractZip: (zipPath: string, destDir: string) =>
      request<{ ok: boolean }>('/api/fs/unzip', {
        method: 'POST',
        body: JSON.stringify({ zipPath, destDir }),
      }),
    searchFiles: (rootPath: string, query: string) =>
      request<{ entries: FsEntry[] }>(
        `/api/fs/search?root=${encodeURIComponent(rootPath)}&q=${encodeURIComponent(query)}`
      ).then((r) => r.entries),
    systemStats: () => request<SystemStats>('/api/system/stats'),
    services: () =>
      request<{ services: ServiceStatus[] }>('/api/services').then((r) => r.services),
    startService: (id: string) =>
      request<{ ok: boolean }>(`/api/services/${encodeURIComponent(id)}/start`, { method: 'POST' }),
    stopService: (id: string) =>
      request<{ ok: boolean }>(`/api/services/${encodeURIComponent(id)}/stop`, { method: 'POST' }),
    serviceLogs: (id: string, since = 0) =>
      request<{ lines: LogEntry[] }>(
        `/api/services/${encodeURIComponent(id)}/logs?since=${since}`
      ).then((r) => r.lines),
    readEnv: (id: string) =>
      request<{ content: string }>(`/api/env/${encodeURIComponent(id)}`).then((r) => r.content),
    writeEnv: (id: string, content: string) =>
      request<{ ok: boolean }>(`/api/env/${encodeURIComponent(id)}`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    bootstrapStatus: () => request<BootstrapStatus>('/api/bootstrap/status'),
    startRootfsSetup: () =>
      request<{ ok: boolean }>('/api/bootstrap/rootfs', { method: 'POST' }),
    installPack: (packId: string) =>
      request<{ ok: boolean }>(`/api/bootstrap/packs/${encodeURIComponent(packId)}`, {
        method: 'POST',
      }),
    factoryReset: () =>
      request<{ ok: boolean }>('/api/bootstrap/reset', {
        method: 'POST',
        body: JSON.stringify({ confirm: 'RESET-SPACEOS' }),
      }),
    otaStatus: () => request<OtaStatus>('/api/ota/status'),
    otaSaveConfig: (repo: string, token: string | null, autoCheck: boolean) =>
      request<OtaStatus>('/api/ota/config', {
        method: 'POST',
        body: JSON.stringify({ repo, token, autoCheck }),
      }),
    otaCheck: () => request<{ ok: boolean }>('/api/ota/check', { method: 'POST' }),
    otaApply: () => request<{ ok: boolean }>('/api/ota/apply', { method: 'POST' }),
    otaRollback: () => request<{ ok: boolean }>('/api/ota/rollback', { method: 'POST' }),
    terminalWsUrl: (cols = 100, rows = 32) => {
      const wsBase = baseUrl.replace(/^http/i, 'ws');
      return `${wsBase}/ws/terminal?token=${encodeURIComponent(cfg.token)}&cols=${cols}&rows=${rows}`;
    },
  };
}

let cachedClient: ReturnType<typeof createApiClient> | null = null;

export function getApiClient() {
  if (cachedClient) return cachedClient;
  const bridge = window.SpaceOsBridge;
  const sameOrigin =
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port !== '5173';

  if (sameOrigin) {
    cachedClient = createApiClient({
      baseUrl: window.location.origin,
      token: bridge?.getSessionToken() ?? '',
    });
  } else if (bridge) {
    cachedClient = createApiClient({
      baseUrl: bridge.getDaemonBaseUrl(),
      token: bridge.getSessionToken(),
    });
  } else {
    cachedClient = createApiClient({
      baseUrl: 'http://127.0.0.1:0',
      token: 'preview-mode',
    });
  }
  return cachedClient;
}
