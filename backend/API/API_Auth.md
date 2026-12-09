# Authentication

Authentication is always on. `--no-auth` exists only for the course conformance tests (`make test`), which send no tokens; never use it otherwise.

```
DFS_SECRET=<at least 16 characters> java -cp ".:gson-2.8.6.jar:lib/*" naming.NamingServer 8080 8090 \
    [--users-file=users.json] [--token-ttl=43200]
DFS_SECRET=<same secret>            java -cp ".:gson-2.8.6.jar:lib/*" storage.StorageServer 7000 7001 8090 /data
```

The libraries (java-jwt, argon2-jvm, ...) are downloaded into `lib/` once with `setup-libs.bat` (or `mvn dependency:copy-dependencies -DoutputDirectory=lib`).

`DFS_SECRET` is shared by the naming server and every storage server. The naming server and
the storage servers refuse to start without it. With `--no-auth` (tests only) nothing below applies
and no token is checked.

## Naming server

| Endpoint | Request | Answer |
|---|---|---|
| `POST /auth/register` | `{ "username", "password" }` | `201` `{ "token", "username", "root", "expires_at" }` |
| `POST /auth/login` | `{ "username", "password" }` | `200` same body |
| `POST /auth/me` | `Authorization: Bearer <token>` | `200` `{ "username", "root", "expires_at" }` |
| `POST /auth/logout` | `Authorization: Bearer <token>` | `200` `{ "success": true }`; **every** token of that user stops working (all devices) |

* Usernames: 3–32 characters, `[a-z0-9_-]`, starting with a letter or digit. Passwords: 8–128 characters.
* Tokens are standard HS256 JWTs. Header `{alg: HS256, typ: JWT, kid}`, claims `{iss: dfs-naming, aud: dfs-user, sub, ver, iat, exp}`.
  `ver` is the user's token version, stored in `users.json`; logout raises it, so older tokens are refused with `401`.
* `root` is the user's home directory (`/users/<username>`), created at registration or login.
* Every other service endpoint needs `Authorization: Bearer <token>` and only accepts paths inside the user's `root`.

| Status | `exception_type` | Meaning |
|---|---|---|
| 400 | `IllegalArgumentException` | invalid username / password format |
| 401 | `AuthenticationException` | wrong credentials, or missing / invalid / expired / revoked token |
| 403 | `SecurityException` | path outside the user's directory |
| 409 | `IllegalStateException` | username already taken |
| 429 | `TooManyRequests` | 5 failed logins for that username and address; wait `Retry-After` seconds (30 s, doubling, max 15 min) |

`/getstorage` answers additionally carry `"storage_token"` (valid 60 seconds, for that one path only): a JWT with
`aud: dfs-storage` and a `path` claim, signed with a different derived key than user tokens.

## Key rotation

Keys are derived from `DFS_SECRET` and identified by the token's `kid` header (computed from the key, nothing to configure).
To change the secret without logging everyone out, on the naming server **and every storage server**:

1. Set `DFS_SECRET=<new secret>` and `DFS_SECRET_PREVIOUS=<old secret>` (several old ones: comma-separated), restart.
   New tokens are signed with the new key; tokens signed with an old one are still accepted.
2. After the longest token lifetime (`--token-ttl`, 12 h by default; storage tokens live 60 s), remove `DFS_SECRET_PREVIOUS`
   and restart. Tokens of the old secret are then refused (`401`).

The token never goes to `localStorage`: the frontend proxy keeps it in an HttpOnly cookie
(`npm run check:token-storage` in `frontend/` fails if code in `src/` starts storing token-like data in the browser).

## Storage server (client interface)

When `DFS_SECRET` is set, `/storage_size`, `/storage_read` and `/storage_write` require
`Authorization: Bearer <storage_token>` where the token was issued for exactly the `path` in the body;
otherwise `401 AuthenticationException`. Storage servers mint their own tokens when they copy
a file from a peer (`/storage_copy`).

The command interface (`/storage_create`, `/storage_delete`, `/storage_copy`) has no authentication:
it is meant for the naming server only, so keep that port off untrusted networks.

## Code layout (`backend/auth`)

| Class | Responsibility |
|---|---|
| `PasswordHasher` | Argon2id (argon2-jvm) |
| `UserStore` | accounts, token versions and their persistence (`users.json`, atomic writes) |
| `Keyring` | signing keys of one token kind, derived from the secrets, picked by `kid` |
| `Jwts` | the only class that uses java-jwt: build, sign and verify (algorithm, issuer, audience, expiry pinned) |
| `TokenService` | user tokens (JWT with `sub`, `ver`) |
| `StorageTokens` | 60-second, single-path storage tokens (JWT with `path`) |
| `LoginThrottle` | failed-login back-off |
| `Secrets` | reads `DFS_SECRET` and `DFS_SECRET_PREVIOUS` |

`naming.AuthService` only turns these into HTTP endpoints and a request filter.
