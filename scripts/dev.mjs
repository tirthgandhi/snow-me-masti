import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);

function readFlag(flagName) {
  const prefix = `${flagName}=`;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === flagName && args[i + 1]) return args[i + 1];
    if (args[i].startsWith(prefix)) return args[i].slice(prefix.length);
  }
  return null;
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => {
      probe.close(() => resolve(true));
    });
    probe.listen(port, "0.0.0.0");
  });
}

async function findFreePort(startPort, attempts = 50) {
  for (let offset = 0; offset < attempts; offset += 1) {
    const candidate = startPort + offset;
    // eslint-disable-next-line no-await-in-loop
    if (await isPortFree(candidate)) return candidate;
  }
  return startPort;
}

const explicitPort = readFlag("--port") || process.env.npm_config_port;
const startFrontendPort = Number(explicitPort || process.env.FRONTEND_PORT || 5173);
const host = readFlag("--host") || "0.0.0.0";
const frontendPort = explicitPort
  ? startFrontendPort
  : await findFreePort(Number.isInteger(startFrontendPort) ? startFrontendPort : 5173);

let backendPort = await findFreePort(Number(process.env.BACKEND_PORT || process.env.PORT || 5000));
if (backendPort === frontendPort) {
  backendPort = await findFreePort(backendPort + 1);
}
const backendUrl = `http://127.0.0.1:${backendPort}`;

const children = [];
let shuttingDown = false;

function startProcess(label, commandArgs, cwd, extraEnv = {}) {
  const child = spawn(process.execPath, commandArgs, {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
  });
  child.on("exit", (code, signal) => {
    if (!shuttingDown) {
      console.log(`[${label}] exited (${signal || code}). Stopping dev servers.`);
      shutdown(code || 0);
    }
  });
  children.push(child);
  return child;
}

startProcess(
  "backend",
  ["src/server.js"],
  path.join(rootDir, "backend"),
  { PORT: String(backendPort), CLIENT_URL: `http://localhost:${frontendPort}` },
);

startProcess(
  "frontend",
  [
    path.join(rootDir, "node_modules/vite/bin/vite.js"),
    "--host", host,
    "--port", String(frontendPort),
    "--strictPort",
  ],
  path.join(rootDir, "frontend"),
  { SCATTER_BACKEND_URL: backendUrl },
);

console.log("\n  SCATTER MASTI dev servers starting…");
console.log(`  Frontend: http://localhost:${frontendPort}/`);
console.log(`  Backend : ${backendUrl}\n`);

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  const timer = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null) child.kill("SIGKILL");
    }
    process.exit(exitCode);
  }, 2000);
  timer.unref();
  Promise.all(
    children.map((child) => new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once("exit", resolve);
    })),
  ).then(() => process.exit(exitCode));
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
