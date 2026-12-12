// Snapshots (what was installed last time) and the rules that compare two snapshots.
import { canonicalJson, sha256Hex, compareVersions, isPlainObject } from "./util.js";

export const SNAPSHOT_SCHEMA = "ext-gauge/snapshot@1";

/** Only facts, no file contents, no absolute paths, no user names. */
export function snapshotItem(it) {
  return {
    key: it.key,
    surface: it.surface,
    app: it.app,
    profile: it.profile || null,
    id: it.id,
    name: it.name,
    version: it.version,
    publisher: it.publisher || null,
    publisherId: it.publisherId || null,
    publisherDisplay: it.publisherDisplay || null,
    source: it.source || null,
    updateHost: it.updateHost || null,
    sourceHost: it.sourceHost || null,
    executable: it.executable || null,
    startsWithEditor: !!it.startsWithEditor,
    activationAll: Array.isArray(it.activation) && it.activation.includes("*"),
    repoHost: it.repoHost || null,
    homepageHost: it.homepageHost || null,
    enabled: it.enabled === undefined ? null : it.enabled,
    caps: (it.caps || []).map((c) => c.id + "|" + c.tier),
    optional: it.optional || [],
    nativeBinaries: it.nativeBinaries || [],
    bundleDigest: it.deep ? it.deep.bundleDigest : null,
    leftover: !!it.leftover,
    status: it.status
  };
}

export function makeSnapshot(scan, meta) {
  const items = scan.items.filter((it) => it.status === "ok").map(snapshotItem).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const body = {
    schema: SNAPSHOT_SCHEMA,
    tool: meta.tool,
    createdAt: meta.now,
    deep: !!scan.deep,
    targets: scan.targets.map((t) => ({ label: t.label, kind: t.kind, status: t.status, count: t.count })),
    items: items
  };
  return Object.assign({}, body, { sha256: sha256Hex(canonicalJson(body)) });
}

/** Returns { ok, snapshot } or { ok:false, reason }. Edited snapshots fail their checksum. */
export function readSnapshot(value) {
  if (!isPlainObject(value) || value.schema !== SNAPSHOT_SCHEMA || !Array.isArray(value.items)) return { ok: false, reason: "not-a-snapshot" };
  const body = Object.assign({}, value);
  delete body.sha256;
  if (value.sha256 !== sha256Hex(canonicalJson(body))) return { ok: false, reason: "checksum" };
  return { ok: true, snapshot: value };
}

function capsMap(list) {
  const m = new Map();
  for (const s of list || []) { const i = s.lastIndexOf("|"); m.set(s.slice(0, i), Number(s.slice(i + 1))); }
  return m;
}

function ev(sev, code, item, vars) { return { severity: sev, code: code, key: item.key, name: item.name, app: item.app, profile: item.profile || null, vars: vars || {} }; }

/**
 * Compare two snapshots. Severity: critical / high = "notable change" (needs a look);
 * medium = noted, does not change the result; info = quiet line.
 */
