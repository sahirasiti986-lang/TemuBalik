// Session token & CSRF token live strictly in JS memory (never localStorage/sessionStorage).
let authToken: string | null = null;
let csrfToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function ensureCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  const res = await fetch('/api/csrf', { method: 'GET' });
  const data = (await res.json()) as { csrfToken?: string };
  if (!res.ok || !data.csrfToken) {
    throw new Error('Gagal menyiapkan token keamanan.');
  }
  csrfToken = data.csrfToken;
  return csrfToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  retryCsrf = true
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const isMutating = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  if (isMutating) {
    const token = await ensureCsrfToken();
    headers.set('X-CSRF-Token', token);
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    // Retry once if CSRF token expired on server restart
    if (res.status === 403 && retryCsrf && isMutating && data?.error?.includes('CSRF')) {
      csrfToken = null;
      return apiFetch<T>(url, options, false);
    }
    throw new ApiError(data?.error || 'Terjadi kesalahan saat menghubungi server.', res.status);
  }

  return data as T;
}
