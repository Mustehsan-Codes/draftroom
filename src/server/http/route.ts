import { z, ZodError } from 'zod';
import { getAuth, getCaller, type Caller } from '../auth';
import { ApiError, forbidden, notFound, tooLarge } from './errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RouteInput<P> {
  request: Request;
  user: Caller;
  params: P;
  url: URL;
}

/** Changes are accepted only from our own pages, on top of the SameSite session cookie. */
async function assertTrustedOrigin(request: Request): Promise<void> {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const origin = request.headers.get('origin');
  const context = await getAuth().$context;
  if (!origin || !context.isTrustedOrigin(origin)) throw forbidden('This request came from another site.');
}

function toResponse(error: unknown, request: Request): Response {
  if (error instanceof ZodError) {
    const fields = Object.fromEntries(error.issues.map((issue) => [issue.path.join('.') || 'body', issue.message]));
    return Response.json({ error: { code: 'invalid_input', message: 'Some of the information is not valid.', fields } }, { status: 422 });
  }
  if (error instanceof ApiError) {
    const { status, code, message, fields } = error;
    return Response.json({ error: { code, message, ...(fields && { fields }) } }, { status });
  }
  const message = error instanceof Error ? error.message.split('\n')[0] : 'Unknown error';
  console.error(JSON.stringify({ level: 'error', method: request.method, path: new URL(request.url).pathname, message }));
  return Response.json({ error: { code: 'internal', message: 'Something went wrong on our side. Please try again.' } }, { status: 500 });
}

/**
 * Wraps every API route: trusted origin, session, id format, one error shape.
 * Handlers take a plain Request, so tests call them exactly as the web server does.
 */
export function route<P extends Record<string, string> = Record<string, never>>(handler: (input: RouteInput<P>) => Promise<unknown>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    try {
      await assertTrustedOrigin(request);
      const user = await getCaller(request.headers);
      if (!user) throw new ApiError(401, 'signed_out', 'Please sign in to continue.');
      // Next.js passes nothing here for routes whose path has no parameters.
      const params = ((await context.params) as P | undefined) ?? ({} as P);
      for (const [name, value] of Object.entries(params)) {
        if (/id$/i.test(name) && !UUID.test(value)) throw notFound();
      }
      const result = await handler({ request, user, params, url: new URL(request.url) });
      if (result instanceof Response) return result;
      return result === undefined ? new Response(null, { status: 204 }) : Response.json(result);
    } catch (error) {
      return toResponse(error, request);
    }
  };
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T, maxBytes = 64 * 1024): Promise<z.infer<T>> {
  const text = await request.text();
  if (text.length > maxBytes) throw tooLarge('This request is too large.');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
  return schema.parse(body);
}

export const readQuery = <T extends z.ZodType>(url: URL, schema: T): z.infer<T> => schema.parse(Object.fromEntries(url.searchParams));
