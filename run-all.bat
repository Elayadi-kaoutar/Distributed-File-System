@echo off
REM Usage: run-all.bat        (production: build + npm start)
REM        run-all.bat dev    (developpement, rechargement auto)
cd /d "%~dp0"
if "%DFS_SECRET%"=="" (echo Definir DFS_SECRET d abord & exit /b 1)
if not exist backend\out call backend\build.bat
start "naming" cmd /k backend\run-naming.bat
timeout /t 2 >nul
start "storage-0" cmd /k backend\run-storage.bat 7000 7001 8090 C:\dfs-0
start "storage-1" cmd /k backend\run-storage.bat 7002 7003 8090 C:\dfs-1
cd frontend
if not exist node_modules call npm install
if /i "%1"=="dev" (
  start "frontend-dev" cmd /k npm run dev
  exit /b 0
)
if not exist dist call npm run build
if not exist dist\index.html (echo ECHEC: npm run build a echoue & exit /b 1)
start "frontend" cmd /k npm start