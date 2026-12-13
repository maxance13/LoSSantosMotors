@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>24||(a===24&&b>=12)?0:1)" 2>nul
if errorlevel 1 (
  echo Installez Node.js 24 LTS, version 24.12 ou superieure, depuis https://nodejs.org/
  echo Relancez ensuite Lancer.cmd.
  pause
  exit /b 1
)
set "LSM_BIND=127.0.0.1"
set "PORT=3000"
set "SITE_URL=http://127.0.0.1:3000"
set "PUBLIC_SITE=false"
set "DATA_DIR=.runtime"
if not exist "node_modules\.bin\tsc.cmd" (
  echo Installation des dependances Windows...
  call npm.cmd ci --include=dev
  if errorlevel 1 goto failed
)
call npm.cmd run setup
if errorlevel 1 goto failed
echo Ouvrez http://127.0.0.1:3000 dans votre navigateur une fois le serveur demarre.
echo Gardez cette fenetre ouverte. Pour arreter le serveur, utilisez Ctrl+C.
call npm.cmd start
if errorlevel 1 goto failed
exit /b 0
:failed
echo Echec du demarrage. Consultez le message ci-dessus.
pause
exit /b 1
