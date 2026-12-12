// Advisory loading, validation and matching.
import { isPlainObject } from "./util.js";

function lowerList(a) { return Array.isArray(a) ? a.map((x) => String(x).toLowerCase()) : []; }

/** Check one advisory entry. Returns a list of problems (empty = valid). */
export function validateAdvisory(a) {
  const problems = [];
  if (!isPlainObject(a)) return ["not an object"];
  if (typeof a.id !== "string" || !a.id) problems.push("missing id");
  if (!["ide", "browser", "grok"].includes(a.surface)) problems.push("surface must be ide, browser or grok");
  if (!isPlainObject(a.match) || !Array.isArray(a.match.ids) || !a.match.ids.length) problems.push("match.ids is required");
  if (a.match && a.match.versions !== undefined && !Array.isArray(a.match.versions)) problems.push("match.versions must be a list");
  if (!Array.isArray(a.sources) || !a.sources.length) problems.push("at least one source is required");
  else for (const s of a.sources) {
    if (!s || typeof s.url !== "string" || !/^https:\/\//.test(s.url)) problems.push("each source needs an https url");
    if (!s || !/^\d{4}-\d{2}-\d{2}/.test(String(s.retrievedAt || ""))) problems.push("each source needs retrievedAt (YYYY-MM-DD)");
  }
  if (!a.title || typeof a.title.en !== "string") problems.push("title.en is required");
  return problems;
}

/**
 * Accepts either {"advisories": [...]} (ext-gauge format) or {"malicious": ["publisher.name", ...]}
 * (the shape of the VS Code marketplace list). Returns {advisories, errors}.
 */
export function parseAdvisoryFile(value, fileLabel) {
  const label = fileLabel || "user file";
  if (isPlainObject(value) && Array.isArray(value.advisories)) {
    const ok = [], errors = [];
    value.advisories.forEach(function (a, i) {
      const p = validateAdvisory(a);
      if (p.length) errors.push("entry " + (i + 1) + ": " + p.join("; "));
      else ok.push(Object.assign({}, a, { origin: label }));
    });
    return { advisories: ok, errors };
  }
  if (isPlainObject(value) && Array.isArray(value.malicious)) {
    const ids = value.malicious.filter((x) => typeof x === "string" && /^[^.\s]+\.[^\s]+$/.test(x));
    return {
      advisories: [{
        id: "USER-LIST:" + label,
        surface: "ide",
        title: { en: "Listed as malicious in " + label, ja: label + " で悪性として掲載" },
        match: { ids: ids, versions: [] },
        summary: { en: "This extension ID is on the list you supplied (" + label + "). The list has no versions, so every version matches.", ja: "指定された一覧（" + label + "）にこの拡張機能IDが載っています。一覧にバージョンがないため、全バージョンが一致します。" },
        remediation: { en: "Check the list's source and remove the extension if you do not need it.", ja: "一覧の出典を確認し、不要なら拡張機能を削除してください。" },
        sources: [{ url: "https://local.invalid/" + encodeURIComponent(label), title: label, retrievedAt: "unknown" }],
        origin: label,
        userList: true
      }],
      errors: ids.length ? [] : ["the list is empty"]
    };
  }
  return { advisories: [], errors: ["not an advisory file: expected {\"advisories\": [...]} or {\"malicious\": [...]}"] };
}

/** Advisories that name this item at all (any version) - used to decide which files Deep mode checks. */
export function advisoriesForId(item, advisories) {
  const id = String(item.id || "").toLowerCase();
  return advisories.filter((a) => a.surface === item.surface && lowerList(a.match.ids).includes(id));
}

/**
 * Match one item. Levels:
 *  known     - exact id+version inside the advisory's scope, a Deep marker match, or an id-only user list
 *  lookalike - same id+version but outside the published scope (for example installed in a different app)
 *  cleared   - id+version match, Deep check ran and found none of the published markers
 */
export function matchItem(item, advisories) {
  const out = [];
  const version = String(item.version || "");
  for (const a of advisoriesForId(item, advisories)) {
    const versions = a.match.versions || [];
    const deepHits = (item.deepHits || []).filter((h) => h.advisoryId === a.id);
    if (deepHits.length) { out.push({ advisoryId: a.id, level: "known", via: deepHits.map((h) => h.via).join(",") }); continue; }
    if (!versions.length) { out.push({ advisoryId: a.id, level: "known", via: "id-list" }); continue; }
    if (!versions.includes(version)) continue;
    const apps = a.match.apps || [];
    const plats = a.match.platforms || [];
    const inApp = !apps.length || apps.some((x) => String(item.appFamily || "") === x);
    const inPlat = !plats.length || !item.targetPlatform || plats.includes(item.targetPlatform);
    const deepRan = !!(item.deep && item.deep.checkedAdvisories && item.deep.checkedAdvisories.includes(a.id));
    const hasDeepRules = Array.isArray(a.deep) && a.deep.length > 0;
    if (deepRan && hasDeepRules) { out.push({ advisoryId: a.id, level: inApp && inPlat ? "lookalike" : "cleared", via: "id-version+deep-negative" }); continue; }
    out.push({ advisoryId: a.id, level: inApp && inPlat ? "known" : "lookalike", via: "id-version" });
  }
  return out;
}

/** Expand an artifact path for this computer. Returns null if it cannot be expanded. */
export function expandArtifactPath(p, platform, home, env) {
  let s = String(p);
  const e = env || {};
  if (s.startsWith("~/") || s === "~") s = home + s.slice(1);
  const vars = { USERPROFILE: e.USERPROFILE || home, TEMP: e.TEMP || e.TMP, APPDATA: e.APPDATA, LOCALAPPDATA: e.LOCALAPPDATA };
  let failed = false;
  s = s.replace(/%([A-Z_]+)%/g, function (m, k) { if (!vars[k]) { failed = true; return m; } return vars[k]; });
  if (failed) return null;
  if (platform !== "win32") s = s.replace(/\\/g, "/");
  return s;
}
