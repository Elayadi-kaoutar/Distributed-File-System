# DFS Backend

Java implementation of the distributed file system: a **naming server** that owns the directory tree and the locks, and any number of **storage servers** that hold the file data. Everything speaks JSON over HTTP.

## Requirements

- Java 17+
- Maven (only to download the libraries into `lib/`)

## Build

```bash
./build.sh            # Windows: build.bat
```

The script downloads the dependencies (Gson, java-jwt, argon2-jvm, JNA...) into `lib/` if needed and compiles everything into `out/`.

## Run

`DFS_SECRET` (16+ characters) is mandatory and must be the same for the naming server and every storage server.

```bash
export DFS_SECRET="a-secret-of-at-least-16-chars"

# Naming server: <service-port> <registration-port> [--users-file=users.json] [--token-ttl=43200]
java -cp "out:lib/*" naming.NamingServer 8080 8090

# Storage server: <client-port> <command-port> <naming-registration-port> <data-dir>
java -cp "out:lib/*" storage.StorageServer 7000 7001 8090 /tmp/dfs-0
```

On Windows, use `;` instead of `:` in the classpath, or the `run-naming.bat` / `run-storage.bat` helpers.

| Environment variable | Purpose |
|---|---|
| `DFS_SECRET` | master secret for tokens (required) |
| `DFS_SECRET_PREVIOUS` | old secrets accepted during key rotation |
| `DFS_NAMING_HOST` | naming server host seen by a storage server (default: local) |
| `DFS_STORAGE_HOST` | host a storage server announces to the naming server |

## Layout

| Folder | Content |
|---|---|
| `naming/` | naming server, file tree, fair locks, request handlers, auth endpoints |
| `storage/` | storage server, registration, client and command handlers |
| `auth/` | password hashing, user store, JWT, storage tokens, login throttle, secrets |
| `common/` | HTTP and path utilities, `Remote` |
| `jsonhelper/` | request / response objects |
| `test/` | conformance tests and auth token tests |
| `API/` | endpoint documentation |

## API documentation

- [API_Auth.md](API/API_Auth.md)
- [API_Naming_Service.md](API/API_Naming_Service.md)
- [API_Naming_Registration.md](API/API_Naming_Registration.md)
- [API_Storage_Storage.md](API/API_Storage_Storage.md)
- [API_Storage_Command.md](API/API_Storage_Command.md)

## Tests

```bash
make test
```

The conformance tests start the servers with `--no-auth`, because the course tests send no tokens. **Never use `--no-auth` in real use.**

## Security notes

- Passwords are hashed with Argon2id; user tokens are HS256 JWTs; storage tokens are valid 60 s for one path only.
- The storage command interface has no authentication: keep it off untrusted networks.
- `users.json` holds user accounts and is git-ignored.