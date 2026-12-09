@echo off
cd /d "%~dp0"
REM usage: run-storage.bat 7000 7001 8090 C:\dfs-0   (meme DFS_SECRET que le serveur de nommage)
java -cp "out;lib\*" storage.StorageServer %*
