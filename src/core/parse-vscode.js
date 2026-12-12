// VS Code family (VS Code, Cursor, Windsurf / Devin Desktop, VSCodium, ...): "<app>/extensions" folders.
import { joinPath, parseJsonText, hostOfUrl, uniqSorted, compareVersions, isPlainObject } from "./util.js";
import { ideContributionCaps } from "./capabilities.js";
import { appFamilyOf } from "./locations.js";

const NATIVE_RE = /\.(node|dll|so|dylib|exe)(\.\d+)*$/i;
const PLATFORM_SUFFIX_RE = /-(win32|linux|darwin|alpine|web)-([a-z0-9]+)$/;

/** List every file under dir (names and sizes only). Symlinks are not followed. Stops at cap. */
export async function listTree(fs, dir, cap) {
  const limit = cap || 20000;
  const out = [];
  let truncated = false;
  async function walk(abs, rel) {
    if (out.length >= limit) { truncated = true; return; }
    const entries = await fs.list(abs);
    if (!entries) return;
    for (const e of entries) {
      if (out.length >= limit) { truncated = true; return; }
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.type === "dir") await walk(joinPath(abs, e.name), r);
      else if (e.type === "file") out.push({ rel: r, size: typeof e.size === "number" ? e.size : -1 });
    }
  }
  await walk(dir, "");
  return { files: out, truncated };
}

async function readJsonIfExists(fs, p) {
  const st = await fs.stat(p);
  if (!st || st.type !== "file") return { exists: false };
  const parsed = parseJsonText(await fs.readText(p));
  return parsed.ok ? { exists: true, ok: true, value: parsed.value } : { exists: true, ok: false, error: parsed.error };
}

function normRepo(repo) {
  if (typeof repo === "string") return hostOfUrl(repo.replace(/^git\+/, "")) || (/^github:|^[\w-]+\/[\w.-]+$/.test(repo) ? "github.com" : null);
  if (isPlainObject(repo) && typeof repo.url === "string") return hostOfUrl(repo.url.replace(/^git\+/, ""));
  return null;
}

/** Read one installed extension folder. */
export async function parseVscodeExtension(fs, extDir, folderName, ctx, meta) {
  const app = ctx.app || "VS Code";
  const base = { surface: "ide", app: app, appFamily: appFamilyOf(app), location: ctx.relPrefix ? ctx.relPrefix + "/" + folderName : folderName, dir: extDir };
  let pj;
  try {
    const r = await readJsonIfExists(fs, joinPath(extDir, "package.json"));
    if (!r.exists) return null;
    if (!r.ok) return Object.assign(base, { key: "ide:" + app + ":" + folderName.toLowerCase(), id: folderName.toLowerCase(), name: folderName, version: "", status: "unreadable", error: "package.json: " + r.error, caps: [] });
    pj = r.value;
  } catch (e) {
    return Object.assign(base, { key: "ide:" + app + ":" + folderName.toLowerCase(), id: folderName.toLowerCase(), name: folderName, version: "", status: "unreadable", error: String(e.message || e), caps: [] });
  }
  if (!isPlainObject(pj)) pj = {};
  const publisher = String(pj.publisher || "").trim();
  const nm = String(pj.name || "").trim();
  const id = (publisher && nm ? publisher + "." + nm : folderName.replace(/-\d[\w.\-]*$/, "")).toLowerCase();
  let display = typeof pj.displayName === "string" ? pj.displayName : nm;
  const nlsKey = /^%(.+)%$/.exec(display || "");
  if (nlsKey) {
    try {
      const nls = await readJsonIfExists(fs, joinPath(extDir, "package.nls.json"));
      if (nls.ok && isPlainObject(nls.value)) {
        const v = nls.value[nlsKey[1]];
        display = typeof v === "string" ? v : (isPlainObject(v) && typeof v.message === "string" ? v.message : nm);
      } else display = nm;
    } catch (e) { display = nm; }
  }
  const md = meta && isPlainObject(meta.metadata) ? meta.metadata : {};
  const plat = PLATFORM_SUFFIX_RE.exec(folderName);
  const targetPlatform = md.targetPlatform && md.targetPlatform !== "undefined" ? md.targetPlatform : (plat ? plat[1] + "-" + plat[2] : null);
  const contributes = isPlainObject(pj.contributes) ? Object.keys(pj.contributes).sort() : [];
  const activation = Array.isArray(pj.activationEvents) ? uniqSorted(pj.activationEvents.map(String)) : [];
  const deps = Array.isArray(pj.extensionDependencies) ? uniqSorted(pj.extensionDependencies.map((x) => String(x).toLowerCase())) : [];
  const pack = Array.isArray(pj.extensionPack) ? uniqSorted(pj.extensionPack.map((x) => String(x).toLowerCase())) : [];
  const executable = pj.main ? "node" : (pj.browser ? "web" : "none");
  const caps = ideContributionCaps(contributes);
  for (const d of deps) caps.push({ id: "ide:dep:" + d, tier: 2 });
  for (const d of pack) caps.push({ id: "ide:pack:" + d, tier: 2 });
  const tree = await listTree(fs, extDir, ctx.treeCap || 20000);
  const native = tree.files.filter((f) => NATIVE_RE.test(f.rel)).map((f) => f.rel).sort();
  for (const n of native.slice(0, 50)) caps.push({ id: "ide:native:" + n, tier: 2 });
  const source = md.source === "vsix" ? "vsix" : (md.source === "gallery" ? "marketplace" : (md.source === "resource" ? "resource" : "unknown"));
  if (source === "vsix") caps.push({ id: "ide:sideloaded", tier: 2 });
  const untrusted = isPlainObject(pj.capabilities) && pj.capabilities.untrustedWorkspaces !== undefined ? (isPlainObject(pj.capabilities.untrustedWorkspaces) ? String(pj.capabilities.untrustedWorkspaces.supported) : String(pj.capabilities.untrustedWorkspaces)) : null;
  return Object.assign(base, {
    key: "ide:" + app + ":" + id,
    id: id,
    name: display || nm || id,
    version: String(pj.version || ""),
    publisher: publisher.toLowerCase(),
    publisherId: typeof md.publisherId === "string" ? md.publisherId : null,
    publisherDisplay: typeof md.publisherDisplayName === "string" ? md.publisherDisplayName : null,
    targetPlatform: targetPlatform,
    source: source,
    installedAt: typeof md.installedTimestamp === "number" ? new Date(md.installedTimestamp).toISOString() : null,
    updatedByApp: md.updated === true,
    pinned: md.pinned === true,
    executable: executable,
    activation: activation,
    startsWithEditor: activation.some((a) => a === "*" || a === "onStartupFinished"),
    contributes: contributes,
    restrictedMode: untrusted,
    repoHost: normRepo(pj.repository),
    nativeBinaries: native,
    fileCount: tree.files.length,
    treeTruncated: tree.truncated,
    caps: caps,
    optional: [],
    status: "ok"
  });
}

