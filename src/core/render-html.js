// Static HTML report: no scripts, every value escaped, strict CSP with a hash of the one style block.
import { sha256Hex } from "./util.js";

export function escapeHtml(s) {
  return String(s === undefined || s === null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function hexToBase64(hex) {
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    const n = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (b === undefined ? "=" : B64[(n >> 6) & 63]) + (c === undefined ? "=" : B64[n & 63]);
  }
  return out;
}

export function cspHash(text) { return "'sha256-" + hexToBase64(sha256Hex(text)) + "'"; }

export const REPORT_CSS = [
  ":root{color-scheme:light dark;--fg:#1d2330;--muted:#5b6475;--bg:#fff;--card:#f5f7fa;--line:#d9dee7;--bad:#b3261e;--warn:#9a5b00;--ok:#1e7d3a;--info:#33518a}",
  "@media (prefers-color-scheme:dark){:root{--fg:#e8ebf1;--muted:#a3abba;--bg:#14171d;--card:#1d222b;--line:#323947;--bad:#ff8a80;--warn:#ffcc80;--ok:#8fd19e;--info:#9db8f0}}",
  "body{font:16px/1.6 system-ui,-apple-system,'Segoe UI','Hiragino Sans','Noto Sans JP',sans-serif;margin:0;background:var(--bg);color:var(--fg)}",
  "main{max-width:880px;margin:0 auto;padding:24px 16px 48px}",
  "h1{font-size:1.5rem;margin:0 0 4px}h2{font-size:1.15rem;margin:28px 0 8px}h3{font-size:1rem;margin:0}",
  ".muted{color:var(--muted);font-size:.9rem}",
  ".verdict{border:2px solid var(--line);border-radius:12px;padding:16px;margin:16px 0}",
  ".v-PASS{border-color:var(--ok)}.v-FAIL{border-color:var(--bad)}.v-WARN{border-color:var(--warn)}.v-INCONCLUSIVE{border-color:var(--info)}",
  ".verdict .label{font-weight:700;font-size:1.25rem}",
  ".v-PASS .label{color:var(--ok)}.v-FAIL .label{color:var(--bad)}.v-WARN .label{color:var(--warn)}.v-INCONCLUSIVE .label{color:var(--info)}",
  ".banner{background:var(--card);border:1px dashed var(--line);border-radius:8px;padding:8px 12px}",
  ".item{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:8px 0}",
  ".b-known{border-left:6px solid var(--bad)}.b-notable{border-left:6px solid var(--warn)}.b-broad{border-left:6px solid var(--info)}.b-unreadable{border-left:6px solid var(--muted)}",
  ".item ul{margin:6px 0 0;padding-left:20px}",
  ".s-critical{color:var(--bad);font-weight:600}.s-high{color:var(--warn);font-weight:600}",
  ".todo{margin-top:8px;font-weight:600}",
  ".normal li{margin:2px 0}",
  "details{margin-top:6px}summary{cursor:pointer;color:var(--muted)}",
  "table{border-collapse:collapse;font-size:.9rem}td{padding:2px 10px 2px 0;vertical-align:top;word-break:break-all}",
  ".t3{font-weight:600}",
  "footer{margin-top:32px;border-top:1px solid var(--line);padding-top:12px;font-size:.9rem;color:var(--muted)}",
  "a{color:var(--info)}"
].join("\n");

function li(text, cls) { return "<li" + (cls ? " class=\"" + cls + "\"" : "") + ">" + escapeHtml(text) + "</li>"; }

function itemHtml(it, view) {
  const h = [];
  h.push("<div class=\"item b-" + it.bucket + "\">");
  h.push("<h3>" + escapeHtml(it.icon + " " + it.heading) + "</h3><div class=\"muted\">" + escapeHtml(it.sub) + "</div>");
  if (it.summary.length) h.push("<ul>" + it.summary.map((s) => li(s.text, "s-" + s.sev)).join("") + "</ul>");
  for (const td of it.todo) h.push("<div class=\"todo\">" + escapeHtml("→ " + td) + "</div>");
  if (it.sources.length) h.push("<div class=\"muted\">" + escapeHtml(view.labels.sources) + ": " + it.sources.map((s) => "<a href=\"" + escapeHtml(s.url) + "\" rel=\"noopener noreferrer\">" + escapeHtml(s.title) + "</a>" + (s.date ? " (" + escapeHtml(s.date) + ")" : "")).join(" · ") + "</div>");
  h.push("<details><summary>" + escapeHtml(view.labels.details) + "</summary>");
  if (it.facts.length) h.push("<ul>" + it.facts.map((f) => li(f)).join("") + "</ul>");
  if (it.caps.length) h.push("<div>" + escapeHtml(view.labels.caps) + "</div><ul>" + it.caps.map((c) => li(c.text, c.tier >= 3 ? "t3" : "")).join("") + "</ul>");
  h.push("<table>" + it.details.map((d) => "<tr><td>" + escapeHtml(d[0]) + "</td><td>" + escapeHtml(d[1]) + "</td></tr>").join("") + "</table>");
  h.push("</details></div>");
  return h.join("");
}

export function renderHtml(view) {
  const b = [];
  b.push("<main>");
  b.push("<h1>" + escapeHtml(view.title) + "</h1><div class=\"muted\">" + escapeHtml(view.generated) + "</div>");
  if (view.sampleBanner) b.push("<p class=\"banner\">" + escapeHtml(view.sampleBanner) + "</p>");
  b.push("<section class=\"verdict v-" + escapeHtml(view.verdict.code) + "\"><div class=\"label\">" + escapeHtml(view.verdict.label) + "</div><div>" + escapeHtml(view.verdict.sentence) + "</div><div class=\"muted\">" + escapeHtml(view.counts) + "</div></section>");
  for (const sec of view.sections) {
    b.push("<h2>" + escapeHtml(sec.icon + " " + sec.title + " (" + sec.items.length + ")") + "</h2><p class=\"muted\">" + escapeHtml(sec.help) + "</p>");
    b.push(sec.items.map((it) => itemHtml(it, view)).join(""));
  }
  const c = view.changes;
  b.push("<h2>" + escapeHtml(c.title || c.text) + "</h2>");
  if (c.title) {
    if (c.lines.length) b.push("<ul>" + c.lines.map((x) => li("[" + x.sevLabel + "] " + x.who + ": " + x.text, "s-" + x.sev)).join("") + "</ul>");
    if (c.text) b.push("<p>" + escapeHtml(c.text) + "</p>");
    if (c.quiet.length) b.push("<details><summary>" + escapeHtml(view.labels.details) + "</summary><ul>" + c.quiet.map((x) => li(x.who + ": " + x.text)).join("") + "</ul></details>");
    if (c.note) b.push("<p class=\"muted\">" + escapeHtml(c.note) + "</p>");
  }
  b.push("<h2>" + escapeHtml(view.targets.title) + "</h2><ul>" + view.targets.lines.map((x) => li(x.text)).join("") + "</ul>" + (view.targets.note ? "<p class=\"muted\">" + escapeHtml(view.targets.note) + "</p>" : ""));
  b.push("<h2>" + escapeHtml(view.receipt.title) + "</h2><p>" + escapeHtml(view.receipt.text) + "</p>");
  b.push("<h2>" + escapeHtml(view.iocs.title) + "</h2><ul>" + view.iocs.lines.map((x) => li(x)).join("") + "</ul>");
  b.push("<p class=\"muted\">" + escapeHtml(view.advisoryTable) + "</p>");
  b.push("<h2>" + escapeHtml(view.notVisible.title) + "</h2><ul>" + view.notVisible.lines.map((x) => li(x)).join("") + "</ul>");
  b.push("<footer><h2 id=\"disclaimer\">" + escapeHtml(view.disclaimer.title) + "</h2><p>" + escapeHtml(view.disclaimer.text) + "</p></footer>");
  b.push("</main>");
  const csp = "default-src 'none'; style-src " + cspHash(REPORT_CSS) + "; img-src data:; base-uri 'none'; form-action 'none'";
  return "<!doctype html>\n<html lang=\"" + view.lang + "\"><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"" + csp + "\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"referrer\" content=\"no-referrer\"><title>" + escapeHtml(view.title) + "</title><style>" + REPORT_CSS + "</style></head><body>" + b.join("\n") + "</body></html>\n";
}
