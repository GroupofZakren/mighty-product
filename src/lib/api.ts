export interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (!path.startsWith('/')) return `${API_BASE}/${path}`;
  return `${API_BASE}${path}`;
}

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<ApiResponse<T>> {
  const { token, headers: rawHeaders, ...rest } = options;
  const headers = new Headers(rawHeaders);

  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'MightyProduct');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (rest.body && typeof rest.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(apiUrl(path), {
      credentials: 'include',
      ...rest,
      headers,
    });

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      const text = await res.text().catch(() => '');
      const looksLikeHtml = text.trimStart().startsWith('<');
      return {
        ok: false,
        status: res.status,
        data: null,
        error:
          looksLikeHtml || res.status === 404
            ? 'Backend API not found (HTTP 404). Make sure you deploy via GitHub or Netlify CLI (not drag-and-drop of dist/) so Netlify Functions are active.'
            : `Unexpected server response (HTTP ${res.status}).`,
      };
    }

    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: json,
        error: json?.error || `Request failed (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: json,
      error: null,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Unable to reach the server. Please check your internet connection and try again.',
    };
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
