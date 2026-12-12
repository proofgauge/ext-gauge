// Firefox: the add-on database "<profile>/extensions.json". It already lists what the user granted,
// so no .xpi needs to be opened.
import { hostOfUrl, uniqSorted, isPlainObject } from "./util.js";
import { permEntry, isHostPattern, hostCaps } from "./capabilities.js";

const BUILTIN_LOCATIONS = ["app-builtin", "app-system-defaults", "app-system-addons", "app-system-share", "app-builtin-addons", "app-system-local"];

function ffStrList(v) { return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; }

export function isFirefoxAddonsDb(value) {
  return isPlainObject(value) && Array.isArray(value.addons) && (value.schemaVersion !== undefined || value.addons.every((a) => isPlainObject(a) && "id" in a));
}

/** Items from a parsed extensions.json. ctx: { app, profile, relPrefix } */
export function parseFirefoxAddonsDb(db, ctx) {
  const items = [];
  let builtin = 0, otherTypes = 0;
  for (const a of db.addons) {
    if (!isPlainObject(a)) continue;
    if (BUILTIN_LOCATIONS.includes(String(a.location || ""))) { builtin++; continue; }
    if (a.type && a.type !== "extension") { otherTypes++; continue; }
    const up = isPlainObject(a.userPermissions) ? a.userPermissions : {};
    const op = isPlainObject(a.optionalPermissions) ? a.optionalPermissions : {};
    const perms = ffStrList(up.permissions);
    const origins = ffStrList(up.origins).concat(perms.filter(isHostPattern));
    const caps = [];
    for (const p of uniqSorted(perms.filter((x) => !isHostPattern(x)))) { const e = permEntry(p); caps.push({ id: "perm:" + p, tier: e ? e.tier : 1 }); }
    for (const c of hostCaps(origins)) caps.push(c);
    const srcHost = hostOfUrl(a.sourceURI);
    const amo = srcHost === "addons.mozilla.org" || (srcHost !== null && /(^|\.)addons\.mozilla\.org$|(^|\.)addons\.cdn\.mozilla\.net$/.test(srcHost));
    const updHost = hostOfUrl(a.updateURL);
    if (updHost && !/(^|\.)mozilla\.(org|net)$/.test(updHost)) caps.push({ id: "updates:self-hosted:" + updHost, tier: 2 });
    if (typeof a.signedState === "number" && a.signedState <= 0) caps.push({ id: "firefox:unsigned", tier: 2 });
    if (a.foreignInstall === true) caps.push({ id: "firefox:foreign", tier: 2 });
    const dl = isPlainObject(a.defaultLocale) ? a.defaultLocale : {};
    const id = String(a.id || "");
    items.push({
      surface: "browser",
      app: ctx.app || "Firefox",
      browserFamily: "firefox",
      profile: ctx.profile || null,
      location: (ctx.relPrefix ? ctx.relPrefix + "/" : "") + "extensions.json#" + id,
      key: "browser:" + (ctx.app || "Firefox") + ":" + id + (ctx.profile ? ":" + ctx.profile : ""),
      id: id,
      name: typeof dl.name === "string" ? dl.name : id,
      version: String(a.version || ""),
      publisher: typeof dl.creator === "string" ? dl.creator : null,
      homepageHost: hostOfUrl(dl.homepageURL),
      manifestVersion: typeof a.manifestVersion === "number" ? a.manifestVersion : null,
      source: amo ? "amo" : (srcHost ? "other-site" : "unknown"),
      sourceHost: srcHost,
      updateHost: updHost,
      enabled: a.active === true && a.userDisabled !== true && a.appDisabled !== true,
      signedState: typeof a.signedState === "number" ? a.signedState : null,
      installedAt: typeof a.installDate === "number" ? new Date(a.installDate).toISOString() : null,
      updatedAt: typeof a.updateDate === "number" ? new Date(a.updateDate).toISOString() : null,
      caps: caps,
      optional: uniqSorted(ffStrList(op.permissions).concat(ffStrList(op.origins))),
      status: "ok"
    });
  }
  return { items, notes: builtin ? ["firefox-builtin-skipped:" + builtin] : [], skipped: otherTypes };
}
