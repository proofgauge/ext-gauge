// Turns a scan (+ optional snapshot diff and infection-trace check) into a language-neutral report.
import { matchItem, expandArtifactPath } from "./advisories.js";

export const REPORT_SCHEMA = "ext-gauge/report@1";
export const BUCKETS = ["known", "notable", "broad", "normal", "unreadable"];

/** Published infection files for this computer, as paths to check for existence only. */
export function iocCandidates(advisories, platform, home, env) {
  const out = [];
  for (const a of advisories) for (const art of a.artifacts || []) {
    if (Array.isArray(art.os) && !art.os.includes(platform)) continue;
    const p = expandArtifactPath(art.path, platform, home, env);
    if (!p) continue;
    out.push({ advisoryId: a.id, path: p, display: art.path, strength: art.strength === "weak" ? "weak" : "strong", note: art.note || null });
  }
  return out;
}

function cleanItem(it) {
  const o = {};
  for (const k of Object.keys(it)) if (k !== "dir" && k !== "target" && it[k] !== undefined) o[k] = it[k];
  return o;
}

function byName(a, b) {
  const x = (a.surface + "|" + a.app + "|" + String(a.name).toLowerCase() + "|" + a.key);
  const y = (b.surface + "|" + b.app + "|" + String(b.name).toLowerCase() + "|" + b.key);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * options: { advisories, advisoryDate, userAdvisoryFiles, diff, iocs: {checked, found} | null, now, tool, sample }
 */
export function buildReport(scan, options) {
  const o = options || {};
  const advisories = o.advisories || [];
  const advById = new Map(advisories.map((a) => [a.id, a]));
  const diff = o.diff || null;
  const evByKey = new Map();
  if (diff) for (const e of diff.events) { if (!evByKey.has(e.key)) evByKey.set(e.key, []); evByKey.get(e.key).push(e); }
  const usedAdv = new Set();
  const items = scan.items.map((raw) => {
    const it = cleanItem(raw);
    it.matches = it.status === "ok" ? matchItem(raw, advisories) : [];
    for (const m of it.matches) usedAdv.add(m.advisoryId);
    it.events = evByKey.get(it.key) || [];
    let bucket = "normal";
    if (it.matches.some((m) => m.level === "known")) bucket = "known";
    else if (it.status !== "ok") bucket = "unreadable";
    else if (it.matches.some((m) => m.level === "lookalike") || it.events.some((e) => e.severity === "critical" || e.severity === "high")) bucket = "notable";
    else if ((it.maxTier || 0) >= 3 && !it.leftover) bucket = "broad";
    it.bucket = bucket;
    return it;
  }).sort(byName);
  const counts = { total: items.length };
  for (const b of BUCKETS) counts[b] = items.filter((i) => i.bucket === b).length;
  const iocs = o.iocs || null;
  const strongIoc = !!(iocs && iocs.found.some((f) => f.strength === "strong"));
  if (iocs) for (const f of iocs.found) usedAdv.add(f.advisoryId);
  const badTarget = scan.targets.some((t) => t.status === "error" || t.status === "refused" || t.status === "unsupported");
  let verdict = "PASS";
  if (counts.known || strongIoc) verdict = "FAIL";
  else if (counts.notable) verdict = "WARN";
  else if (!items.length || counts.unreadable || badTarget) verdict = "INCONCLUSIVE";
  const exitCode = { PASS: 0, FAIL: 1, INCONCLUSIVE: 2, WARN: 3 }[verdict];
  const now = o.now || new Date().toISOString();
  const advDate = o.advisoryDate || null;
  const age = advDate ? Math.max(0, Math.floor((Date.parse(now) - Date.parse(advDate + "T00:00:00Z")) / 86400000)) : null;
  return {
    schema: REPORT_SCHEMA,
    tool: o.tool || { name: "ext-gauge", version: "0" },
    generatedAt: now,
    sample: !!o.sample,
    deep: !!scan.deep,
    verdict: verdict,
    exitCode: exitCode,
    counts: counts,
    targets: scan.targets.map((t) => ({ label: t.label, app: t.app, kind: t.kind, display: t.display || null, status: t.status, count: t.count, markers: t.markers || undefined, error: t.error || undefined })),
    items: items,
    changes: diff ? { comparedTo: diff.comparedTo, deepBoth: diff.deepBoth, events: diff.events } : null,
    iocs: iocs,
    receipt: scan.receipt,
    advisoryTable: { date: advDate, ageDays: age, count: advisories.length, userFiles: o.userAdvisoryFiles || [] },
    advisories: Array.from(usedAdv).sort().map((id) => advById.get(id)).filter(Boolean)
  };
}
