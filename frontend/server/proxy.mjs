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
  'create_directory', 'create_file', 'delete', 'lock', 'unlock',
]);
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

function forward(req, res, host, port, op) {
  const upstream = http.request(
    { host, port, path: `/${op}`, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': req.headers['content-length'] ?? 0 } },
    (up) => {
      res.writeHead(up.statusCode ?? 502, {
        'Content-Type': up.headers['content-type'] ?? 'application/json',
        ...(up.headers['content-length'] ? { 'Content-Length': up.headers['content-length'] } : {}),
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
function forwardAndInspect(req, res, host, port, op, onJson) {
  const upstream = http.request(
    { host, port, path: `/${op}`, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': req.headers['content-length'] ?? 0 } },
    (up) => {
      const chunks = [];
      up.on('data', (c) => chunks.push(c));
      up.on('end', () => {
        const body = Buffer.concat(chunks);
        if (up.statusCode === 200) {
          try { onJson(JSON.parse(body.toString('utf8'))); } catch { /* ignore malformed */ }
        }
        res.writeHead(up.statusCode ?? 502, { 'Content-Type': up.headers['content-type'] ?? 'application/json', 'Content-Length': body.length });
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
  /** host:port pairs the naming server has advertised through /getstorage */
  const advertised = new Set();

  const hostAllowed = (host, port) =>
    LOOPBACK.has(host) || host === namingHost || extraHosts.includes(host) || advertised.has(`${host}:${port}`);

  return function dfsProxy(req, res, next) {
    const url = req.url ?? '';
    if (!url.startsWith('/dfs/')) return next();

    if (url === '/dfs/config' && req.method === 'GET') {
      return sendJson(res, 200, { namingHost, namingPort });
    }
    if (req.method !== 'POST') {
      return sendJson(res, 405, { exception_type: 'IllegalArgumentException', exception_info: 'Only POST is supported.' });
    }

    const parts = url.split('?')[0].split('/').filter(Boolean); // ['dfs', 'naming', op] | ['dfs','storage',host,port,op]

    if (parts[1] === 'naming' && parts.length === 3 && NAMING_OPS.has(parts[2])) {
      const op = parts[2];
      if (op === 'getstorage') {
        return forwardAndInspect(req, res, namingHost, namingPort, op, (json) => {
          if (json?.server_ip && Number.isInteger(json?.server_port)) advertised.add(`${json.server_ip}:${json.server_port}`);
        });
      }
      return forward(req, res, namingHost, namingPort, op);
    }

    if (parts[1] === 'storage' && parts.length === 5 && STORAGE_OPS.has(parts[4])) {
      const host = decodeURIComponent(parts[2]);
      const port = Number(parts[3]);
      if (!Number.isInteger(port) || port < 1 || port > 65535 || !hostAllowed(host, port)) {
        return sendJson(res, 403, { exception_type: 'IllegalArgumentException', exception_info: `Storage endpoint ${host}:${parts[3]} is not allowed.` });
      }
      return forward(req, res, host, port, parts[4]);
    }

    return sendJson(res, 404, { exception_type: 'FileNotFoundException', exception_info: 'Unknown proxy route.' });
  };
}
