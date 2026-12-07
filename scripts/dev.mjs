// Lokal: API (esbuild watch + node --watch) va Vite dev server birga.
import { spawn } from "node:child_process";
import { context } from "esbuild";

const API_PORT = process.env.API_PORT || "3101";
const WEB_PORT = process.env.PORT || "3100";

const ctx = await context({ bundle: true, platform: "node", packages: "external", format: "esm", target: "node22", sourcemap: true, entryPoints: ["server/index.ts"], outfile: "dist-server/server.js", logLevel: "warning" });
await ctx.rebuild();
await ctx.watch();

function yoq(nom, buyruq, argv, env, shell = false) {
  const p = spawn(buyruq, argv, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], shell });
  for (const [oqim, yoz] of [[p.stdout, console.log], [p.stderr, console.error]])
    oqim.on("data", b => { for (const q of String(b).split(/\r?\n/)) if (q.trim()) yoz(`[${nom}] ${q}`); });
  p.on("exit", kod => { console.error(`[${nom}] to'xtadi (kod ${kod})`); process.exit(kod ?? 1); });
  return p;
}

const api = yoq("api", process.execPath, ["--watch", "--env-file=.env", "dist-server/server.js"], { PORT: API_PORT, HOST: "127.0.0.1" });
const web = yoq("web", process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "--port", WEB_PORT, "--strictPort"], { API_PORT }, process.platform === "win32");

for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { api.kill(); web.kill(); void ctx.dispose(); process.exit(0); });
console.log(`\n  API:    http://127.0.0.1:${API_PORT}\n  Sahifa: http://localhost:${WEB_PORT}\n`);
