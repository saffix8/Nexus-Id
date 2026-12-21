// Bundles the extension's TypeScript into dist/ with esbuild (one IIFE per
// entry, no code splitting, since MV3 service workers and extension pages
// load plain scripts). Load the folder apps/extension itself as unpacked:
// manifest.json points at dist/.
//
// Backend and portal addresses come from build configuration (RISK-007), never
// from source. Precedence: env var > --target preset > "local" preset.
//   NEXUSID_API_URL     e.g. https://api.example.com/api/v1
//   NEXUSID_PORTAL_URL  e.g. https://portal.example.com
//   --target=local      http://localhost:4000/api/v1 · http://localhost:3000 (dev-start.sh)
//   --target=docker     http://localhost/api/v1      · http://localhost      (infra nginx :80)
// The API origin is written into manifest.json host_permissions so the
// service worker is allowed to call it.
//
// Module 7 — Browser Extension Interface (Scope v3.0, FE-1 to FE-5)
// Module owner (Scope v3.0 work division): Khuzaifa Baseer (232061)
// Usage: npm run build -w apps/extension   (or: npm run watch -w apps/extension)
// then reload the extension in chrome://extensions.
import { build, context } from "esbuild";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const watch = args.includes("--watch");

const TARGETS = {
  local: { api: "http://localhost:4000/api/v1", portal: "http://localhost:3000" },
  docker: { api: "http://localhost/api/v1", portal: "http://localhost" },
};
const targetName =
  args.find((a) => a.startsWith("--target="))?.slice("--target=".length) ??
  process.env.NEXUSID_TARGET ??
  "local";
const preset = TARGETS[targetName];
if (!preset) {
  console.error(`Unknown --target=${targetName}. Use one of: ${Object.keys(TARGETS).join(", ")}`);
  process.exit(1);
}

function parseUrl(name, value) {
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
    return u;
  } catch {
    console.error(`${name} must be an absolute http(s) URL, got: ${value}`);
    process.exit(1);
  }
}

const apiUrl = parseUrl("NEXUSID_API_URL", (process.env.NEXUSID_API_URL ?? preset.api).replace(/\/+$/, ""));
const portalUrl = parseUrl("NEXUSID_PORTAL_URL", (process.env.NEXUSID_PORTAL_URL ?? preset.portal).replace(/\/+$/, ""));

// Keep manifest host_permissions in step with the configured backend origin.
const manifestPath = path.join(here, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const hostPermissions = [`${apiUrl.origin}/*`];
if (JSON.stringify(manifest.host_permissions) !== JSON.stringify(hostPermissions)) {
  manifest.host_permissions = hostPermissions;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

console.log(`NexusID extension → API ${apiUrl.href.replace(/\/$/, "")} · portal ${portalUrl.origin} (target: ${targetName})`);

const options = {
  absWorkingDir: here,
  entryPoints: {
    background: "src/background/index.ts",
    popup: "src/popup/popup.ts",
  },
  outdir: "dist",
  bundle: true,
  format: "iife",
  target: "chrome120",
  sourcemap: true,
  logLevel: "info",
  define: {
    __NEXUSID_API_URL__: JSON.stringify(apiUrl.href.replace(/\/$/, "")),
    __NEXUSID_PORTAL_URL__: JSON.stringify(portalUrl.href.replace(/\/$/, "")),
  },
  // Use the shared predicate map straight from source so it is never stale.
  alias: {
    "@nexusid/types": path.resolve(here, "../../packages/types/index.ts"),
  },
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
