import { build } from "esbuild";
await build({ bundle: true, platform: "node", packages: "external", format: "esm", target: "node22", sourcemap: true, entryPoints: ["server/index.ts"], outfile: "dist-server/server.js" });
await build({ bundle: true, platform: "node", packages: "external", format: "esm", target: "node22", entryPoints: ["scripts/migrate.ts"], outfile: "dist-server/migrate.js" });
