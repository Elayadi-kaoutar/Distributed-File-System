@echo off
cd /d "%~dp0"
REM L'authentification est toujours active : definir DFS_SECRET avant (--no-auth = tests seulement)
java -cp "out;lib\*" naming.NamingServer 8080 8090 %*
