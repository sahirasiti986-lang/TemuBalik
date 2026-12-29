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

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    if (retryCsrf) {
      await new Promise((r) => setTimeout(r, 600));
      return apiFetch<T>(url, options, false);
    }
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi atau muat ulang halaman.', 0);
  }

  // Retry once if server is momentarily restarting / warming up
  if ((res.status === 502 || res.status === 503 || res.status === 504) && retryCsrf) {
    await new Promise((r) => setTimeout(r, 700));
    return apiFetch<T>(url, options, false);
  }

  const contentType = res.headers.get('content-type') || '';
  let data: { error?: string } | null = null;
  if (contentType.includes('application/json')) {
    try {
      data = (await res.json()) as { error?: string };
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    // Retry once if CSRF token expired on server restart
    if (res.status === 403 && retryCsrf && isMutating && data?.error?.includes('CSRF')) {
      csrfToken = null;
      return apiFetch<T>(url, options, false);
    }
    const fallback = `Terjadi kesalahan saat menghubungi server (HTTP ${res.status}). Silakan muat ulang halaman.`;
    throw new ApiError(data?.error || fallback, res.status);
  }

  if (data === null) {
    throw new ApiError('Respons server tidak berformat JSON. Silakan muat ulang halaman.', res.status);
  }

  return data as T;
}
