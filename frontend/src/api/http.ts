/**
 * Low-level HTTP client. Every DFS call is a JSON POST; failures arrive either as
 * `{ exception_type, exception_info }` (see jsonhelper/ExceptionReturn.java) or,
 * when the proxy cannot reach a server, as a 502 with `X-DFS-Upstream: unreachable`.
 */

export type DfsErrorKind =
  | 'unreachable'      // server/proxy could not be contacted
  | 'not-found'        // FileNotFoundException
  | 'invalid'          // IllegalArgumentException / 400
  | 'no-storage'       // IllegalStateException (no storage servers registered)
  | 'exists'           // create returned success:false
  | 'range'            // IndexOutOfBoundsException
  | 'unauthorized'     // AuthenticationException / 401: no session, expired token
  | 'forbidden'        // SecurityException / 403: not yours
  | 'throttled'        // TooManyRequests / 429: too many failed sign-ins
  | 'io'               // IOException / 5xx
  | 'timeout'
  | 'unknown';

export class DfsError extends Error {
  constructor(
    public readonly kind: DfsErrorKind,
    message: string,
    public readonly status?: number,
    public readonly detail?: string,
  ) {
    super(message);
    this.name = 'DfsError';
  }
}

interface ExceptionBody { exception_type?: string; exception_info?: string }

const KIND_BY_TYPE: Record<string, DfsErrorKind> = {
  FileNotFoundException: 'not-found',
  IllegalArgumentException: 'invalid',
  IllegalStateException: 'no-storage',
  IndexOutOfBoundsException: 'range',
  AuthenticationException: 'unauthorized',
  SecurityException: 'forbidden',
  TooManyRequests: 'throttled',
  IOException: 'io',
  UpstreamUnreachable: 'unreachable',
};

const STATUS_KIND: Record<number, DfsErrorKind> = { 400: 'invalid', 401: 'unauthorized', 403: 'forbidden', 429: 'throttled' };

const MESSAGES: Record<DfsErrorKind, string> = {
  unreachable: 'Can’t reach the server. Check that it is running.',
  'not-found': 'That item no longer exists.',
  invalid: 'The name or path isn’t valid.',
  'no-storage': 'No storage servers are connected to the naming server.',
  exists: 'An item with that name already exists.',
  range: 'The requested range is outside the file.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: 'You don’t have access to that.',
  throttled: 'Too many attempts. Please wait a moment and try again.',
  io: 'The storage server could not complete the operation.',
  timeout: 'The server took too long to respond.',
  unknown: 'Something went wrong.',
};

export const messageFor = (kind: DfsErrorKind) => MESSAGES[kind];

export function describeError(error: unknown): string {
  if (error instanceof DfsError) return error.message;
  if (error instanceof Error) return error.message;
  return MESSAGES.unknown;
}

export interface RequestOptions {
  signal?: AbortSignal;
  /** Abort the request after this many ms (reported as a `timeout` error). */
  timeoutMs?: number;
  /** Sent as "Authorization: Bearer …" (storage tokens; user tokens live in a cookie the proxy reads). */
  bearer?: string;
}

/**
 * Called when the naming server rejects the session (401), so the app can go back to
 * the sign-in page from anywhere. Storage 401s do not count: those only mean a
 * storage token ran out, which the caller renews.
 */
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) { onSessionExpired = handler; }

export async function post<T = unknown>(url: string, body: unknown, options: RequestOptions = {}): Promise<T> {
  const timeout = options.timeoutMs != null ? AbortSignal.timeout(options.timeoutMs) : undefined;
  const signal = options.signal && timeout ? AbortSignal.any([options.signal, timeout]) : options.signal ?? timeout;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(options.bearer ? { Authorization: `Bearer ${options.bearer}` } : {}) },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (options.signal?.aborted) throw e; // caller cancelled: let AbortError through
    if (timeout?.aborted) throw new DfsError('timeout', MESSAGES.timeout);
    throw new DfsError('unreachable', MESSAGES.unreachable, undefined, String(e));
  }

  const text = await response.text();
  if (!response.ok) {
    const error = toError(response, text);
    if (error.kind === 'unauthorized' && url.startsWith('/dfs/naming/')) onSessionExpired?.();
    throw error;
  }
  return (text ? JSON.parse(text) : undefined) as T; // lock/unlock answer with an empty 200
}

function toError(response: Response, text: string): DfsError {
  if (response.headers.get('X-DFS-Upstream') === 'unreachable') {
    return new DfsError('unreachable', MESSAGES.unreachable, response.status, safeInfo(text));
  }
  let body: ExceptionBody = {};
  try { body = JSON.parse(text) as ExceptionBody; } catch { /* non-JSON error page */ }
  const kind: DfsErrorKind =
    KIND_BY_TYPE[body.exception_type ?? ''] ?? STATUS_KIND[response.status] ?? (response.status >= 500 ? 'io' : 'unknown');
  return new DfsError(kind, MESSAGES[kind], response.status, body.exception_info);
}

function safeInfo(text: string): string | undefined {
  try { return (JSON.parse(text) as ExceptionBody).exception_info; } catch { return undefined; }
}

export const isUnreachable = (e: unknown): boolean => e instanceof DfsError && e.kind === 'unreachable';
