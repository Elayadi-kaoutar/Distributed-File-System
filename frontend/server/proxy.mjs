/**
 * DFS proxy – a same-origin bridge between the browser and the (unmodified)
 * Java servers.
 *
 * Why it exists: the naming and storage servers send no CORS headers and
 * answer OPTIONS with 405, so a browser cannot call them cross-origin. The
 * storage servers' addresses are also only known at runtime (the naming server
 * hands them out via /getstorage). This module forwards requests verbatim:
 *
 *   POST /dfs/naming/<op>                    → http://<naming host>:<port>/<op>
 *   POST /dfs/storage/<host>/<port>/<op>     → http://<host>:<port>/<op>
 *   GET  /dfs/config                         → { namingHost, namingPort }
 *   POST /dfs/auth/{login,register,logout,session}   → session handling (below)
 *
 * Authentication (always on; only a naming server started with --no-auth, for tests, has none): the proxy is a small
 * "backend for frontend". The user token returned by /auth/login is kept in an
 * HttpOnly, SameSite=Strict cookie and never reaches the page's JavaScript, so
 * an XSS bug cannot steal it. For every /dfs/naming/* call the proxy turns the
 * cookie into "Authorization: Bearer <token>". Storage calls carry the
 * short-lived, per-path storage token the naming server put in /getstorage's
 * answer; that one is passed through as-is. Browser-supplied Authorization
 * headers are never forwarded to the naming server, and cookies never are.
 * Cross-site POSTs are refused (Origin / Sec-Fetch-Site check).
 *
 * Request/response bodies and status codes are passed through untouched, so the
 * REST contract described in /API is exactly what the browser sees. When an
 * upstream cannot be reached the proxy answers 502 with the same
 * { exception_type, exception_info } shape plus `X-DFS-Upstream: unreachable`.
 *
 * It is not an open proxy: only the documented client operations are allowed,
 * and storage targets must be loopback, the naming host, an explicitly
 * configured host (DFS_STORAGE_HOSTS), or an endpoint the naming server itself
 * returned from /getstorage.
 */
import http from 'node:http';

const NAMING_OPS = new Set([
  'is_valid_path', 'getstorage', 'is_directory', 'list',
  'create_directory', 'create_file', 'delete', 'lock', 'unlock', 'storages', 'rename',
]);
const AUTH_OPS = new Set(['login', 'register', 'logout', 'session']);
const COOKIE = 'dfs_session';
const STORAGE_OPS = new Set(['storage_size', 'storage_read', 'storage_write']);
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1']);

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

function sendUnreachable(res, target, err) {
  if (res.headersSent) return res.destroy();
  sendJson(
    res,
    502,
    { exception_type: 'UpstreamUnreachable', exception_info: `Cannot reach ${target}: ${err?.code ?? err?.message ?? err}` },
    { 'X-DFS-Upstream': 'unreachable' },
  );
}