export function diffSnapshots(oldSnap, newSnap) {
  const events = [];
  const oldMap = new Map(oldSnap.items.map((i) => [i.key, i]));
  const newMap = new Map(newSnap.items.map((i) => [i.key, i]));
  for (const n of newSnap.items) {
    const o = oldMap.get(n.key);
    if (!o) { if (!n.leftover) events.push(ev("info", "added", n, { version: n.version })); continue; }
    const versionChanged = o.version !== n.version;
    if (!versionChanged && o.bundleDigest && n.bundleDigest && o.bundleDigest !== n.bundleDigest) events.push(ev("critical", "same-version-different-files", n, { version: n.version }));
    if (o.executable === "none" && (n.executable === "node" || n.executable === "web")) events.push(ev("critical", "became-executable", n, { kind: n.executable }));
    if (o.publisherId && n.publisherId && o.publisherId !== n.publisherId) events.push(ev("critical", "publisher-id-changed", n, { from: o.publisherId, to: n.publisherId }));
    if (o.updateHost !== n.updateHost && (o.updateHost || n.updateHost)) events.push(ev("critical", "update-source-changed", n, { from: o.updateHost || "-", to: n.updateHost || "-" }));
    else if (o.source !== n.source && o.source && n.source && n.source !== "unknown" && o.source !== "unknown") events.push(ev(n.source === "vsix" || n.source === "self-hosted" || n.source === "not-from-store" || n.source === "other-site" ? "critical" : "medium", "install-source-changed", n, { from: o.source, to: n.source }));
    if (o.sourceHost !== n.sourceHost && o.sourceHost && n.sourceHost) events.push(ev("high", "download-site-changed", n, { from: o.sourceHost, to: n.sourceHost }));
    const oc = capsMap(o.caps), nc = capsMap(n.caps);
    const added = [];
    for (const entry of nc.entries()) if (!oc.has(entry[0])) added.push({ id: entry[0], tier: entry[1] });
    const hadAll = oc.has("hosts:all-sites");
    for (const a of added) {
      if (a.id === "hosts:all-sites" && !hadAll) { events.push(ev("critical", "now-all-sites", n, { cap: a.id })); continue; }
      if (a.id.startsWith("ide:native:")) { events.push(ev("high", "new-native-file", n, { cap: a.id })); continue; }
      if (a.id.startsWith("ide:dep:") || a.id.startsWith("ide:pack:")) { events.push(ev("high", "new-dependency", n, { cap: a.id })); continue; }
      if (a.id.startsWith("external:")) { events.push(ev("high", "new-cap", n, { cap: a.id })); continue; }
      if (a.tier >= 3) events.push(ev("high", "new-cap", n, { cap: a.id }));
      else if (a.tier === 2) events.push(ev("medium", "new-cap", n, { cap: a.id }));
      else events.push(ev("info", "new-cap", n, { cap: a.id }));
    }
    const removed = Array.from(oc.keys()).filter((k) => !nc.has(k));
    if (!o.activationAll && n.activationAll) events.push(ev("medium", "starts-always", n, {}));
    else if (!o.startsWithEditor && n.startsWithEditor) events.push(ev("medium", "starts-with-editor", n, {}));
    if (o.repoHost && n.repoHost && o.repoHost !== n.repoHost) events.push(ev("medium", "repo-host-changed", n, { from: o.repoHost, to: n.repoHost }));
    if (o.homepageHost && n.homepageHost && o.homepageHost !== n.homepageHost) events.push(ev("medium", "homepage-changed", n, { from: o.homepageHost, to: n.homepageHost }));
    if (o.publisherDisplay && n.publisherDisplay && o.publisherDisplay !== n.publisherDisplay) events.push(ev("medium", "publisher-name-changed", n, { from: o.publisherDisplay, to: n.publisherDisplay }));
    if (o.name !== n.name && o.surface === "browser") events.push(ev("medium", "renamed", n, { from: o.name, to: n.name }));
    if (o.enabled !== n.enabled && o.enabled !== null && n.enabled !== null) events.push(ev("info", n.enabled ? "enabled" : "disabled", n, {}));
    if (versionChanged) {
      const serious = events.some((e) => e.key === n.key && (e.severity === "critical" || e.severity === "high" || e.severity === "medium"));
      const direction = compareVersions(n.version, o.version) < 0 ? "downgraded" : "updated";
      events.push(ev("info", serious ? direction : direction + "-nothing-new", n, { from: o.version, to: n.version, removed: removed.length }));
    }
  }
  for (const o of oldSnap.items) if (!newMap.has(o.key) && !o.leftover) events.push(ev("info", "removed", o, { version: o.version }));
  const order = { critical: 0, high: 1, medium: 2, info: 3 };
  events.sort((a, b) => order[a.severity] - order[b.severity] || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  return { events: events, comparedTo: { createdAt: oldSnap.createdAt, sha256: oldSnap.sha256, deep: !!oldSnap.deep }, deepBoth: !!(oldSnap.deep && newSnap.deep) };
}
