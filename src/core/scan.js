// Turns folders into a list of installed items. Same code for the CLI (Node files) and the HTML app (picked files).
import { joinPath, parseJsonText, baseName, sha256Hex, uniqSorted, isPlainObject } from "./util.js";
import { guardFs, newReceipt, detectProfileRoot, isDeniedPath } from "./policy.js";
import { isChromiumProfileName, isChromiumExtensionId, appFamilyOf } from "./locations.js";
import { scanVscodeDir, parseVscodeExtension, listTree } from "./parse-vscode.js";
import { scanChromiumExtensionsDir, parseWebExtensionDir } from "./parse-chromium.js";
import { isFirefoxAddonsDb, parseFirefoxAddonsDb } from "./parse-firefox.js";
import { scanGrokPlugins } from "./parse-grok.js";
import { advisoriesForId } from "./advisories.js";

/**
 * Work out what a folder (or single file) is, from names first and contents only where needed.
 * Returns { kind, markers? }. Kinds: vscode-dir, vscode-ext, chromium-extensions, webext, firefox-db,
 * grok-plugins, refused-profile, unknown, missing.
 */
export async function detectKind(fs, path) {
  const st = await fs.stat(path);
  if (!st) return { kind: "missing" };
  if (st.type === "file") {
    const name = baseName(path).toLowerCase();
    if (isDeniedPath(path)) return { kind: "refused-profile", markers: [name] };
    if (name === "extensions.json") {
      const r = parseJsonText(await fs.readText(path));
      if (r.ok && isFirefoxAddonsDb(r.value)) return { kind: "firefox-db" };
      return { kind: "unknown" };
    }
    if (name === "registry.json") return { kind: "grok-registry-file" };
    return { kind: "unknown" };
  }
  if (isDeniedPath(joinPath(path, "x"))) return { kind: "refused-profile", markers: [baseName(path).toLowerCase() || "private folder"] };
  const entries = (await fs.list(path)) || [];
  const names = entries.map((e) => e.name);
  const markers = detectProfileRoot(names);
  if (markers.length) return { kind: "refused-profile", markers: markers };
  const set = new Set(names);
  if (set.has("registry.json")) return { kind: "grok-plugins" };
  if (set.has("package.json")) return { kind: "vscode-ext" };
  if (set.has("manifest.json")) return { kind: "webext" };
  if (set.has("extensions.json")) {
    const r = parseJsonText(await fs.readText(joinPath(path, "extensions.json")));
    if (r.ok && Array.isArray(r.value)) return { kind: "vscode-dir" };
    if (r.ok && isFirefoxAddonsDb(r.value)) return { kind: "firefox-db-folder" };
  }
  const dirs = entries.filter((e) => e.type === "dir");
  if (dirs.some((d) => isChromiumExtensionId(d.name))) return { kind: "chromium-extensions" };
  if (dirs.some((d) => isChromiumProfileName(d.name))) return { kind: "refused-profile", markers: ["browser user data folder"] };
  for (const d of dirs.slice(0, 200)) {
    const s2 = await fs.stat(joinPath(joinPath(path, d.name), "package.json"));
    if (s2 && s2.type === "file") return { kind: "vscode-dir" };
  }
  return { kind: "unknown" };
}

async function scanChromiumUserData(fs, root, ctx) {
  const entries = await fs.list(root);
  if (!entries) return { items: [], notes: ["missing"], skipped: 0 };
  const items = [], notes = [];
  for (const e of entries) {
    if (e.type !== "dir" || !isChromiumProfileName(e.name)) continue;
    const ext = joinPath(joinPath(root, e.name), "Extensions");
    const st = await fs.stat(ext);
    if (!st || st.type !== "dir") continue;
    const r = await scanChromiumExtensionsDir(fs, ext, Object.assign({}, ctx, { profile: e.name, relPrefix: e.name + "/Extensions" }));
    items.push.apply(items, r.items);
  }
  return { items, notes, skipped: 0 };
}

