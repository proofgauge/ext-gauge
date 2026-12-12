#!/usr/bin/env node
// ext-gauge command line. Zero dependencies. Run "node src/cli.js --help".
import { promises as fsp } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { nodeFs, existsNoOpen } from "./node-fs.js";
import { runCheck, runSample, TOOL } from "./core/engine.js";
import { buildView } from "./core/view.js";
import { renderText } from "./core/render-text.js";
import { renderHtml } from "./core/render-html.js";
import { readSnapshot } from "./core/snapshot.js";
import { parseAdvisoryFile } from "./core/advisories.js";
import { BUILTIN_ADVISORIES } from "./core/advisories-data.js";
import { iocCandidates } from "./core/report.js";
import { defaultLocations, VSCODE_FAMILY_DIRS } from "./core/locations.js";
import { parseJsonText } from "./core/util.js";
import { t } from "./core/i18n.js";
import { newReceipt, countOwnFile } from "./core/policy.js";

const HELP = [
  "ext-gauge " + TOOL.version + " - see what your editor and browser extensions can do, and what changed.",
  "",
  "Usage:  node src/cli.js [options]        (or: npm start  for step-by-step questions)",
  "",
  "  --demo                 Show the built-in sample (made-up data). Nothing on your computer is read.",
  "  --dir <folder>         Check this folder instead of the usual places (can repeat).",
  "  --deep                 Also fingerprint every file of each extension (slower).",
  "  --check-iocs           Also check whether published infection files exist (names only, never opened).",
  "  --snapshot [file]      Save a snapshot (default: ~/.ext-gauge/snapshots/).",
  "  --diff [file|latest]   Compare with a snapshot (default: the latest one).",
  "  --json [file]          Write the report as JSON (no file: print JSON instead of text).",
  "  --html [file]          Write a static HTML report (default: ext-gauge-report.html).",
  "  --advisories <file>    Add your own advisory list (JSON). Can repeat.",
  "  --lang en|ja           Language (default: from your system).",
  "  --list-locations       Show the places ext-gauge looks, and exit. Opens nothing.",
  "  --now <ISO time>       Fixed time for reproducible output (also SOURCE_DATE_EPOCH).",
  "  -i, --interactive      Ask questions step by step (same as npm start).",
  "  -h, --help             This help.",
  "",
  "Exit codes: 0 no known-malicious item, 1 known malicious, 2 inconclusive, 3 notable change or usage error."
].join("\n");

const VALUE_FLAGS = new Set(["--dir", "--advisories", "--lang", "--now"]);
const OPTIONAL_VALUE_FLAGS = new Set(["--snapshot", "--diff", "--json", "--html"]);
const BOOL_FLAGS = new Set(["--demo", "--deep", "--check-iocs", "--list-locations", "-i", "--interactive", "-h", "--help"]);

export function parseArgs(argv) {
  const o = { dir: [], advisories: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const eq = a.startsWith("--") ? a.indexOf("=") : -1;
    const flag = eq > 0 ? a.slice(0, eq) : a;
    const inline = eq > 0 ? a.slice(eq + 1) : undefined;
    if (BOOL_FLAGS.has(flag)) { o[flag.replace(/^-+/, "")] = true; continue; }
    if (VALUE_FLAGS.has(flag)) {
      const v = inline !== undefined ? inline : argv[++i];
      if (v === undefined) throw new Error(flag + " needs a value");
      const k = flag.slice(2);
      if (Array.isArray(o[k])) o[k].push(v); else o[k] = v;
      continue;
    }
    if (OPTIONAL_VALUE_FLAGS.has(flag)) {
      let v = inline;
      if (v === undefined && argv[i + 1] !== undefined && !argv[i + 1].startsWith("-")) v = argv[++i];
      o[flag.slice(2)] = v === undefined ? true : v;
      continue;
    }
    throw new Error("unknown option: " + a);
  }
  return o;
}

export function systemLang(env) {
  const s = String(env.EXT_GAUGE_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG || "").toLowerCase();
  return s.startsWith("ja") ? "ja" : "en";
}

