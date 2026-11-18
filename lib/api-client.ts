/**
 * The one way the client talks to the 810 API. The base URL is configurable so the
 * same client build can run on the web (same origin) or inside the native app shell
 * (pointing at the deployed API). Auth is a bearer token, never a cookie.
 */

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

let tokenGetter: () => Promise<string | null> = async () => null;

/** Called once by the auth layer (Privy) so requests carry the user's access token. */
export function setAccessTokenGetter(getter: () => Promise<string | null>) {
  tokenGetter = getter;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(path: string, init: {method?: string; body?: unknown} = {}): Promise<T> {
  const token = await tokenGetter();
  const headers: Record<string, string> = {Accept: 'application/json'};
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code ?? 'HTTP_ERROR',
      data?.error?.message ?? `Request failed (${res.status}).`
    );
  }
  return data as T;
}
