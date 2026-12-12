#!/usr/bin/env node
// Builds ext-gauge.html: the core modules + the web app in one offline file with a strict CSP.
// Usage: node scripts/build-html.mjs [--check]   (--check fails if ext-gauge.html is out of date)
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CORE_ORDER = ["util", "policy", "capabilities", "advisories-data", "advisories", "locations", "memfs", "parse-vscode", "parse-chromium", "parse-firefox", "parse-grok", "scan", "snapshot", "report", "i18n", "view", "render-text", "render-html", "sample", "engine"];

export function bundleCore() {
  const seen = new Map();
  const exportsList = [];
  const parts = [];
  for (const name of CORE_ORDER) {
    const file = "src/core/" + name + ".js";
    const src = readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
    const lines = src.split("\n");
    const out = [];
    for (const line of lines) {
      if (/^import\s.*\sfrom\s+"\.\/[\w-]+\.js";\s*$/.test(line)) continue;
      if (/^import\s/.test(line)) throw new Error(file + ": only one-line relative imports are allowed in core: " + line);
      let l = line;
      const m = /^export\s+(async\s+function|function|const|let|class)\s+([A-Za-z_$][\w$]*)/.exec(l);
      if (m) { exportsList.push(m[2]); l = l.replace(/^export\s+/, ""); }
      else if (/^export\s/.test(l)) throw new Error(file + ": unsupported export form: " + l);
      const d = /^(?:async\s+function|function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/.exec(l);
      if (d) {
        if (seen.has(d[1])) throw new Error("duplicate top-level name '" + d[1] + "' in " + file + " and " + seen.get(d[1]));
        seen.set(d[1], file);
      }
      out.push(l);
    }
    parts.push("// ---- " + file + " ----\n" + out.join("\n"));
  }
  const body = parts.join("\n") + "\nreturn { " + exportsList.join(", ") + " };";
  return "/*CORE-START*/\nconst ExtGaugeCore = (function () {\n\"use strict\";\n" + body + "\n})();\n/*CORE-END*/";
}

function sha(text) { return "'sha256-" + createHash("sha256").update(text, "utf8").digest("base64") + "'"; }

export function buildHtml() {
  const tpl = readFileSync(path.join(root, "src/web/template.html"), "utf8").replace(/\r\n/g, "\n");
  const css = readFileSync(path.join(root, "src/web/app.css"), "utf8").replace(/\r\n/g, "\n");
  const app = readFileSync(path.join(root, "src/web/app.js"), "utf8").replace(/\r\n/g, "\n");
  const script = bundleCore() + "\n" + app;
  if (/<\/script/i.test(script) || /<!--/.test(script)) throw new Error("script contains <\/script or <!--");
  if (/<\/style/i.test(css)) throw new Error("css contains </style");
  if (/\sstyle="/i.test(tpl)) throw new Error("template must not use inline style attributes");
  const csp = "default-src 'none'; script-src " + sha(script) + "; style-src " + sha(css) + "; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'";
  return tpl.replace("{{CSP}}", csp).replace("{{STYLE}}", () => css).replace("{{SCRIPT}}", () => script);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const html = buildHtml();
  const target = path.join(root, "ext-gauge.html");
  if (process.argv.includes("--check")) {
    let cur = "";
    try { cur = readFileSync(target, "utf8"); } catch (e) { /* missing */ }
    if (cur !== html) { console.error("ext-gauge.html is out of date: run npm run build"); process.exit(1); }
    console.log("ext-gauge.html is up to date (" + html.length + " bytes)");
  } else {
    writeFileSync(target, html);
    console.log("wrote ext-gauge.html (" + html.length + " bytes)");
  }
}
