// scripts/nft/list-routes.mjs
//
// NFT-022 (NFR-022) — the routes the server actually mounts, so SRS §5.3 can be
// compared against reality.
//
// A grep cannot do this correctly: the codebase writes
//     router.post(
//       "/:id/revoke",
// across lines, which a single-line pattern misses, and a route's full path is
// its router's mount prefix plus its own path, which a grep does not know.
//
// With --compare it also reads the API table of SRS §5.3 and diffs the two
// lists, which is the NFT-022 measurement. The SRS writes the method and the
// path in SEPARATE table cells:
//     | API-030 | IF-004 | POST | /api/v1/verification/sessions | ... |
// so a grep for "POST /api/v1/..." finds nothing at all — the two are never
// adjacent in the text.
//
// Usage: node scripts/nft/list-routes.mjs [--json] [--compare]

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const SRC = join(ROOT, "services/backend/src");
const ROUTES_DIR = join(SRC, "routes");

// ── Mount prefixes: app.use(`${API}/users`, usersRouter) ────────────────────
const index = readFileSync(join(SRC, "index.ts"), "utf8");
const apiBase =
  /const API\s*=\s*[`"']([^`"']+)[`"']/.exec(index)?.[1] ?? "/api/v1";

const mounts = new Map(); // router variable -> mount path
for (const [, prefix, variable] of index.matchAll(
  /app\.use\(\s*[`"']([^`"']*?)[`"']\s*,\s*(\w+)\s*\)/g,
)) {
  mounts.set(variable, prefix.replace(/\$\{API\}/, apiBase));
}

// ── Which file each router variable was imported from ───────────────────────
const importedFrom = new Map(); // router variable -> route file
for (const [, variable, spec] of index.matchAll(
  /import\s+(\w+)\s+from\s+["']([^"']+)["']/g,
)) {
  if (spec.includes("routes/")) {
    importedFrom.set(variable, spec.split("routes/")[1].replace(/\.js$/, ".ts"));
  }
}

const fileToMount = new Map();
for (const [variable, mount] of mounts) {
  const file = importedFrom.get(variable);
  if (file) fileToMount.set(file, mount);
}

// ── Each router's own paths, across line breaks ─────────────────────────────
const routes = [];
for (const file of readdirSync(ROUTES_DIR).filter((f) => f.endsWith(".ts"))) {
  const text = readFileSync(join(ROUTES_DIR, file), "utf8");
  const mount = fileToMount.get(file);
  for (const [, method, path] of text.matchAll(
    /\brouter\s*\.\s*(get|post|put|patch|delete)\s*\(\s*[`"']([^`"']*)[`"']/g,
  )) {
    const full = mount === undefined ? `??${path}` : `${mount}${path}`.replace(/\/$/, "") || mount;
    routes.push({
      method: method.toUpperCase(),
      path: full,
      file,
      mounted: mount !== undefined,
    });
  }
}

routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));

// ── SRS §5.3, for --compare ──────────────────────────────────────────────────

/** The documented routes, from the API table of the SRS. */
function srsRoutes() {
  const srs = readFileSync(join(ROOT, "docs/SRS.md"), "utf8");
  const found = new Map(); // "METHOD path" -> API id
  for (const line of srs.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").map((c) => c.trim());
    const apiId = cells.find((c) => /^API-\d+$/.test(c));
    if (!apiId) continue;
    const methodIndex = cells.findIndex((c) =>
      /^(GET|POST|PUT|PATCH|DELETE)$/.test(c),
    );
    if (methodIndex === -1) continue;
    const path = cells[methodIndex + 1];
    if (!path?.startsWith("/")) continue;
    found.set(`${cells[methodIndex]} ${path.replace(/\/$/, "")}`, apiId);
  }
  return found;
}

/** Paths differ harmlessly in their parameter names; compare on the shape. */
const normalise = (key) => key.replace(/:[A-Za-z_]+/g, ":param");

if (process.argv.includes("--compare")) {
  const mounted = new Map(
    routes.map((r) => [`${r.method} ${r.path}`, r]),
  );
  const documented = srsRoutes();

  const mountedNorm = new Map(
    [...mounted.keys()].map((k) => [normalise(k), k]),
  );
  const documentedNorm = new Map(
    [...documented.entries()].map(([k, v]) => [normalise(k), { key: k, apiId: v }]),
  );

  const undocumented = [...mountedNorm].filter(([n]) => !documentedNorm.has(n));
  const unmounted = [...documentedNorm].filter(([n]) => !mountedNorm.has(n));

  console.log(`mounted in the server   ${mounted.size}`);
  console.log(`documented in SRS §5.3  ${documented.size}`);
  console.log(
    `documented AND mounted  ${documented.size - unmounted.length}` +
      `  (${(((documented.size - unmounted.length) / mounted.size) * 100).toFixed(1)}% of mounted)`,
  );

  console.log(`\n── Mounted but NOT in SRS §5.3 (${undocumented.length}) — the NFR-022 gap`);
  for (const [, key] of undocumented) {
    console.log(`  ${key}   ${mounted.get(key).file}`);
  }

  console.log(
    `\n── In SRS §5.3 but NOT mounted in the BACKEND (${unmounted.length})`,
  );
  for (const [, v] of unmounted) console.log(`  ${v.key}   ${v.apiId}`);

  console.log(
    [
      "",
      "Read the second list with care: this script reads services/backend only, so",
      "the SRS entries served by the ISSUER services (:4001-4004) and by the web",
      "portal's own Next.js routes (/api/auth?action=...) appear here although they",
      "are mounted elsewhere. Check those by hand before calling any of them an SRS",
      "error. What is left after that is a genuine discrepancy — API-021",
      "POST /api/v1/users/challenge, for one, answers 404 on the running backend.",
      "",
      "In the first list, health checks and internal routes may be deliberate",
      "exclusions — list them as such rather than counting them as gaps.",
    ].join("\n"),
  );
  process.exit(0);
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(routes, null, 2));
} else {
  for (const r of routes) console.log(`${r.method.padEnd(6)} ${r.path}`);
  console.error(`\n${routes.length} routes mounted`);
  const orphans = routes.filter((r) => !r.mounted);
  if (orphans.length > 0) {
    console.error(
      `${orphans.length} in a router this script could not match to an app.use mount: ` +
        [...new Set(orphans.map((o) => o.file))].join(", "),
    );
  }
}
