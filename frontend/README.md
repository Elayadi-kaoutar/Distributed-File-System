# DFS Drive — interface web

Client web (React + TypeScript + Tailwind + Lucide) pour le système de fichiers distribué
CMU 14-736.

## Lancer

```bash
# 1. backend (inchangé)
export DFS_SECRET="un-secret-d-au-moins-16-caracteres"   # identique pour tous les serveurs
java -cp "out:gson-2.8.6.jar:lib/*" naming.NamingServer 8080 8090
java -cp "out:gson-2.8.6.jar:lib/*" storage.StorageServer 7000 7001 8090 /tmp/dfs-0
java -cp "out:gson-2.8.6.jar:lib/*" storage.StorageServer 7002 7003 8090 /tmp/dfs-1

# 2. interface
cd frontend
npm install
npm run dev                    # http://localhost:9000 (développement)
npm run build && npm start     # production, même port 9000
```

Variables : `PORT` (9000), `DFS_NAMING_HOST` (localhost), `DFS_NAMING_PORT` (8080),
`DFS_STORAGE_HOSTS` (hôtes de stockage distants autorisés, séparés par des virgules).

## Pourquoi un proxy ?

Les serveurs Java n'envoient pas d'en-têtes CORS et répondent 405 à `OPTIONS` : un navigateur ne peut
pas les appeler directement. `server/proxy.mjs` relaie les requêtes telles quelles
(`/dfs/naming/<op>`, `/dfs/storage/<host>/<port>/<op>`), sans changer les formats JSON de `/API`.
Ce n'est pas un proxy ouvert : opérations whitelistées, cibles de stockage limitées à
loopback / hôte du naming server / hôtes configurés / adresses renvoyées par `/getstorage`.

## Architecture

```
server/        proxy.mjs (relais), index.mjs (statique + proxy)
src/api/       http, naming, storage, locking (lock→op→unlock), fileSystem (service), nodes
src/context/   Toast, Cluster (santé + scan), Upload (file d'attente, conflits)
src/hooks/     useDirectory, useRoute (hash), useTheme, useEntryActions…
src/components/{ui,layout,files,dialogs,upload,servers}
src/pages/     FilesPage, SearchPage, ServersPage
```

## Points d'attention (comportement réel du backend)

- `/list` renvoie des **noms** (pas des chemins) : l'UI normalise les deux formes.
- Les verrous sont **consultatifs** : toute lecture/écriture/suppression prend `lock`, puis `unlock` en `finally`.
- Aucun appel `lock/unlock` n'est annulable (évite les verrous orphelins).
- Taille et serveur d'un fichier sont lus **sans** verrou partagé pour ne pas fausser le compteur de
  réplication du naming server ; les lectures réelles (aperçu, téléchargement) verrouillent.
- Pas de troncature côté stockage : « Remplacer » = suppression puis recréation ; un upload échoué supprime le fichier partiel.
- Aucun endpoint ne liste les serveurs de stockage : la page *Storage servers* les découvre via `/getstorage`
  (un serveur sans fichier n'apparaît pas) et mesure l'état/latence avec de vraies requêtes.

## Authentication

Authentication is always on (see `backend/API/API_Auth.md`): the UI shows a sign-in / create-account page.
Both Java servers need the same `DFS_SECRET` in their environment. Only a naming server started with the
tests-only `--no-auth` flag makes the proxy report `authRequired: false` through `/dfs/auth/session`.

Check that no token-like data is stored in the browser: `npm run check:token-storage`.

* **The token never reaches JavaScript.** `POST /dfs/auth/login|register` makes the proxy store the user
  token in an `HttpOnly; SameSite=Strict` cookie (`dfs_session`, `Secure` over HTTPS or when
  `DFS_COOKIE_SECURE=1`). For `/dfs/naming/*` the proxy turns that cookie into `Authorization: Bearer …`;
  Authorization headers sent by the browser are dropped.
* **Storage calls** carry the short-lived, per-path `storage_token` from `/getstorage`. Long transfers renew it
  automatically (`renewing()` in `api/fileSystem.ts`).
* **Cross-site requests are refused** by the proxy (`Origin` / `Sec-Fetch-Site`). Behind a reverse proxy that
  changes the host, list the public origin in `DFS_ALLOWED_ORIGINS` (comma separated).
* **Paths.** The UI always shows `/` as "All files". `lib/scope.ts` adds the `/users/<name>` prefix just before a request
  leaves `api/naming.ts` / `api/storage.ts`.
* **Sessions.** `context/AuthContext.tsx` owns the state (`loading | error | open | anon | authed`). A naming-server 401, or
  the token's own expiry time, returns the user to the sign-in page; changing user resets the per-path caches.