async function scanFirefoxProfiles(fs, root, ctx) {
  const entries = await fs.list(root);
  if (!entries) return { items: [], notes: ["missing"], skipped: 0 };
  const items = [], notes = [];
  for (const e of entries) {
    if (e.type !== "dir") continue;
    const p = joinPath(joinPath(root, e.name), "extensions.json");
    const st = await fs.stat(p);
    if (!st || st.type !== "file") continue;
    const r = parseJsonText(await fs.readText(p));
    if (!r.ok || !isFirefoxAddonsDb(r.value)) { items.push({ surface: "browser", app: ctx.app, browserFamily: "firefox", profile: e.name, key: "browser:" + ctx.app + ":db:" + e.name, id: "extensions.json", name: "extensions.json", version: "", status: "unreadable", error: "extensions.json: " + (r.error || "unexpected format"), caps: [], location: e.name + "/extensions.json" }); continue; }
    const fr = parseFirefoxAddonsDb(r.value, { app: ctx.app, profile: e.name, relPrefix: e.name });
    items.push.apply(items, fr.items);
    notes.push.apply(notes, fr.notes);
  }
  return { items, notes, skipped: 0 };
}

/** Deep mode: hash every file of an item (in memory) and check advisory markers. */
async function deepCheck(fs, item, advisories, receipt) {
  if (!item.dir) return;
  const tree = await listTree(fs, item.dir, 20000);
  const lines = [];
  let hashed = 0, skipped = 0;
  const related = advisoriesForId(item, advisories).filter((a) => Array.isArray(a.deep) && a.deep.length);
  const wanted = new Set();
  for (const a of related) for (const rule of a.deep) wanted.add(String(rule.file));
  const texts = {};
  const hashes = {};
  for (const f of tree.files) {
    const full = joinPath(item.dir, f.rel);
    if (isDeniedPath(full)) { skipped++; continue; }
    let bytes = null;
    try { bytes = await fs.readBytes(full, f.size); } catch (e) { skipped++; continue; }
    if (!bytes) { skipped++; continue; }
    const h = sha256Hex(bytes);
    hashed++;
    lines.push(f.rel + ":" + h);
    if (wanted.has(f.rel) || wanted.has(baseName(f.rel))) {
      hashes[f.rel] = h;
      let s = "";
      for (let i = 0; i < bytes.length; i += 65536) s += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, Math.min(bytes.length, i + 65536))));
      texts[f.rel] = s;
    }
  }
  lines.sort();
  item.deep = { bundleDigest: sha256Hex(lines.join("\n")), filesHashed: hashed, filesSkipped: skipped, truncated: tree.truncated, checkedAdvisories: [] };
  item.deepHits = [];
  for (const a of related) {
    let checked = false;
    for (const rule of a.deep) {
      const rels = Object.keys(hashes).filter((r) => r === rule.file || (r.indexOf("/") === -1 && baseName(r) === rule.file));
      if (!rels.length) continue;
      checked = true;
      for (const rel of rels) {
        if (rule.type === "file-sha256" && Array.isArray(rule.sha256) && rule.sha256.map((x) => String(x).toLowerCase()).includes(hashes[rel])) item.deepHits.push({ advisoryId: a.id, via: "file-sha256", file: rel });
        if (rule.type === "string-in-file" && Array.isArray(rule.strings)) {
          const found = rule.strings.filter((s) => texts[rel].indexOf(s) !== -1);
          if (found.length >= (rule.minMatches || rule.strings.length)) item.deepHits.push({ advisoryId: a.id, via: "string-in-file", file: rel });
        }
      }
    }
    if (checked) item.deep.checkedAdvisories.push(a.id);
  }
  if (!item.deepHits.length) delete item.deepHits;
}

