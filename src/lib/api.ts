/** Every request the interface makes goes through here, so errors always arrive in one shape. */

export class ApiFailure extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; fields?: Record<string, string> };
}

export function failureFrom(status: number, body: ErrorBody | null): ApiFailure {
  const { code = 'unknown', message = 'Something went wrong. Please try again.', fields } = body?.error ?? {};
  return new ApiFailure(status, code, message, fields);
}

export async function api<T = void>(path: string, init: { method?: string; json?: unknown; keepalive?: boolean } = {}): Promise<T> {
  const { method = init.json === undefined ? 'GET' : 'POST', json, keepalive } = init;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      ...(keepalive && { keepalive }),
      ...(json !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) }),
    });
  } catch {
    throw new ApiFailure(0, 'offline', 'Can’t reach the server. Check your connection.');
  }
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : undefined;
  if (!response.ok) throw failureFrom(response.status, body as ErrorBody);
  return body as T;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';
