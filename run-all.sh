#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${DFS_SECRET:?Définir DFS_SECRET (16 caractères minimum)}"
[ -d backend/out ] || backend/build.sh
cd backend
trap 'kill 0' INT TERM EXIT
java -cp "out:lib/*" naming.NamingServer 8080 8090 &
sleep 2
java -cp "out:lib/*" storage.StorageServer 7000 7001 8090 /tmp/dfs-0 &
java -cp "out:lib/*" storage.StorageServer 7002 7003 8090 /tmp/dfs-1 &
cd ../frontend
[ -d node_modules ] || npm install
[ -d dist ] || npm run build
npm start &
wait