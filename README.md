# Distributed File System

A distributed file system in Java: clients browse and manage files stored
across multiple storage servers, coordinated by a naming server. Includes a
modern web UI to browse files, upload/download, and monitor the cluster.

## Features

### Backend
- Naming server: directory tree, file→storage mapping, locking
- Multiple storage servers registering dynamically
- Shared/exclusive locks on paths
- Replication of frequently read files, invalidation on write
- JSON over HTTP (Gson)

### Web UI
- File browser with grid and list views, breadcrumbs, sorting
- Upload in chunks with a progress panel, drag-and-drop, conflict handling
- Download, delete, create folder/file, file preview
- Search across the file system
- Cluster page: topology diagram and live health of servers (polled every 10 s)
- Toast notifications, light/dark theme
- Safe operations: every action goes through `withLock()` (lock → work → unlock in `finally`)

## Architecture

```
Browser (React UI)
     │
     ▼
Node proxy :9000  ──►  Naming server
(serves UI +      ──►  Storage server 1..N
 fixes CORS)
```

The proxy exists so the browser can talk to the Java servers without CORS
issues. No changes to the Java code are needed.

## Project structure

```
.
├── API/  common/  jsonhelper/  naming/  storage/  test/   # Java backend
├── Makefile
├── gson-2.8.6.jar
└── frontend/
    ├── server/    # Node proxy + static server
    └── src/
        ├── api/         # naming, storage, locking, fileSystem, http
        ├── context/     # Toast, Cluster, Upload state
        ├── hooks/  lib/
        ├── components/  # ui, layout, files, dialogs, upload, servers
        └── pages/       # FilesPage, SearchPage, ServersPage
```

## Requirements

- Java 8+ and `make`
- Node.js 18+

## Run

### 1. Backend
```bash
make
java -cp build:gson-2.8.6.jar naming.NamingServer
java -cp build:gson-2.8.6.jar storage.StorageServer <storage-dir>
```

### 2. Frontend
```bash
cd frontend
npm install
npm run build
node server/index.mjs        # http://localhost:9000
```

For development:
```bash
npm run dev
```

## Tests
```bash
make test
```

## Documentation
See `14736_project3_dfs.pdf` for the original specification.

## Author
Kaoutar Elayadi
