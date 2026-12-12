// Chrome, Edge, Brave and other Chromium browsers: "<Profile>/Extensions/<id>/<version>_<n>/manifest.json".
// Also reads a single unpacked WebExtension folder (manifest.json), including Firefox-style ones.
import { joinPath, parseJsonText, hostOfUrl, uniqSorted, compareVersions, isPlainObject } from "./util.js";
import { permEntry, isHostPattern, hostCaps, classifyHostPattern } from "./capabilities.js";
import { isChromiumExtensionId } from "./locations.js";

function strList(v) { return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; }

export function updateSourceOf(updateUrl) {
  if (typeof updateUrl !== "string" || !updateUrl) return { source: "not-from-store", host: null };
  const host = hostOfUrl(updateUrl);
  if (host === "clients2.google.com" || host === "update.googleapis.com" || host === "chrome.google.com") return { source: "chrome-web-store", host: host };
  if (host === "edge.microsoft.com") return { source: "edge-add-ons", host: host };
  return { source: "self-hosted", host: host };
}

/** Capabilities from a WebExtension manifest (MV2 or MV3, Chrome or Firefox). Pure. */
export function manifestFacts(m, options) {
  const opts = options || {};
  const mv = Number(m.manifest_version) || null;
  const perms = strList(m.permissions);
  const apiPerms = perms.filter((p) => !isHostPattern(p));
  const hostPerms = perms.filter(isHostPattern).concat(strList(m.host_permissions));
  const csMatches = [];
  if (Array.isArray(m.content_scripts)) for (const cs of m.content_scripts) if (isPlainObject(cs)) for (const x of strList(cs.matches)) csMatches.push(x);
  const caps = [];
  for (const p of uniqSorted(apiPerms)) { const e = permEntry(p); caps.push({ id: "perm:" + p, tier: e ? e.tier : 1 }); }
  for (const c of hostCaps(hostPerms.concat(csMatches))) caps.push(c);
  const optional = uniqSorted(strList(m.optional_permissions).concat(strList(m.optional_host_permissions)));
  const so = isPlainObject(m.chrome_settings_overrides) ? m.chrome_settings_overrides : null;
  if (so && so.search_provider) caps.push({ id: "overrides:search", tier: 3 });
  if (so && (so.homepage || so.startup_pages)) caps.push({ id: "overrides:homepage", tier: 3 });
  const uo = isPlainObject(m.chrome_url_overrides) ? m.chrome_url_overrides : null;
  if (uo && uo.newtab) caps.push({ id: "overrides:newtab", tier: 2 });
  if (uo && uo.history) caps.push({ id: "overrides:history", tier: 2 });
  if (uo && uo.bookmarks) caps.push({ id: "overrides:bookmarks", tier: 2 });
  if (isPlainObject(m.externally_connectable)) {
    const em = strList(m.externally_connectable.matches);
    const cls = em.map(classifyHostPattern).filter(Boolean);
    if (cls.some((c) => c.cls === "all")) caps.push({ id: "external:all-sites", tier: 3 });
    else if (cls.length) caps.push({ id: "external:sites:" + uniqSorted(cls.map((c) => c.host || c.cls)).join(","), tier: 2 });
  }
  const cspText = typeof m.content_security_policy === "string" ? m.content_security_policy : (isPlainObject(m.content_security_policy) ? strList(Object.values(m.content_security_policy)).join(" ") : "");
  if (/unsafe-eval|https?:\/\/|\bhttp:|\bhttps:/.test(cspText)) caps.push({ id: "csp:loose", tier: 2 });
  let upd = { source: "unknown", host: null };
  if (opts.browserFamily === "chromium") {
    upd = updateSourceOf(m.update_url);
    if (upd.source === "self-hosted") caps.push({ id: "updates:self-hosted:" + upd.host, tier: 2 });
    if (upd.source === "not-from-store") caps.push({ id: "updates:none", tier: 2 });
  }
  const gecko = isPlainObject(m.browser_specific_settings) && isPlainObject(m.browser_specific_settings.gecko) ? m.browser_specific_settings.gecko : (isPlainObject(m.applications) && isPlainObject(m.applications.gecko) ? m.applications.gecko : null);
  let dataCollection = null;
  if (gecko && isPlainObject(gecko.data_collection_permissions)) dataCollection = uniqSorted(strList(gecko.data_collection_permissions.required));
  if (gecko && typeof gecko.update_url === "string") {
    const h = hostOfUrl(gecko.update_url);
    if (h && h !== "addons.mozilla.org" && h !== "versioncheck.addons.mozilla.org") caps.push({ id: "updates:self-hosted:" + h, tier: 2 });
  }
  const bg = isPlainObject(m.background) ? m.background : {};
  return {
    mv: mv,
    caps: caps,
    optional: optional,
    updateSource: upd.source,
    updateHost: upd.host,
    geckoId: gecko && typeof gecko.id === "string" ? gecko.id : null,
    dataCollection: dataCollection,
    background: bg.service_worker ? "service-worker" : (bg.page || bg.scripts ? (bg.persistent === false ? "event-page" : "page") : "none"),
    homepageHost: hostOfUrl(m.homepage_url),
    author: typeof m.author === "string" ? m.author : (isPlainObject(m.author) && typeof m.author.email === "string" ? "(email set)" : null)
  };
}

