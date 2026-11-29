// scripts/sync-issuer-env-keys.mjs — second half of `npm run keys:generate`.
//
// The NADRA issuer reads its key pair only from env vars (NADRA_ISSUER_PRIVATE_KEY /
// NADRA_ISSUER_PUBLIC_KEY); the other issuers read services/issuers/<name>/.keys/ directly.
// This copies NADRA's .keys/*.pem into services/issuers/nadra/.env, but only when the
// variable is missing or empty there. It never prints key material.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "services/issuers/nadra");
const envPath = path.join(dir, ".env");
const vars = {
  NADRA_ISSUER_PRIVATE_KEY: path.join(dir, ".keys/.issuer-private-key.pem"),
  NADRA_ISSUER_PUBLIC_KEY: path.join(dir, ".keys/.issuer-public-key.pem"),
};

if (!existsSync(envPath)) {
  const example = path.join(dir, ".env.example");
  if (!existsSync(example)) throw new Error("services/issuers/nadra/.env.example missing");
  writeFileSync(envPath, readFileSync(example, "utf8"), { mode: 0o600 });
  console.log("  created services/issuers/nadra/.env from .env.example");
}

const before = readFileSync(envPath, "utf8");
let env = before;
for (const [name, pemPath] of Object.entries(vars)) {
  const line = new RegExp(`^${name}=(.*)$`, "m");
  const m = env.match(line);
  if (m && m[1].trim() !== "" && m[1].trim() !== '""') {
    console.log(`  ✓ ${name} already set in nadra/.env`);
    continue;
  }
  if (!existsSync(pemPath)) {
    console.warn(`  ! ${path.relative(root, pemPath)} missing, ${name} not set`);
    process.exitCode = 1;
    continue;
  }
  // dotenv expands \n inside double quotes back into real newlines.
  const value = `"${readFileSync(pemPath, "utf8").trim().replace(/\r?\n/g, "\\n")}"`;
  env = m ? env.replace(line, () => `${name}=${value}`) : `${env.replace(/\n?$/, "\n")}${name}=${value}\n`;
  console.log(`  ✓ ${name} written to nadra/.env`);
}
if (env !== before) writeFileSync(envPath, env);