function finishItem(item, target) {
  const capMap = new Map();
  for (const c of item.caps || []) if (!capMap.has(c.id) || capMap.get(c.id) < c.tier) capMap.set(c.id, c.tier);
  item.caps = Array.from(capMap.entries()).map((e) => ({ id: e[0], tier: e[1] })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  item.optional = uniqSorted(item.optional || []);
  item.maxTier = item.caps.reduce((m, c) => Math.max(m, c.tier), 0);
  item.target = target.label;
  if (!item.appFamily) item.appFamily = appFamilyOf(item.app);
  return item;
}

/**
 * Scan targets. rawFs: {list, stat, readText, readBytes}. targets: [{ path, kind, app, label }]
 * (kind "auto" detects from names). options: { deep, advisories, receipt }.
 * Returns { targets: [...], items: [...], receipt }.
 */
export async function scanTargets(rawFs, targets, options) {
  const opts = options || {};
  const receipt = opts.receipt || newReceipt();
  const fs = guardFs(rawFs, { receipt: receipt, deep: !!opts.deep });
  const advisories = opts.advisories || [];
  const outTargets = [];
  const items = [];
  for (const t of targets) {
    const label = t.label || t.app || baseName(t.path) || "folder";
    const res = { label: label, app: t.app || null, kind: t.kind || "auto", display: t.display || null, status: "ok", count: 0, notes: [] };
    try {
      let kind = t.kind || "auto";
      if (kind === "auto") {
        const d = await detectKind(fs, t.path);
        kind = d.kind;
        res.detected = kind;
        if (kind === "refused-profile") { res.status = "refused"; res.markers = d.markers; outTargets.push(res); continue; }
      }
      let r = { items: [], notes: [] };
      const app = t.app || null;
      if (kind === "missing") { res.status = "missing"; outTargets.push(res); continue; }
      if (kind === "vscode-dir") r = await scanVscodeDir(fs, t.path, { app: app || "VS Code", relPrefix: "" });
      else if (kind === "vscode-ext") { const it = await parseVscodeExtension(fs, t.path, baseName(t.path) || "extension", { app: app || "VS Code", relPrefix: "" }, null); r = { items: it ? [it] : [], notes: [] }; }
      else if (kind === "chromium-extensions") r = await scanChromiumExtensionsDir(fs, t.path, { app: app || "Chromium browser", profile: t.profile || null, relPrefix: "" });
      else if (kind === "chromium-userdata") r = await scanChromiumUserData(fs, t.path, { app: app || "Chrome" });
      else if (kind === "webext") { const it = await parseWebExtensionDir(fs, t.path, { app: app || "Browser (unpacked)", location: baseName(t.path) || ".", browserFamily: "unpacked" }); r = { items: it ? [it] : [], notes: [] }; }
      else if (kind === "firefox-profiles") r = await scanFirefoxProfiles(fs, t.path, { app: app || "Firefox" });
      else if (kind === "firefox-db" || kind === "firefox-db-folder") {
        const p = kind === "firefox-db" ? t.path : joinPath(t.path, "extensions.json");
        const pr = parseJsonText(await fs.readText(p));
        r = pr.ok && isFirefoxAddonsDb(pr.value) ? parseFirefoxAddonsDb(pr.value, { app: app || "Firefox", profile: t.profile || null, relPrefix: "" }) : { items: [], notes: ["unreadable"] };
      }
      else if (kind === "grok-plugins") r = await scanGrokPlugins(fs, t.path, { relPrefix: "" });
      else if (kind === "grok-registry-file") { res.status = "unsupported"; res.notes.push("pick-the-folder"); outTargets.push(res); continue; }
      else { res.status = "empty"; res.notes.push("nothing-recognised"); outTargets.push(res); continue; }
      res.kind = kind;
      res.notes = res.notes.concat(r.notes || []);
      if ((r.notes || []).includes("missing")) res.status = "missing";
      for (const it of r.items) {
        if (fs.deep && it.status === "ok") await deepCheck(fs, it, advisories, receipt);
        items.push(finishItem(it, res));
      }
      res.count = r.items.length;
      if (res.status === "ok" && !r.items.length) res.status = "empty";
    } catch (e) {
      res.status = "error";
      res.error = e && e.code === "EXTGAUGE_REFUSED" ? "refused" : String((e && e.message) || e).slice(0, 200);
    }
    outTargets.push(res);
  }
  return { targets: outTargets, items: items, receipt: receipt, deep: !!opts.deep };
}
