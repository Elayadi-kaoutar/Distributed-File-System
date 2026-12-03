# DFS Drive — interface web

Client web (React + TypeScript + Tailwind + Lucide) pour le système de fichiers distribué
CMU 14-736.

## Lancer

```bash
# 1. backend (inchangé)
java -cp out:gson-2.8.6.jar naming.NamingServer 8080 8090
java -cp out:gson-2.8.6.jar storage.StorageServer 7000 7001 8090 /tmp/dfs-0
java -cp out:gson-2.8.6.jar storage.StorageServer 7002 7003 8090 /tmp/dfs-1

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
