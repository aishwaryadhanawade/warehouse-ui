const BASE = __API_BASE_URL__.replace(/\/$/, '');
const TOKEN_KEY = 'wms_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: session just won't persist across reloads */
  }
}

export class ApiError extends Error {
  status: number;
  errors: Record<string, string[]>;
  constructor(status: number, detail: string, errors: Record<string, string[]> = {}) {
    super(detail);
    this.status = status;
    this.errors = errors;
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return undefined as T;
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    // An expired/revoked token on a protected call logs the user out; a failed login does not.
    if (res.status === 401 && token && !path.startsWith('/api/auth/login')) onUnauthorized();
    throw new ApiError(res.status, data?.detail ?? `Request failed (${res.status}).`, data?.errors ?? {});
  }
  return data as T;
}

/** First non-empty message for a field, for form helper text. */
export function fieldError(err: unknown, field: string): string | undefined {
  return err instanceof ApiError ? err.errors[field]?.[0] : undefined;
}

/** Message for errors that are not tied to a visible form field. */
export function generalError(err: unknown, fields: string[] = []): string | undefined {
  if (!(err instanceof ApiError)) return err ? 'Something went wrong.' : undefined;
  const hasFieldErrors = fields.some((f) => err.errors[f]);
  const nonField = err.errors.non_field_errors?.[0];
  if (nonField) return nonField;
  if (err.status === 400 && hasFieldErrors) return undefined;
  return err.message;
}
