# DFS Drive: web interface

Web client (React + TypeScript + Tailwind + Lucide) for the distributed file system.

## Run

```bash
npm install
npm run dev          # development (Vite)
npm run build        # type-check + production build
npm start            # serves the build + proxy on http://localhost:9000
```

| Script | Purpose |
|---|---|
| `npm run typecheck` | TypeScript check |
| `npm run check:token-storage` | fails if code in `src/` stores token-like data in the browser |

Proxy settings (environment): `PORT`, `DFS_NAMING_HOST`, `DFS_NAMING_PORT`, `DFS_STORAGE_HOSTS`, `DFS_ALLOWED_ORIGINS`, `DFS_COOKIE_SECURE`.

## Why a proxy?

The Java servers send no CORS headers and answer `405` to `OPTIONS`, so a browser cannot call them directly. `server/proxy.mjs` relays requests (`/dfs/naming/<op>`, `/dfs/storage/<host>/<port>/<op>`) without changing the JSON formats documented in `backend/API`. It is not an open proxy: operations are whitelisted and storage targets are restricted to loopback, the naming host, configured hosts and addresses returned by `/getstorage`.

## Architecture

```
server/        proxy.mjs (relay), index.mjs (static files + proxy)
src/api/       http, auth, naming, storage, locking, fileSystem, nodes
src/context/   Auth, Toast, Cluster, Upload
src/hooks/     useDirectory, useRoute, useTheme, useEntryActions...
src/components/{ui,layout,files,dialogs,upload,servers}
src/pages/     AuthPage, FilesPage, SearchPage, ServersPage
```

## Authentication

- The token never reaches JavaScript: the proxy stores it in an `HttpOnly; SameSite=Strict` cookie (`dfs_session`) and adds `Authorization: Bearer ...` itself.
- Storage calls use the short-lived per-path `storage_token`, renewed automatically on long transfers.
- Cross-site requests are refused (`Origin` / `Sec-Fetch-Site`). Behind a reverse proxy, list the public origin in `DFS_ALLOWED_ORIGINS`.
- The UI shows `/` as "All files"; `lib/scope.ts` adds the `/users/<name>` prefix just before a request leaves the app.
- A 401 from the naming server, or token expiry, sends the user back to the sign-in page.

## Backend behaviour to know

- `/list` returns names, not paths: the UI normalises both forms.
- Locks are advisory: every read / write / delete does `lock`, then the work, then `unlock` in `finally`.
- Size and server lookups avoid the shared lock so they do not distort the replication counter.
- No truncate on storage: "Replace" means delete then recreate; a failed upload removes the partial file.
- No endpoint lists storage servers: the Servers page discovers them through `/getstorage` (a server with no files will not appear).