export type SafeApiResponse = {
  ok: boolean;
  status: number;
  url: string;
  headers: Headers;
  json: <T = any>() => Promise<T>;
  text: () => Promise<string>;
};

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function safeLogUrl(value: string): string {
  try {
    const url = new URL(value, window.location.origin);
    url.search = '';
    url.pathname = url.pathname.replace(/(invitations\/)[^/]+/g, '$1[redacted]');
    return url.pathname;
  } catch {
    return value.replace(/(invitations\/)[^/]+/g, '$1[redacted]').split('?')[0];
  }
}

/** Fetch wrapper used by the active frontend. It consumes the body once and
 * gives existing callers a safe response.json() implementation. */
export async function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<SafeApiResponse> {
  const url = requestUrl(input);
  const method = init?.method || (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET');
  const response = await window.fetch(input, init);
  const contentType = response.headers.get('content-type') || '';
  const body = await response.text();

  const loggedUrl = safeLogUrl(url);
  console.info(`[api] ${method} ${loggedUrl} -> ${response.status} ${contentType || 'no-content-type'}`);

  let parsed: unknown = {};
  if (body.trim()) {
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new Error(`API ${loggedUrl} returned non-JSON content (HTTP ${response.status}).`);
    }
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new Error(`API ${loggedUrl} returned invalid JSON (HTTP ${response.status}).`);
    }
  }

  if (!response.ok) {
    const payload = parsed as { error?: unknown; message?: unknown; code?: unknown };
    const message = typeof payload?.error === 'string'
      ? payload.error
      : typeof payload?.message === 'string' ? payload.message : `Request failed`;
    throw new Error(`${message} [${loggedUrl}, HTTP ${response.status}]`);
  }

  return {
    ok: response.ok,
    status: response.status,
    url: response.url || url,
    headers: response.headers,
    json: async <T = any>() => parsed as T,
    text: async () => body
  };
}
