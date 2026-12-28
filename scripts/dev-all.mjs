#!/usr/bin/env node
/**
 * Lanzador unificado local para FolioPDF Studio.
 * Inicia el motor local en Python (127.0.0.1:8765) y el frontend Vite (localhost:5173)
 * con cierre limpio de procesos hijos (sin dejar procesos colgados).
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend-pdf');
const IS_WIN = process.platform === 'win32';

const BACKEND_HOST = process.env.FOLIOPDF_PY_HOST || '127.0.0.1';
const BACKEND_PORT = process.env.FOLIOPDF_PY_PORT || '8765';
const FRONTEND_PORT = process.env.FOLIOPDF_WEB_PORT || '5173';

const COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  emerald: '\x1b[32m',
  amber: '\x1b[33m',
  rose: '\x1b[31m',
  dim: '\x1b[2m',
};

function logLine(prefix, color, text) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  for (const line of lines) {
    if (line.trim().length > 0) {
      process.stdout.write(`${color}[${prefix}]${COLORS.reset} ${line}\n`);
    }
  }
}

function validateProjectStructure() {
  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const mainPyPath = path.join(BACKEND_DIR, 'main.py');

  if (!fs.existsSync(pkgPath)) {
    console.error(`${COLORS.rose}[Error] No se encontró package.json en: ${ROOT_DIR}${COLORS.reset}`);
    process.exit(1);
  }
  if (!fs.existsSync(mainPyPath)) {
    console.error(
      `${COLORS.rose}[Error] No se encontró backend-pdf/main.py en: ${BACKEND_DIR}${COLORS.reset}`
    );
    process.exit(1);
  }
  if (!fs.existsSync(path.join(ROOT_DIR, 'node_modules'))) {
    console.error(
      `${COLORS.rose}[Error] Falta la carpeta node_modules. Ejecuta primero: npm install${COLORS.reset}`
    );
    process.exit(1);
  }
}

function commandWorks(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', windowsHide: true });
  return res.status === 0;
}

function detectPythonExecutable() {
  const venvCandidates = IS_WIN
    ? [
        path.join(BACKEND_DIR, '.venv', 'Scripts', 'python.exe'),
        path.join(ROOT_DIR, '.venv', 'Scripts', 'python.exe'),
      ]
    : [
        path.join(BACKEND_DIR, '.venv', 'bin', 'python'),
        path.join(ROOT_DIR, '.venv', 'bin', 'python'),
      ];

  for (const candidate of venvCandidates) {
    if (fs.existsSync(candidate) && commandWorks(candidate)) {
      return { cmd: candidate, isVenv: true };
    }
  }

  for (const sysCmd of IS_WIN ? ['python', 'python3'] : ['python3', 'python']) {
    if (commandWorks(sysCmd)) {
      return { cmd: sysCmd, isVenv: false };
    }
  }

  return null;
}

function hasBackendDependencies(pythonCmd) {
  const check = spawnSync(pythonCmd, ['-c', 'import fastapi, uvicorn, fitz'], {
    stdio: 'ignore',
    windowsHide: true,
  });
  return check.status === 0;
}

const activeChildren = [];
let shuttingDown = false;

function killProcessTree(child) {
  if (!child || !child.pid || child.killed) return;
  if (IS_WIN) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        // Proceso ya cerrado
      }
    }
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${COLORS.dim}Deteniendo FolioPDF Studio y cerrando procesos locales...${COLORS.reset}`);
  for (const child of activeChildren) {
    killProcessTree(child);
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('exit', () => {
  for (const child of activeChildren) {
    killProcessTree(child);
  }
});

// 1. Validar estructura
validateProjectStructure();

console.log('');
console.log(`${COLORS.bold}${COLORS.cyan}============================================================${COLORS.reset}`);
console.log(`${COLORS.bold}  FolioPDF Studio — Arranque Local Unificado${COLORS.reset}`);
console.log(`${COLORS.bold}${COLORS.cyan}============================================================${COLORS.reset}`);

// 2. Detectar e iniciar Motor Python
const pyInfo = detectPythonExecutable();
let pythonStarted = false;

if (!pyInfo) {
  console.log(
    `${COLORS.amber}[Aviso] No se encontró Python en el sistema ni un entorno .venv en backend-pdf/.${COLORS.reset}`
  );
  console.log(
    `${COLORS.dim}        El frontend funcionará normalmente, pero OCR/Compresión/Desbloqueo estarán desconectados.${COLORS.reset}`
  );
} else if (!hasBackendDependencies(pyInfo.cmd)) {
  console.log(
    `${COLORS.amber}[Aviso] Python detectado (${pyInfo.cmd}), pero faltan dependencias del backend (fastapi/uvicorn/pymupdf).${COLORS.reset}`
  );
  console.log(
    `${COLORS.dim}        Instálalas con: cd backend-pdf && pip install -r requirements.txt${COLORS.reset}`
  );
  console.log(
    `${COLORS.dim}        Continuando solo con el frontend...${COLORS.reset}`
  );
} else {
  console.log(
    `${COLORS.emerald}[Python]${COLORS.reset} Usando intérprete: ${pyInfo.cmd}${pyInfo.isVenv ? ' (.venv)' : ' (sistema)'}`
  );
  const pyChild = spawn(
    pyInfo.cmd,
    ['-m', 'uvicorn', 'main:app', '--host', BACKEND_HOST, '--port', BACKEND_PORT],
    {
      cwd: BACKEND_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: !IS_WIN,
      windowsHide: false,
    }
  );
  activeChildren.push(pyChild);
  pythonStarted = true;

  pyChild.stdout.on('data', (chunk) => logLine('Python', COLORS.emerald, chunk));
  pyChild.stderr.on('data', (chunk) => logLine('Python', COLORS.emerald, chunk));
  pyChild.on('exit', (code) => {
    if (!shuttingDown && code !== 0 && code !== null) {
      logLine('Python', COLORS.rose, `El servicio Python finalizó con código ${code}.`);
    }
  });
}

// 3. Iniciar Frontend Vite directamente con Node (evita shell:true y DEP0190 en Node 24+)
const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
const viteChild = spawn(process.execPath, [viteBin, '--port', FRONTEND_PORT], {
  cwd: ROOT_DIR,
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: !IS_WIN,
  windowsHide: false,
});
activeChildren.push(viteChild);

viteChild.stdout.on('data', (chunk) => logLine('Vite', COLORS.cyan, chunk));
viteChild.stderr.on('data', (chunk) => logLine('Vite', COLORS.amber, chunk));
viteChild.on('exit', (code) => {
  if (!shuttingDown) {
    shutdown(code ?? 0);
  }
});

// 4. Mostrar URLs locales
console.log('');
console.log(`  ${COLORS.bold}Frontend (App):${COLORS.reset}    http://localhost:${FRONTEND_PORT}`);
if (pythonStarted) {
  console.log(`  ${COLORS.bold}Motor Python:${COLORS.reset}      http://${BACKEND_HOST}:${BACKEND_PORT}`);
  console.log(`  ${COLORS.bold}Docs API (Swagger):${COLORS.reset} http://${BACKEND_HOST}:${BACKEND_PORT}/docs`);
} else {
  console.log(`  ${COLORS.bold}Motor Python:${COLORS.reset}      ${COLORS.amber}Desconectado (inicia backend-pdf cuando lo necesites)${COLORS.reset}`);
}
console.log(`  ${COLORS.dim}Pulsa Ctrl+C para detener ambos servicios limpiamente.${COLORS.reset}`);
console.log(`${COLORS.bold}${COLORS.cyan}============================================================${COLORS.reset}\n`);