/** Headers sent upstream: JSON body plus, optionally, a bearer token chosen by the proxy. */
function upstreamHeaders(req, bearer) {
  return {
    'Content-Type': 'application/json',
    'Content-Length': req.headers['content-length'] ?? 0,
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
  };
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

const isSecure = (req) => Boolean(req.socket.encrypted) || req.headers['x-forwarded-proto'] === 'https' || process.env.DFS_COOKIE_SECURE === '1';

function sessionCookie(req, token, expiresAt) {
  const maxAge = Math.max(0, Math.floor(expiresAt - Date.now() / 1000));
  return `${COOKIE}=${token}; Path=/dfs; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isSecure(req) ? '; Secure' : ''}`;
}
const clearedCookie = (req) => `${COOKIE}=; Path=/dfs; HttpOnly; SameSite=Strict; Max-Age=0${isSecure(req) ? '; Secure' : ''}`;

/** Reads a small request body (auth calls only). */
function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/** Calls the naming server and buffers the answer: { status, headers, body }. */
function callNaming(host, port, path, body, bearer) {
  return new Promise((resolve, reject) => {
    const upstream = http.request(
      { host, port, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': body.length, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) } },
      (up) => {
        const chunks = [];
        up.on('data', (c) => chunks.push(c));
        up.on('end', () => resolve({ status: up.statusCode ?? 502, headers: up.headers, body: Buffer.concat(chunks) }));
      },
    );
    upstream.on('error', reject);
    upstream.end(body);
  });
}

function forward(req, res, host, port, op, { bearer, clearCookieOn401 } = {}) {
  const upstream = http.request(
    { host, port, path: `/${op}`, method: 'POST', headers: upstreamHeaders(req, bearer) },
    (up) => {
      res.writeHead(up.statusCode ?? 502, {
        'Content-Type': up.headers['content-type'] ?? 'application/json',
        ...(up.headers['content-length'] ? { 'Content-Length': up.headers['content-length'] } : {}),
        // an expired or revoked token is useless: drop the cookie so the UI shows the login page
        ...(clearCookieOn401 && up.statusCode === 401 ? { 'Set-Cookie': clearedCookie(req) } : {}),
      });
      up.pipe(res);
    },
  );
  upstream.on('error', (err) => sendUnreachable(res, `${host}:${port}`, err));
  req.on('aborted', () => upstream.destroy());
  req.pipe(upstream);
  return upstream;
}

/** Collects a small response body (used to learn storage endpoints). */
function forwardAndInspect(req, res, host, port, op, onJson, { bearer, clearCookieOn401 } = {}) {
  const upstream = http.request(
    { host, port, path: `/${op}`, method: 'POST', headers: upstreamHeaders(req, bearer) },
    (up) => {
      const chunks = [];
      up.on('data', (c) => chunks.push(c));
      up.on('end', () => {
        const body = Buffer.concat(chunks);
        if (up.statusCode === 200) {
          try { onJson(JSON.parse(body.toString('utf8'))); } catch { /* ignore malformed */ }
        }
        res.writeHead(up.statusCode ?? 502, {
          'Content-Type': up.headers['content-type'] ?? 'application/json',
          'Content-Length': body.length,
          ...(clearCookieOn401 && up.statusCode === 401 ? { 'Set-Cookie': clearedCookie(req) } : {}),
        });
        res.end(body);
      });
    },
  );
  upstream.on('error', (err) => sendUnreachable(res, `${host}:${port}`, err));
  req.pipe(upstream);
}

export function createDfsProxy(options = {}) {
  const namingHost = options.namingHost || process.env.DFS_NAMING_HOST || 'localhost';
  const namingPort = Number(options.namingPort || process.env.DFS_NAMING_PORT || 8080);
  const extraHosts = String(options.storageHosts || process.env.DFS_STORAGE_HOSTS || '')
    .split(',').map((h) => h.trim()).filter(Boolean);
  const allowedOrigins = String(options.allowedOrigins || process.env.DFS_ALLOWED_ORIGINS || '')
    .split(',').map((o) => o.trim()).filter(Boolean);
  /** host:port pairs the naming server has advertised through /getstorage */
  const advertised = new Set();

  const hostAllowed = (host, port) =>
    LOOPBACK.has(host) || host === namingHost || extraHosts.includes(host) || advertised.has(`${host}:${port}`);

  /** Refuses cross-site requests (a second line of defence next to SameSite=Strict). */
  const sameSite = (req) => {
    if (req.headers['sec-fetch-site'] === 'cross-site') return false;
    const origin = req.headers.origin;
    if (!origin) return true;
    try { return new URL(origin).host === req.headers.host || allowedOrigins.includes(origin); } catch { return false; }
  };

  /** login / register / logout / session. */
  async function handleAuth(req, res, op) {
    try {
      if (op === 'logout') {
        // revoke on the naming server first (every token of the user dies), then drop the cookie
        // whatever happened: the user must never stay "signed in" in the browser after clicking Sign out.
        const token = parseCookies(req.headers.cookie)[COOKIE];
        let revoked = !token;
        if (token) {
          try {
            const up = await callNaming(namingHost, namingPort, '/auth/logout', Buffer.from('{}'), token);
            revoked = up.status === 200 || up.status === 401 || up.status === 404; // 401: already dead, 404: naming server started with --no-auth
          } catch { /* naming server down: cookie is still cleared below */ }
        }
        return sendJson(res, 200, { success: true, revoked }, { 'Set-Cookie': clearedCookie(req) });
      }
      if (op === 'session') {
        const token = parseCookies(req.headers.cookie)[COOKIE];
        const up = await callNaming(namingHost, namingPort, '/auth/me', Buffer.from('{}'), token);
        if (up.status === 404) return sendJson(res, 200, { authRequired: false }); // naming server started with --no-auth (tests only)
        if (up.status === 200) return sendJson(res, 200, { authRequired: true, authenticated: true, ...JSON.parse(up.body.toString('utf8')) });
        return sendJson(res, 200, { authRequired: true, authenticated: false }, token ? { 'Set-Cookie': clearedCookie(req) } : {});
      }
      // login | register
      const up = await callNaming(namingHost, namingPort, `/auth/${op}`, await readBody(req), undefined);
      if (up.status === 200 || up.status === 201) {
        const { token, ...session } = JSON.parse(up.body.toString('utf8'));
        return sendJson(res, up.status, session, { 'Set-Cookie': sessionCookie(req, token, session.expires_at) });
      }
      res.writeHead(up.status, {
        'Content-Type': up.headers['content-type'] ?? 'application/json',
        'Content-Length': up.body.length,
        ...(up.headers['retry-after'] ? { 'Retry-After': up.headers['retry-after'] } : {}),
      });
      res.end(up.body);
    } catch (err) {
      if (err?.message === 'body too large') return sendJson(res, 413, { exception_type: 'IllegalArgumentException', exception_info: 'Request body too large.' });
      sendUnreachable(res, `${namingHost}:${namingPort}`, err);
    }
  }

  return function dfsProxy(req, res, next) {
    const url = req.url ?? '';
    if (!url.startsWith('/dfs/')) return next();

    if (url === '/dfs/config' && req.method === 'GET') {
      return sendJson(res, 200, { namingHost, namingPort });
    }
    if (req.method !== 'POST') {
      return sendJson(res, 405, { exception_type: 'IllegalArgumentException', exception_info: 'Only POST is supported.' });
    }

    if (!sameSite(req)) {
      return sendJson(res, 403, { exception_type: 'SecurityException', exception_info: 'Cross-site requests are not allowed.' });
    }

    const parts = url.split('?')[0].split('/').filter(Boolean); // ['dfs', 'naming', op] | ['dfs','storage',host,port,op]

    if (parts[1] === 'auth' && parts.length === 3 && AUTH_OPS.has(parts[2])) {
      void handleAuth(req, res, parts[2]);
      return;
    }

    if (parts[1] === 'naming' && parts.length === 3 && NAMING_OPS.has(parts[2])) {
      const op = parts[2];
      // the user token comes from the cookie only, whatever the browser sent
      const auth = { bearer: parseCookies(req.headers.cookie)[COOKIE], clearCookieOn401: true };
      if (op === 'getstorage') {
        return forwardAndInspect(req, res, namingHost, namingPort, op, (json) => {
          if (json?.server_ip && Number.isInteger(json?.server_port)) advertised.add(`${json.server_ip}:${json.server_port}`);
        }, auth);
      }
      if (op === 'storages') {
        // advertise them, otherwise the proxy refuses to contact an empty server
        return forwardAndInspect(req, res, namingHost, namingPort, op, (json) => {
          for (const s of json?.storages ?? []) advertised.add(`${s.server_ip}:${s.server_port}`);
        }, auth);
      }
      return forward(req, res, namingHost, namingPort, op, auth);
    }

    if (parts[1] === 'storage' && parts.length === 5 && STORAGE_OPS.has(parts[4])) {
      const host = decodeURIComponent(parts[2]);
      const port = Number(parts[3]);
      if (!Number.isInteger(port) || port < 1 || port > 65535 || !hostAllowed(host, port)) {
        return sendJson(res, 403, { exception_type: 'IllegalArgumentException', exception_info: `Storage endpoint ${host}:${parts[3]} is not allowed.` });
      }
      // a storage token, if any, was obtained from /getstorage and is forwarded untouched
      const m = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '');
      return forward(req, res, host, port, parts[4], { bearer: m?.[1] });
    }

    return sendJson(res, 404, { exception_type: 'FileNotFoundException', exception_info: 'Unknown proxy route.' });
  };
}