/** Resolve "__MSG_name__" through _locales/<default_locale>/messages.json (key match is case-insensitive). */
async function resolveMessage(fs, dir, m, value) {
  const s = typeof value === "string" ? value : "";
  const mm = /^__MSG_(.+)__$/.exec(s);
  if (!mm) return s;
  const want = mm[1].toLowerCase();
  const locales = [m.default_locale, "en", "en_US"].filter(Boolean);
  for (const loc of locales) {
    const p = joinPath(joinPath(joinPath(dir, "_locales"), loc), "messages.json");
    const st = await fs.stat(p);
    if (!st || st.type !== "file") continue;
    const r = parseJsonText(await fs.readText(p));
    if (!r.ok || !isPlainObject(r.value)) continue;
    for (const k of Object.keys(r.value)) if (k.toLowerCase() === want && isPlainObject(r.value[k]) && typeof r.value[k].message === "string") return r.value[k].message;
  }
  return s;
}

/** Read one unpacked extension folder (has manifest.json). */
export async function parseWebExtensionDir(fs, dir, ctx) {
  const mp = joinPath(dir, "manifest.json");
  const st = await fs.stat(mp);
  if (!st || st.type !== "file") return null;
  const base = { surface: "browser", app: ctx.app, browserFamily: ctx.browserFamily || "chromium", profile: ctx.profile || null, location: ctx.location, dir: dir };
  const r = parseJsonText(await fs.readText(mp));
  const id = ctx.id || null;
  if (!r.ok || !isPlainObject(r.value)) return Object.assign(base, { key: "browser:" + ctx.app + ":" + (id || ctx.location), id: id || ctx.location, name: id || ctx.location, version: ctx.folderVersion || "", status: "unreadable", error: "manifest.json: " + (r.error || "not an object"), caps: [] });
  const m = r.value;
  const facts = manifestFacts(m, { browserFamily: base.browserFamily });
  const name = await resolveMessage(fs, dir, m, m.name);
  const finalId = id || facts.geckoId || (typeof m.name === "string" ? m.name : ctx.location);
  return Object.assign(base, {
    key: "browser:" + ctx.app + ":" + finalId,
    id: finalId,
    name: name || finalId,
    version: typeof m.version === "string" ? m.version : String(m.version || ""),
    publisher: facts.author,
    homepageHost: facts.homepageHost,
    manifestVersion: facts.mv,
    source: base.browserFamily === "chromium" ? facts.updateSource : "unpacked",
    updateHost: facts.updateHost,
    background: facts.background,
    dataCollection: facts.dataCollection,
    caps: facts.caps,
    optional: facts.optional,
    status: "ok"
  });
}

/** Scan a Chromium "<Profile>/Extensions" folder. */
export async function scanChromiumExtensionsDir(fs, dir, ctx) {
  const entries = await fs.list(dir);
  if (!entries) return { items: [], notes: ["missing"], skipped: 0 };
  const items = [];
  let skipped = 0;
  for (const e of entries) {
    if (e.type !== "dir") continue;
    if (!isChromiumExtensionId(e.name)) { skipped++; continue; }
    const vdirs = (await fs.list(joinPath(dir, e.name))) || [];
    const cands = vdirs.filter((v) => v.type === "dir").map((v) => v.name).sort((a, b) => compareVersions(b.replace(/_\d+$/, ""), a.replace(/_\d+$/, "")));
    let item = null;
    for (const v of cands) {
      item = await parseWebExtensionDir(fs, joinPath(joinPath(dir, e.name), v), Object.assign({}, ctx, { id: e.name, folderVersion: v.replace(/_\d+$/, ""), location: (ctx.relPrefix ? ctx.relPrefix + "/" : "") + e.name + "/" + v, browserFamily: "chromium" }));
      if (item) break;
    }
    if (!item) { skipped++; continue; }
    if (ctx.profile) item.key = item.key + ":" + ctx.profile;
    items.push(item);
  }
  return { items, notes: [], skipped };
}
