@echo off
chcp 65001 >nul
setlocal EnableExtensions

cd /d "%~dp0"

echo.
echo ============================================================
echo   FolioPDF Studio - Lanzador Local (Windows)
echo ============================================================

if not exist "package.json" (
  echo [ERROR] No se encontro package.json en la raiz del proyecto.
  pause
  exit /b 1
)

if not exist "backend-pdf\main.py" (
  echo [ERROR] No se encontro la carpeta backend-pdf\ o backend-pdf\main.py.
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js no esta instalado o no esta en el PATH.
  echo         Descargalo desde https://nodejs.org/ e intentalo de nuevo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] No se encontro node_modules. Instalando dependencias del frontend...
  call npm install
  if errorlevel 1 (
    echo [ERROR] Fallo npm install. Revisa tu conexion o version de Node.js.
    pause
    exit /b 1
  )
)

node scripts\dev-all.mjs
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
  echo.
  echo [AVISO] FolioPDF Studio finalizo con codigo %EXIT_CODE%.
  pause
)

exit /b %EXIT_CODE%
