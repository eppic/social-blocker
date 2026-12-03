#!/usr/bin/env node
/*
 * Has Mozilla sign the extension (channel "unlisted" = not listed in the store)
 * and puts everything for the GitHub Pages site in place:
 *
 *   <eppic.github.io>/public/social-blocker/
 *     social-blocker-<version>.xpi   signed version (kept, for updates)
 *     social-blocker.xpi             always the newest – the install button points here
 *     updates.json                   update manifest (manifest.json → update_url)
 *     index.html, icon.svg           install page
 *
 * Usage:       pnpm release [path/to/eppic.github.io]       (default: ../eppic.github.io)
 * Page only:   pnpm release --page-only                       (no signing, for previewing)
 * Already signed (e.g. mailed by AMO): pnpm release --xpi path/to/file.xpi
 *
 * AMO API keys: WEB_EXT_API_KEY and WEB_EXT_API_SECRET as environment variables
 * or as KEY=VALUE lines in ~/.config/web-ext/amo.env
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const pageOnly = args.includes("--page-only");
const xpiIndex = args.indexOf("--xpi");
const givenXpi = xpiIndex >= 0 ? path.resolve(args.splice(xpiIndex, 2)[1] || "") : null;
const pagesRepo = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(ROOT, "..", "eppic.github.io"));

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
const { version, name } = manifest;
const gecko = manifest.browser_specific_settings.gecko;
const publicUrl = new URL(".", gecko.update_url); // https://eppic.github.io/social-blocker/
const outDir = path.join(pagesRepo, "public", decodeURIComponent(publicUrl.pathname));
const KEY_FILE = path.join(os.homedir(), ".config", "web-ext", "amo.env");
const RELEASE_FILE = /^social-blocker-(\d+(?:\.\d+)*)\.xpi$/;

function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

function step(message) {
  console.log(`\n▸ ${message}`);
}

function run(cmd, cmdArgs) {
  try {
    execFileSync(cmd, cmdArgs, { cwd: ROOT, stdio: "inherit" });
  } catch {
    fail(`Failed: ${cmd} ${cmdArgs.join(" ")}`);
  }
}

function loadKeys() {
  if (fs.existsSync(KEY_FILE)) {
    for (const line of fs.readFileSync(KEY_FILE, "utf8").split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?(WEB_EXT_API_KEY|WEB_EXT_API_SECRET)\s*=\s*["']?([^"'\s]+)["']?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
  if (!process.env.WEB_EXT_API_KEY || !process.env.WEB_EXT_API_SECRET) {
    fail(
      "AMO API keys are missing.\n" +
        "  1. Open https://addons.mozilla.org/developers/addon/api/key/ (log in, accept the developer agreement)\n" +
        "  2. Generate keys and store them like this:\n" +
        `       mkdir -p ${path.dirname(KEY_FILE)}\n` +
        `       printf 'WEB_EXT_API_KEY=user:…\\nWEB_EXT_API_SECRET=…\\n' > ${KEY_FILE}\n` +
        `       chmod 600 ${KEY_FILE}`
    );
  }
}

function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** Builds updates.json from all published versions in the folder. */
function writeUpdatesJson() {
  const releases = fs
    .readdirSync(outDir)
    .map((file) => file.match(RELEASE_FILE))
    .filter(Boolean)
    .map(([file, v]) => ({ file, version: v }))
    .sort((a, b) => compareVersions(a.version, b.version));
  const updates = releases.map((r) => ({
    version: r.version,
    update_link: new URL(r.file, publicUrl).href,
    update_hash: `sha256:${sha256(path.join(outDir, r.file))}`,
  }));
  const json = { addons: { [gecko.id]: { updates } } };
  fs.writeFileSync(path.join(outDir, "updates.json"), `${JSON.stringify(json, null, 2)}\n`);
  return releases;
}

function writePage() {
  const template = fs.readFileSync(path.join(ROOT, "site", "index.html"), "utf8");
  const html = template
    .replaceAll("{{NAME}}", name)
    .replaceAll("{{VERSION}}", version)
    .replaceAll("{{XPI}}", "social-blocker.xpi");
  fs.writeFileSync(path.join(outDir, "index.html"), html);
  fs.copyFileSync(path.join(ROOT, "icons", "icon.svg"), path.join(outDir, "icon.svg"));
}

/* ---------- Flow ---------- */

if (!fs.existsSync(path.join(pagesRepo, "public"))) fail(`GitHub Pages repo not found (no public/): ${pagesRepo}`);
fs.mkdirSync(outDir, { recursive: true });

if (pageOnly) {
  writePage();
  console.log(`Install page written: ${path.join(outDir, "index.html")}`);
  process.exit(0);
}

const versionFile = path.join(outDir, `social-blocker-${version}.xpi`);
if (fs.existsSync(versionFile)) {
  fail(`Version ${version} is already published. Bump "version" in manifest.json first.`);
}

function sign() {
  loadKeys();

  step("Tests");
  run("node", ["tests/run.js"]);

  step("web-ext lint");
  run("pnpm", ["dlx", "web-ext", "lint", "--self-hosted", "--warnings-as-errors"]);

  step(`Having Mozilla sign version ${version} (unlisted) – this usually takes a few minutes`);
  const artifactsDir = path.join(ROOT, "web-ext-artifacts");
  const started = Date.now();
  run("pnpm", ["dlx", "web-ext", "sign", "--channel=unlisted", "--artifacts-dir", artifactsDir]);

  const newest = fs
    .readdirSync(artifactsDir)
    .filter((f) => f.endsWith(".xpi"))
    .map((f) => path.join(artifactsDir, f))
    .filter((f) => fs.statSync(f).mtimeMs >= started - 1000)
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  if (!newest) fail(`No new signed .xpi found in ${artifactsDir}.`);
  return newest;
}

if (givenXpi && !fs.existsSync(givenXpi)) fail(`File not found: ${givenXpi}`);
const signed = givenXpi || sign();

step("Copying into the site");
fs.copyFileSync(signed, versionFile);
fs.copyFileSync(signed, path.join(outDir, "social-blocker.xpi"));
const releases = writeUpdatesJson();
writePage();

const rel = path.relative(pagesRepo, outDir);
console.log(`
✓ Done: ${rel}/ (${releases.map((r) => r.version).join(", ")})

Now publish:
  cd ${pagesRepo}
  git add ${rel}
  git commit -m "Eppic's Social Blocker ${version}"
  git push

Then installable at ${publicUrl.href}
Installed copies fetch new versions automatically via ${gecko.update_url}
`);
