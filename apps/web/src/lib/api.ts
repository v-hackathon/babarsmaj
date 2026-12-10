import { AuthUserSummary } from '@babar/shared-types';
import { createTaskId, loadingManager } from './loading-manager';

export function resolveApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL || '';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLoopback = host === 'localhost' || host === '127.0.0.1';
    const pointsToLoopback =
      !configured || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured);
    const mixedContentOnHttps =
      window.location.protocol === 'https:' && configured.startsWith('http://');
    if (mixedContentOnHttps || (!isLoopback && pointsToLoopback)) {
      return '/api/v1';
    }
    return configured || '/api/v1';
  }
    const internal = process.env.INTERNAL_API_URL?.trim();
    if (internal && /^https?:\/\//i.test(internal)) {
      return internal;
    }
    if (configured && /^https?:\/\//i.test(configured)) {
      return configured;
    }
    if (process.env.VERCEL === '1') {
      return '';
    }
    return 'http://127.0.0.1:4000/api/v1';
}

export const API_BASE = resolveApiBase();

let refreshInFlight: Promise<boolean> | null = null;

async function refreshAuthSessionOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(10000) : undefined,
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export type NetworkErrorKind =
  | 'OFFLINE'
  | 'SERVER_UNAVAILABLE'
  | 'TIMEOUT'
  | 'SLOW'
  | 'API_ERROR';