function nowFrom(o, env) {
  if (o.now) { if (isNaN(Date.parse(o.now))) throw new Error("--now must be an ISO time"); return new Date(o.now).toISOString().replace(/\.000Z$/, "Z"); }
  if (env.SOURCE_DATE_EPOCH && /^\d+$/.test(env.SOURCE_DATE_EPOCH)) return new Date(Number(env.SOURCE_DATE_EPOCH) * 1000).toISOString().replace(/\.000Z$/, "Z");
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function homeShort(p, home) {
  if (!p) return p;
  if (home && (p === home || p.startsWith(home + path.sep) || p.startsWith(home + "/"))) return "~" + p.slice(home.length).split(path.sep).join("/");
  return p;
}

/** Usual places plus any other "~/.<name>/extensions" folder that has an extensions.json (VS Code forks). Names and existence only. */
export async function discoverLocations(ctx) {
  const locs = defaultLocations(ctx.platform, ctx.home, ctx.env);
  const known = new Set(VSCODE_FAMILY_DIRS.map((v) => v.dir));
  try {
    const ents = await fsp.readdir(ctx.home, { withFileTypes: true });
    for (const e of ents) {
      if (!e.isDirectory() || !e.name.startsWith(".") || known.has(e.name)) continue;
      if (!/^\.[\w.-]+$/.test(e.name) || [".ssh", ".aws", ".gnupg", ".kube", ".docker", ".ext-gauge"].includes(e.name)) continue;
      const p = path.join(ctx.home, e.name, "extensions");
      try { const st = await fsp.lstat(path.join(p, "extensions.json")); if (st.isFile()) locs.push({ kind: "vscode-dir", app: e.name.slice(1) + " (VS Code family)", path: p, discovered: true }); } catch (err) { /* not there */ }
    }
  } catch (e) { /* home not listable */ }
  return locs;
}

function snapshotDir(ctx) { return path.join(ctx.env.EXT_GAUGE_HOME || path.join(ctx.home, ".ext-gauge"), "snapshots"); }

async function latestSnapshot(ctx) {
  const dir = snapshotDir(ctx);
  try {
    const names = (await fsp.readdir(dir)).filter((n) => /^snapshot-.*\.json$/.test(n)).sort();
    return names.length ? path.join(dir, names[names.length - 1]) : null;
  } catch (e) { return null; }
}

async function readJsonFile(p) {
  const r = parseJsonText(await fsp.readFile(p, "utf8"));
  if (!r.ok) throw new Error(p + ": " + r.error);
  return r.value;
}

async function writeOut(p, text) {
  await fsp.mkdir(path.dirname(path.resolve(p)), { recursive: true });
  await fsp.writeFile(p, text, "utf8");
}

function stampName(now) { return now.replace(/[-:]/g, "").replace(/\..*$/, "").replace("T", "-").replace("Z", ""); }

export async function checkIocs(ctx, advisories) {
  const cands = iocCandidates(advisories, ctx.platform, ctx.home, ctx.env);
  const found = [];
  for (const c of cands) if (await existsNoOpen(c.path)) found.push({ advisoryId: c.advisoryId, display: c.display, strength: c.strength, note: c.note });
  return { checked: cands.length, found: found };
}

/** Build targets from options. Returns { targets, notFound }. */
export async function resolveTargets(o, ctx) {
  if (o.dir.length) return { targets: o.dir.map((d) => { const abs = path.resolve(ctx.cwd, d); return { path: abs, kind: "auto", app: null, label: path.basename(abs) || abs, display: homeShort(abs, ctx.home) }; }), notFound: 0 };
  const locs = await discoverLocations(ctx);
  const targets = [];
  let notFound = 0;
  for (const l of locs) {
    if (!(await existsNoOpen(l.path))) { notFound++; continue; }
    targets.push({ path: l.path, kind: l.kind, app: l.app, label: l.app, display: homeShort(l.path, ctx.home) });
  }
  return { targets, notFound };
}

/**
 * The whole CLI as a function (tests call it directly).
 * ctx: { argv, env, cwd, home, platform, stdout(write), stderr(write), stdin, spy }
 */
export async function main(ctx) {
  let o;
  try { o = parseArgs(ctx.argv); } catch (e) { ctx.stderr(String(e.message) + "\n\n" + HELP + "\n"); return 3; }
  if (o.help || o.h) { ctx.stdout(HELP + "\n"); return 0; }
  if (o.interactive || o.i) { const w = await import("./wizard.js"); return w.wizard(ctx); }
  const lang = o.lang === "ja" || o.lang === "en" ? o.lang : systemLang(ctx.env);
  if (o.lang && o.lang !== "ja" && o.lang !== "en") { ctx.stderr("--lang must be en or ja\n"); return 3; }
  let now;
  try { now = nowFrom(o, ctx.env); } catch (e) { ctx.stderr(e.message + "\n"); return 3; }
  if (o["list-locations"]) {
    const locs = await discoverLocations(ctx);
    ctx.stdout(t(lang, "cli.listTitle") + "\n");
    for (const l of locs) ctx.stdout("  " + ((await existsNoOpen(l.path)) ? "[found] " : "[ -   ] ") + l.app + ": " + homeShort(l.path, ctx.home) + "\n");
    return 0;
  }
  const receipt = newReceipt();
  const extra = [];
  const userFiles = [];
  for (const f of o.advisories) {
    let value;
    try { value = await readJsonFile(path.resolve(ctx.cwd, f)); } catch (e) { ctx.stderr(t(lang, "ui.advBad", { error: e.message }) + "\n"); return 3; }
    countOwnFile(receipt, "advisory list (yours)");
    const r = parseAdvisoryFile(value, path.basename(f));
    if (r.errors.length && !r.advisories.length) { ctx.stderr(t(lang, "ui.advBad", { error: r.errors.join("; ") }) + "\n"); return 3; }
    for (const er of r.errors) ctx.stderr("warning: " + er + "\n");
    extra.push.apply(extra, r.advisories);
    userFiles.push(path.basename(f) + " (" + r.advisories.length + ")");
  }
  let result;
  let notFound = 0;
  if (o.demo) {
    result = await runSample({ deep: !!o.deep, extraAdvisories: extra, userAdvisoryFiles: userFiles });
  } else {
    let previous = null;
    if (o.diff) {
      const file = o.diff === true || o.diff === "latest" ? await latestSnapshot(ctx) : path.resolve(ctx.cwd, o.diff);
      if (!file) ctx.stderr(t(lang, "changes.none") + "\n");
      else {
        let value;
        try { value = await readJsonFile(file); } catch (e) { ctx.stderr(e.message + "\n"); return 3; }
        countOwnFile(receipt, "ext-gauge snapshot");
        const rs = readSnapshot(value);
        if (!rs.ok) { ctx.stderr(t(lang, "ui.snapshotBad") + " (" + file + ")\n"); return 3; }
        previous = rs.snapshot;
      }
    }
    const rt = await resolveTargets(o, ctx);
    notFound = rt.notFound;
    const iocs = o["check-iocs"] ? await checkIocs(ctx, BUILTIN_ADVISORIES.concat(extra)) : null;
    result = await runCheck({ fs: nodeFs({ sizes: !!o.deep, spy: ctx.spy }), targets: rt.targets, deep: !!o.deep, extraAdvisories: extra, userAdvisoryFiles: userFiles, previous: previous, iocs: iocs, now: now, receipt: receipt });
    if (o.snapshot) {
      const file = o.snapshot === true ? path.join(snapshotDir(ctx), "snapshot-" + stampName(now) + ".json") : path.resolve(ctx.cwd, o.snapshot);
      await writeOut(file, JSON.stringify(result.snapshot, null, 2) + "\n");
      ctx.stderr(t(lang, "cli.snapshotSaved", { file: homeShort(file, ctx.home) }) + "\n");
    }
  }
  const view = buildView(result.report, lang, { context: "cli", notFound: notFound });
  if (o.html) {
    const file = path.resolve(ctx.cwd, o.html === true ? "ext-gauge-report.html" : o.html);
    await writeOut(file, renderHtml(view));
    ctx.stderr(t(lang, "cli.reportSaved", { file: homeShort(file, ctx.home) }) + "\n");
  }
  const json = JSON.stringify(result.report, null, 2) + "\n";
  if (o.json === true) ctx.stdout(json);
  else {
    if (o.json) { const file = path.resolve(ctx.cwd, o.json); await writeOut(file, json); ctx.stderr(t(lang, "cli.reportSaved", { file: homeShort(file, ctx.home) }) + "\n"); }
    ctx.stdout(renderText(view));
  }
  return result.report.exitCode;
}

export function processCtx() {
  return {
    argv: process.argv.slice(2),
    env: process.env,
    cwd: process.cwd(),
    home: os.homedir(),
    platform: process.platform,
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    stdin: process.stdin
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  process.stdout.on("error", (e) => { if (e && e.code === "EPIPE") process.exit(process.exitCode || 0); });
  main(processCtx()).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write("ext-gauge: " + (e && e.stack || e) + "\n"); process.exitCode = 2; });
}
