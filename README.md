# Distributed File System

A distributed file system written in Java, with a modern web UI. Clients browse and manage files that are spread across several **storage servers**, coordinated by a central **naming server**. Access is protected by user accounts (Argon2id passwords + JWT tokens).

Based on the CMU 14-736 project specification.

## Features

**Backend (Java)**
- Naming server: directory tree, file-to-storage mapping, fair shared/exclusive locks on paths
- Storage servers that register dynamically with the naming server
- Replication of frequently read files, invalidation on write
- Authentication: register / login / logout, HS256 JWT user tokens, short-lived (60 s) per-path storage tokens, login throttling, secret rotation
- JSON over HTTP (Gson)

**Web UI (React + TypeScript + Tailwind)**
- File browser (grid and list views, breadcrumbs, sorting), search
- Chunked uploads with progress panel, drag and drop, conflict handling
- Download, preview, delete, move, create file / folder
- Cluster page: topology diagram and live health of the servers
- Light / dark theme, toast notifications
- Session token kept in an `HttpOnly` cookie, never exposed to JavaScript

## Architecture

```
Browser (React UI)
     │
     ▼
Node proxy :9000 ──►  Naming server   (service :8080, registration :8090)
(serves the UI    ──►  Storage server 1..N (client :7000, command :7001, ...)
 + handles CORS
 and auth cookie)
```

The Java servers do not send CORS headers, so the browser talks to a small Node proxy that serves the UI, relays the API calls and turns the session cookie into a `Bearer` token.

## Project structure

```
.
├── backend/          Java servers (naming, storage, auth, common, jsonhelper, test, API docs)
├── frontend/         React UI + Node proxy
├── build/            helper used by the backend Makefile
├── docker-compose.yml
├── run-all.sh / run-all.bat
└── README.md
```

## Requirements

- Java 17+ and Maven (to download the libraries)
- Node.js 18+
- Docker (optional)

## Quick start

`DFS_SECRET` is **required** (16+ characters) and must be identical on every server.

```bash
export DFS_SECRET="a-secret-of-at-least-16-chars"   # PowerShell: $env:DFS_SECRET="..."
./run-all.sh                                         # Windows: run-all.bat
```

Then open http://localhost:9000 and create an account.

### With Docker

```bash
echo "DFS_SECRET=a-secret-of-at-least-16-chars" > .env
docker compose up --build
```

This starts one naming server, two storage servers and the web UI on http://localhost:9000.

### Manual start

```bash
# 1. Build the backend
cd backend && ./build.sh

# 2. Naming server (service port 8080, registration port 8090)
java -cp "out:lib/*" naming.NamingServer 8080 8090

# 3. One or more storage servers (client port, command port, naming registration port, data dir)
java -cp "out:lib/*" storage.StorageServer 7000 7001 8090 /tmp/dfs-0
java -cp "out:lib/*" storage.StorageServer 7002 7003 8090 /tmp/dfs-1

# 4. Web UI
cd ../frontend && npm install && npm run build && npm start
```

On Windows, use `;` instead of `:` in the classpath.

## Tests

```bash
cd backend && make test                                  # conformance tests (run with --no-auth)
cd frontend && npm run typecheck && npm run check:token-storage
```

## Documentation

- [Authentication](backend/API/API_Auth.md)
- [Naming service API](backend/API/API_Naming_Service.md) · [Registration](backend/API/API_Naming_Registration.md)
- [Storage client API](backend/API/API_Storage_Storage.md) · [Storage command API](backend/API/API_Storage_Command.md)
- [Frontend notes](frontend/README.md)

## Security notes

- Never use `--no-auth` outside the test suite.
- The storage command ports (`/storage_create`, `/storage_delete`, `/storage_copy`) are not authenticated: keep them off untrusted networks.
- `users.json` and `.env` are git-ignored: do not commit them.

## Author

Kaoutar Elayadi