/** Scan an IDE "extensions" folder. */
export async function scanVscodeDir(fs, dir, ctx) {
  const notes = [];
  const entries = await fs.list(dir);
  if (!entries) return { items: [], notes: ["missing"], skipped: 0 };
  const index = new Map();
  const ej = await readJsonIfExists(fs, joinPath(dir, "extensions.json")).catch(() => ({ exists: false }));
  if (ej.exists && ej.ok && Array.isArray(ej.value)) {
    for (const e of ej.value) {
      if (!isPlainObject(e)) continue;
      if (typeof e.relativeLocation === "string") index.set(e.relativeLocation.toLowerCase(), e);
      if (isPlainObject(e.identifier) && e.version) index.set((String(e.identifier.id) + "-" + e.version).toLowerCase(), e);
    }
  } else if (ej.exists && !ej.ok) notes.push("extensions-json-unreadable");
  const obsolete = new Set();
  const ob = await readJsonIfExists(fs, joinPath(dir, ".obsolete")).catch(() => ({ exists: false }));
  if (ob.exists && ob.ok && isPlainObject(ob.value)) for (const k of Object.keys(ob.value)) if (ob.value[k]) obsolete.add(k.toLowerCase());
  const items = [];
  let skipped = 0;
  for (const e of entries) {
    if (e.type !== "dir" || e.name.startsWith(".")) continue;
    const extDir = joinPath(dir, e.name);
    const meta = index.get(e.name.toLowerCase()) || null;
    const item = await parseVscodeExtension(fs, extDir, e.name, ctx, meta);
    if (!item) { skipped++; continue; }
    const lowerFolder = e.name.toLowerCase();
    item.leftover = obsolete.has(lowerFolder) || obsolete.has((item.id + "-" + item.version).toLowerCase());
    if (meta === null && ej.exists && ej.ok) item.notInIndex = true;
    items.push(item);
  }
  // Several folders of one extension: newest non-leftover one is "the" installed copy, others are leftovers.
  const byKey = new Map();
  for (const it of items) { if (!byKey.has(it.key)) byKey.set(it.key, []); byKey.get(it.key).push(it); }
  for (const group of byKey.values()) {
    const active = group.filter((x) => !x.leftover).sort((a, b) => compareVersions(b.version, a.version));
    for (let i = 1; i < active.length; i++) active[i].leftover = true;
    if (!active.length) group.sort((a, b) => compareVersions(b.version, a.version));
  }
  for (const it of items) if (it.leftover) it.key = it.key + ":leftover:" + it.version + (it.targetPlatform ? ":" + it.targetPlatform : "");
  return { items, notes, skipped };
}
