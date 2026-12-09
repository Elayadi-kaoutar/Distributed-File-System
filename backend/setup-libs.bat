@echo off
REM Telecharge les dependances (java-jwt, jackson, argon2, jna, gson) dans backend\lib
cd /d "%~dp0"
where mvn >nul 2>nul
if %errorlevel%==0 (
  echo [Maven trouve] copie des dependances dans lib\ ...
  call mvn -q dependency:copy-dependencies -DoutputDirectory=lib
  goto :done
)
echo [Maven absent] telechargement direct depuis Maven Central ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-libs.ps1"
:done
echo.
dir /b lib
