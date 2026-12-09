@echo off
REM Compile tout le backend (y compris auth\ et test\) dans backend\out
cd /d "%~dp0"
if not exist lib\java-jwt-4.4.0.jar (
  echo lib\ vide: lance d'abord setup-libs.bat
  exit /b 1
)
if exist out rmdir /s /q out
mkdir out
dir /s /b *.java 2>nul | findstr /v /i "\\out\\ \\target\\" > .javafiles.txt
javac -encoding UTF-8 -cp "lib\*" -d out @.javafiles.txt
if errorlevel 1 (echo ECHEC de la compilation & exit /b 1)
del .javafiles.txt
echo OK: classes dans out\
