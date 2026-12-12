// Report -> plain strings in one language. The text report, the HTML report and the web app all draw this same view.
import { t, DISCLAIMER } from "./i18n.js";
import { capInfo } from "./capabilities.js";

const ORDER = ["known", "notable", "broad", "unreadable", "normal"];
const ICON = { known: "✖", notable: "!", broad: "◆", unreadable: "?", normal: "✓" };

export function fmtTime(iso) {
  const s = String(iso || "");
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(s);
  return m ? m[1] + " " + m[2] + " UTC" : s;
}

function capText(id, lang) { const c = capInfo(id); return lang === "ja" ? c.ja : c.en; }

function sortedCaps(it) {
  return (it.caps || []).slice().sort((a, b) => b.tier - a.tier || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function evText(e, lang) {
  const vars = Object.assign({}, e.vars);
  if (vars.cap) vars.capText = capText(vars.cap, lang);
  return t(lang, "ev." + e.code, vars);
}

function facts(it, lang) {
  const out = [];
  if (it.surface === "ide") {
    if (it.executable) out.push(t(lang, "ide.exec." + it.executable));
    if (it.startsWithEditor) out.push(t(lang, "ide.startup"));
    if (it.restrictedMode === "false") out.push(t(lang, "ide.restricted.false"));
    if (it.source === "marketplace") out.push(t(lang, "src.marketplace"));
  } else if (it.surface === "browser") {
    if (it.source === "chrome-web-store" || it.source === "edge-add-ons" || it.source === "amo") out.push(t(lang, "src." + it.source));
    if (it.source === "other-site") out.push(t(lang, "src.other-site", { host: it.sourceHost }));
    if (it.enabled === false) out.push(t(lang, "firefox.disabled"));
    if (Array.isArray(it.dataCollection) && it.dataCollection.length) {
      if (it.dataCollection.length === 1 && it.dataCollection[0] === "none") out.push(t(lang, "datacollection.none"));
      else out.push(t(lang, "datacollection.some", { list: it.dataCollection.filter((x) => x !== "none").join(", ") }));
    }
  } else if (it.surface === "grok") {
    if (it.source === "local") out.push(t(lang, "src.local"));
    else if (it.source === "git") out.push(t(lang, it.pinned ? "src.git.pinned" : "src.git.unpinned", { host: it.sourceHost || "git" }));
    out.push(t(lang, "grok.enabledUnknown"));
  }
  if (it.leftover) out.push(t(lang, "ide.leftover"));
  if (it.notInIndex) out.push(t(lang, "ide.notInIndex"));
  if (it.optional && it.optional.length) out.push(t(lang, "optional", { list: it.optional.join(", ") }));
  return out;
}

function itemView(it, report, lang) {
  const advById = new Map(report.advisories.map((a) => [a.id, a]));
  const summary = [];
  const todo = [];
  const sources = [];
  const deep = report.deep;
  for (const m of it.matches || []) {
    const a = advById.get(m.advisoryId);
    if (!a) continue;
    const title = lang === "ja" && a.title.ja ? a.title.ja : a.title.en;
    const vias = String(m.via).split(",").filter((v) => v.indexOf("+") === -1).map((v) => t(lang, "adv.via." + v)).join(", ");
    summary.push({ sev: m.level === "known" ? "critical" : "high", text: t(lang, "adv." + m.level, { id: a.id, title: title }) + (m.level === "known" && vias ? (lang === "ja" ? "（" + vias + "）" : " (" + vias + ")") : "") });
    if (m.level === "known") {
      if (a.summary) summary.push({ sev: "info", text: lang === "ja" && a.summary.ja ? a.summary.ja : a.summary.en });
      if (a.remediation) todo.push(t(lang, "todo.known") + " " + (lang === "ja" && a.remediation.ja ? a.remediation.ja : a.remediation.en));
    }
    if (m.level === "lookalike") {
      if (a.scopeNote) summary.push({ sev: "info", text: lang === "ja" && a.scopeNote.ja ? a.scopeNote.ja : a.scopeNote.en });
      if (!deep && Array.isArray(a.deep) && a.deep.length) todo.push(t(lang, "adv.lookalike.todo"));
    }
    for (const s of a.sources || []) sources.push({ title: s.title || s.url, url: s.url, date: s.publishedAt || s.retrievedAt });
  }
  for (const e of it.events || []) if (e.severity !== "info") summary.push({ sev: e.severity, text: evText(e, lang) });
  if (it.status !== "ok") summary.push({ sev: "info", text: String(it.error || "") });
  const caps = sortedCaps(it).map((c) => ({ tier: c.tier, text: capText(c.id, lang) }));
  if (it.bucket === "broad" || it.bucket === "notable" || it.bucket === "known") {
    const strong = caps.filter((c) => c.tier >= 3);
    const shown = strong.slice(0, 4);
    for (const c of shown) summary.push({ sev: "cap", text: c.text });
    if (strong.length > shown.length) summary.push({ sev: "cap", text: t(lang, "more", { n: strong.length - shown.length }) });
  }
  if (it.bucket === "notable" && !todo.length) todo.push(t(lang, "todo.notable"));
  if (it.bucket === "broad") todo.push(t(lang, "todo.broad"));
  if (it.bucket === "unreadable") todo.push(t(lang, "todo.unreadable"));
  const details = [[t(lang, "report.id"), it.id], [t(lang, "report.version"), it.version || "-"], [t(lang, "report.where"), it.location || "-"]];
  return {
    bucket: it.bucket,
    icon: ICON[it.bucket],
    heading: String(it.name) + (it.version ? " " + it.version : ""),
    sub: it.app + (it.profile ? " · " + it.profile : "") + " · " + it.id,
    summary: summary,
    facts: facts(it, lang),
    caps: caps,
    todo: todo,
    sources: sources,
    details: details
  };
}

/** options: { context: "cli" | "web" } */
export function buildView(report, lang, options) {
  const ctx = (options && options.context) || "cli";
  const L = lang === "ja" ? "ja" : "en";
  const sections = [];
  for (const b of ORDER) {
    const its = report.items.filter((i) => i.bucket === b);
    if (!its.length) continue;
    sections.push({ bucket: b, icon: ICON[b], title: t(L, "bucket." + b), help: t(L, "bucket." + b + ".help"), items: its.map((i) => itemView(i, report, L)) });
  }
  let changes;
  if (!report.changes) changes = { title: null, lines: [], quiet: [], text: t(L, "changes.none") };
  else {
    const ev = report.changes.events;
    const loud = ev.filter((e) => e.severity !== "info");
    const quiet = ev.filter((e) => e.severity === "info");
    changes = {
      title: t(L, "changes.title", { date: fmtTime(report.changes.comparedTo.createdAt) }),
      lines: loud.map((e) => ({ sev: e.severity, sevLabel: t(L, "sev." + e.severity), who: e.name + " (" + e.app + (e.profile ? " · " + e.profile : "") + ")", text: evText(e, L) })),
      quiet: quiet.map((e) => ({ sev: "info", sevLabel: t(L, "sev.info"), who: e.name + " (" + e.app + (e.profile ? " · " + e.profile : "") + ")", text: evText(e, L) })),
      text: ev.length ? (quiet.length ? t(L, "changes.quiet", { n: quiet.length }) : "") : t(L, "changes.nothing"),
      note: report.changes.deepBoth ? "" : t(L, "changes.deepNote")
    };
  }
  const r = report.receipt || { opened: {} };
  const kinds = Object.keys(r.opened || {}).sort().map((k) => k + " ×" + r.opened[k]).join(", ") || t(L, "receipt.none");
  const nOpened = Object.keys(r.opened || {}).reduce((s, k) => s + r.opened[k], 0);
  const iocLines = [];
  if (!report.iocs) iocLines.push(ctx === "web" ? t(L, "ioc.cliOnly") : t(L, "ioc.notRun"));
  else {
    for (const f of report.iocs.found) iocLines.push(f.strength === "weak" ? t(L, "ioc.weak", { path: f.display, note: f.note || "" }) : t(L, "ioc.found", { path: f.display, id: f.advisoryId }));
    if (!report.iocs.found.some((f) => f.strength === "strong")) iocLines.push(t(L, "ioc.clean", { n: report.iocs.checked }));
  }
  const at = report.advisoryTable;
  const notVisible = ["owner", "chromeEnabled", "grokEnabled", "runtime", "takedown"].map((k) => t(L, "notvisible." + k));
  return {
    lang: L,
    title: t(L, "report.title"),
    tagline: t(L, "tool.tagline"),
    generated: t(L, "report.generated", { time: fmtTime(report.generatedAt), version: report.tool.version, mode: t(L, report.deep ? "mode.deep" : "mode.quick") }),
    sampleBanner: report.sample ? t(L, "ui.sampleBanner") : "",
    verdict: { code: report.verdict, label: t(L, "verdict.label." + report.verdict), sentence: t(L, "verdict." + report.verdict), exitCode: report.exitCode },
    counts: t(L, "counts", report.counts),
    sections: sections,
    changes: changes,
    targets: { title: t(L, "targets.title"), note: options && options.notFound ? t(L, "cli.notFound", { n: options.notFound }) : "", lines: report.targets.map((x) => ({ status: x.status, text: x.label + (x.display ? " (" + x.display + ")" : "") + ": " + t(L, "target." + x.status, { n: x.count, markers: (x.markers || []).join(", "), error: x.error || "" }) })) },
    receipt: { title: t(L, "receipt.title"), text: t(L, "receipt.line", { n: nOpened, kinds: kinds, folders: r.listedFolders || 0, deep: r.deepFiles || 0, refused: r.refused || 0 }) },
    iocs: { title: t(L, "ioc.title"), lines: iocLines },
    advisoryTable: t(L, "advtable", { count: at.count, date: at.date, age: at.ageDays }) + (at.ageDays > 90 ? " " + t(L, "advtable.stale") : "") + (at.userFiles.length ? " " + t(L, "advtable.user", { files: at.userFiles.join(", ") }) : ""),
    notVisible: { title: t(L, "notvisible.title"), lines: notVisible },
    disclaimer: { title: t(L, "disclaimer.title"), text: DISCLAIMER[L] },
    labels: { details: t(L, "report.details"), sources: t(L, "report.sources"), caps: t(L, "caps.title"), todo: t(L, "todo.title") }
  };
}