export function emitNetworkSignal(
  kind: 'OK' | 'SLOW' | 'OFFLINE' | 'SERVER_UNAVAILABLE' | 'TIMEOUT',
  detail?: { status?: number; latencyMs?: number; path?: string },
) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('bc:network-signal', {
      detail: { kind, ...detail, timestamp: Date.now() },
    }),
  );
}

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;
  kind: NetworkErrorKind;
  errorCode?: string;
  referenceId?: string;
  requestId?: string;
  maintenance?: {
    enabled: boolean;
    announcement: string;
    expectedCompletionAt: string | null;
  };

  constructor(
    message: string,
    status: number,
    errors?: Record<string, string[]>,
    kind: NetworkErrorKind = 'API_ERROR',
    meta?: {
      errorCode?: string;
      referenceId?: string;
      requestId?: string;
      maintenance?: {
        enabled: boolean;
        announcement: string;
        expectedCompletionAt: string | null;
      };
    },
  ) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.kind = kind;
    this.errorCode = meta?.errorCode;
    this.referenceId = meta?.referenceId;
    this.requestId = meta?.requestId;
    this.maintenance = meta?.maintenance;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string; timeoutMs?: number; silent?: boolean } = {},
): Promise<T> {
  const {
    token,
    headers,
    timeoutMs = 15000,
    signal: externalSignal,
    silent = false,
    ...rest
  } = options;
  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  const taskId = !silent && typeof window !== 'undefined' ? createTaskId('api') : null;
  if (taskId) {
    loadingManager.start(taskId, { category: 'api', label: path });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const buildFetchOptions = (): RequestInit => ({
    ...rest,
    credentials: 'include',
    signal: controller.signal,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
  });

  try {
    const res = await fetch(`${API_BASE}${path}`, buildFetchOptions());
    const latencyMs =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;

    if (res.status === 502 || res.status === 504) {
      emitNetworkSignal('SERVER_UNAVAILABLE', { status: res.status, path });
      const badGwJson = await res.json().catch(() => ({}));
      throw new ApiError(
        badGwJson.message || 'Community server is temporarily unavailable. Please try again shortly.',
        res.status,
        undefined,
        'SERVER_UNAVAILABLE',
        {
          errorCode: badGwJson.errorCode,
          referenceId: badGwJson.referenceId,
          requestId: badGwJson.requestId,
        },
      );
    }

    if (latencyMs > 3800) {
      emitNetworkSignal('SLOW', { latencyMs, path });
    } else {
      emitNetworkSignal('OK', { latencyMs, path });
    }

    if (res.status === 401 && path !== '/auth/refresh' && path !== '/auth/login') {
      const refreshedOk = await refreshAuthSessionOnce();
      if (refreshedOk) {
        const retry = await fetch(`${API_BASE}${path}`, buildFetchOptions());
        const retryJson = await retry.json().catch(() => ({}));
        if (!retry.ok) {
          throw new ApiError(
            Array.isArray(retryJson.message)
              ? retryJson.message.join(', ')
              : retryJson.message || 'Request failed',
            retry.status,
            retryJson.errors,
            retry.status >= 500 ? 'SERVER_UNAVAILABLE' : 'API_ERROR',
            {
              errorCode: retryJson.errorCode,
              referenceId: retryJson.referenceId,
              requestId: retryJson.requestId,
              maintenance: retryJson.maintenance,
            },
          );
        }
        return (retryJson.data !== undefined ? retryJson.data : retryJson) as T;
      } else if (typeof window !== 'undefined' && path !== '/auth/me') {
        window.dispatchEvent(new CustomEvent('bc:session-expired', { detail: { path } }));
      }
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (
        res.status === 503 &&
        json.errorCode === 'MAINTENANCE_MODE' &&
        typeof window !== 'undefined'
      ) {
        window.dispatchEvent(new CustomEvent('bc:maintenance', { detail: json.maintenance }));
      } else if (res.status === 503) {
        emitNetworkSignal('SERVER_UNAVAILABLE', { status: 503, path });
      }

      throw new ApiError(
        Array.isArray(json.message) ? json.message.join(', ') : json.message || 'Request failed',
        res.status,
        json.errors,
        res.status >= 500 ? 'SERVER_UNAVAILABLE' : 'API_ERROR',
        {
          errorCode: json.errorCode,
          referenceId: json.referenceId,
          requestId: json.requestId,
          maintenance: json.maintenance,
        },
      );
    }
    return (json.data !== undefined ? json.data : json) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (timedOut) {
      emitNetworkSignal('TIMEOUT', { path });
      throw new ApiError(
        'Request timed out due to a slow or unstable connection. Please retry.',
        408,
        undefined,
        'TIMEOUT',
      );
    }
    const browserOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    const kind: NetworkErrorKind = browserOffline ? 'OFFLINE' : 'SERVER_UNAVAILABLE';
    emitNetworkSignal(kind, { path });
    throw new ApiError(
      browserOffline
        ? 'You are currently offline. Please check your internet connection.'
        : 'Unable to reach the community server. It may be temporarily restarting.',
      0,
      undefined,
      kind,
    );
  } finally {
    clearTimeout(timer);
    if (taskId) {
      loadingManager.finish(taskId, 'success', 0);
    }
  }
}

export async function fetchCurrentUser(): Promise<AuthUserSummary | null> {
  try {
    const res = await apiFetch<{ authenticated?: boolean; user?: AuthUserSummary | null }>(
      '/auth/session',
      { timeoutMs: 8000, silent: true },
    );
    if (typeof res?.authenticated === 'boolean') {
      return res.user ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

export interface UploadProgressOptions {
  method?: 'POST' | 'PUT' | 'PATCH';
  fileName?: string;
  fileSize?: number;
  label?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (percent: number | null, loaded: number, total: number) => void;
}

export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  opts: UploadProgressOptions = {},
): { promise: Promise<T>; abort: () => void; taskId: string } {
  const taskId = createTaskId('upload');
  const xhr = new XMLHttpRequest();
  let aborted = false;

  const abort = () => {
    if (aborted) return;
    aborted = true;
    try {
      xhr.abort();
    } catch {
      // Ignore abort errors
    }
    loadingManager.finish(taskId, 'canceled', 2200);
  };

  if (typeof window !== 'undefined') {
    loadingManager.start(taskId, {
      category: 'upload',
      label: opts.label || opts.fileName || 'Uploading file',
      fileName: opts.fileName,
      fileSize: opts.fileSize,
      progress: 0,
      onCancel: abort,
    });
  }

  const promise = new Promise<T>((resolve, reject) => {
    xhr.open(opts.method || 'POST', `${API_BASE}${path}`, true);
    xhr.withCredentials = true;
    xhr.timeout = opts.timeoutMs ?? 60000;

    if (opts.signal) {
      if (opts.signal.aborted) {
        abort();
        reject(new ApiError('Upload cancelled', 499, undefined, 'API_ERROR'));
        return;
      }
      opts.signal.addEventListener('abort', abort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
        loadingManager.updateProgress(taskId, pct);
        opts.onProgress?.(pct, ev.loaded, ev.total);
      } else {
        loadingManager.updateProgress(taskId, null);
        opts.onProgress?.(null, ev.loaded, 0);
      }
    };

    xhr.onload = () => {
      let json: Record<string, unknown> = {};
      try {
        json = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        json = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        emitNetworkSignal('OK', { path });
        loadingManager.finish(taskId, 'success', 2000);
        const payload = (json.data !== undefined ? json.data : json) as T;
        resolve(payload);
      } else {
        const msg = Array.isArray(json.message)
          ? json.message.join(', ')
          : typeof json.message === 'string'
            ? json.message
            : 'Upload failed';
        loadingManager.finish(taskId, 'error', 3500);
        reject(
          new ApiError(
            msg,
            xhr.status,
            json.errors as Record<string, string[]> | undefined,
            xhr.status >= 500 ? 'SERVER_UNAVAILABLE' : 'API_ERROR',
            {
              errorCode: typeof json.errorCode === 'string' ? json.errorCode : undefined,
              referenceId: typeof json.referenceId === 'string' ? json.referenceId : undefined,
              requestId: typeof json.requestId === 'string' ? json.requestId : undefined,
            },
          ),
        );
      }
    };

    xhr.onerror = () => {
      const browserOffline =
        typeof navigator !== 'undefined' && navigator.onLine === false;
      const kind: NetworkErrorKind = browserOffline ? 'OFFLINE' : 'SERVER_UNAVAILABLE';
      emitNetworkSignal(kind, { path });
      loadingManager.finish(taskId, 'error', 3500);
      reject(
        new ApiError(
          browserOffline
            ? 'Upload paused — device went offline.'
            : 'Network error during upload. Please retry.',
          0,
          undefined,
          kind,
        ),
      );
    };

    xhr.ontimeout = () => {
      emitNetworkSignal('TIMEOUT', { path });
      loadingManager.finish(taskId, 'error', 3500);
      reject(new ApiError('Upload timed out. Please try again.', 408, undefined, 'TIMEOUT'));
    };

    xhr.onabort = () => {
      reject(new ApiError('Upload cancelled', 499, undefined, 'API_ERROR'));
    };

    xhr.send(formData);
  });

  return { promise, abort, taskId };
}

export async function downloadWithProgress(
  url: string,
  fileName: string,
  opts?: { label?: string; onProgress?: (percent: number | null) => void },
): Promise<void> {
  if (typeof window === 'undefined') return;
  const taskId = createTaskId('download');
  const controller = new AbortController();

  loadingManager.start(taskId, {
    category: 'download',
    label: opts?.label || `Downloading ${fileName}`,
    fileName,
    progress: null,
    onCancel: () => controller.abort(),
  });

  try {
    const res = await fetch(url, { credentials: 'include', signal: controller.signal });
    if (!res.ok) {
      throw new ApiError('File download failed', res.status);
    }

    const total = Number(res.headers.get('content-length') || 0);
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          if (total > 0) {
            const pct = Math.min(100, Math.round((loaded / total) * 100));
            loadingManager.updateProgress(taskId, pct);
            opts?.onProgress?.(pct);
          } else {
            opts?.onProgress?.(null);
          }
        }
      }
    }

    const blob = chunks.length ? new Blob(chunks as BlobPart[]) : await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(blobUrl);
    loadingManager.finish(taskId, 'success', 2000);
  } catch (err) {
    loadingManager.finish(taskId, 'error', 3500);
    throw err;
  }
}
