// "npm start": the same check, step by step, with plain questions. Works with piped input too (tests).
import path from "node:path";
import { promises as fsp } from "node:fs";
import { main, discoverLocations, homeShort, systemLang } from "./cli.js";
import { existsNoOpen } from "./node-fs.js";
import { t, DISCLAIMER } from "./core/i18n.js";

function lineReader(stdin) {
  const queue = [];
  const waiters = [];
  let ended = false;
  let buf = "";
  stdin.setEncoding && stdin.setEncoding("utf8");
  stdin.on("data", (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) !== -1) { const line = buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1); if (waiters.length) waiters.shift()(line); else queue.push(line); }
  });
  stdin.on("end", () => { ended = true; if (buf) { const l = buf; buf = ""; if (waiters.length) waiters.shift()(l); else queue.push(l); } while (waiters.length) waiters.shift()(null); });
  return {
    next() { if (queue.length) return Promise.resolve(queue.shift()); if (ended) return Promise.resolve(null); return new Promise((r) => waiters.push(r)); },
    close() { if (stdin.pause) stdin.pause(); }
  };
}

/** A path dragged into a terminal may be quoted or have "\ " escapes. */
export function cleanDroppedPath(s) {
  let p = String(s || "").trim();
  if (p.startsWith("& ")) p = p.slice(2).trim();
  if ((p.startsWith("'") && p.endsWith("'")) || (p.startsWith("\"") && p.endsWith("\""))) p = p.slice(1, -1);
  else p = p.replace(/\\ /g, " ");
  if (p.startsWith("file://")) { try { p = decodeURIComponent(new URL(p).pathname); } catch (e) { /* keep */ } }
  return p;
}

export async function wizard(ctx) {
  const rl = lineReader(ctx.stdin);
  const out = ctx.stdout;
  async function ask(q) { out(q + " "); const a = await rl.next(); out("\n"); return a === null ? null : a.trim(); }
  try {
    const langAns = await ask(t("en", "cli.lang") + " [" + (systemLang(ctx.env) === "ja" ? "2" : "1") + "]");
    if (langAns === null) { out(t("en", "cli.cancelled") + "\n"); return 2; }
    const lang = langAns === "2" || /^ja/i.test(langAns) ? "ja" : (langAns === "1" || /^en/i.test(langAns) ? "en" : systemLang(ctx.env));
    out("\next-gauge — " + t(lang, "tool.tagline") + "\n\n");
    const locs = await discoverLocations(ctx);
    const found = [];
    for (const l of locs) if (await existsNoOpen(l.path)) found.push(l);
    const dirs = [];
    if (found.length) {
      out(t(lang, "cli.found") + "\n");
      found.forEach((l, i) => out("  " + (i + 1) + ") " + l.app + "  " + homeShort(l.path, ctx.home) + "\n"));
      const all = await ask(t(lang, "cli.which"));
      if (all === null) { out(t(lang, "cli.cancelled") + "\n"); return 2; }
      let chosen = found;
      if (/^n/i.test(all)) {
        const pick = await ask(t(lang, "cli.pick"));
        const nums = String(pick || "").split(/[,\s]+/).map((x) => parseInt(x, 10)).filter((n) => n >= 1 && n <= found.length);
        chosen = nums.length ? nums.map((n) => found[n - 1]) : [];
        if (!nums.length && pick) dirs.push(cleanDroppedPath(pick));
      }
      for (const c of chosen) dirs.push(c.path);
    } else out(t(lang, "cli.foundNone") + "\n");
    for (;;) {
      const extra = await ask(t(lang, "cli.addDir"));
      if (!extra) break;
      dirs.push(cleanDroppedPath(extra));
    }
    if (!dirs.length) { out(t(lang, "cli.cancelled") + "\n"); return 2; }
    const deep = /^y/i.test((await ask(t(lang, "cli.deep"))) || "");
    const iocs = /^y/i.test((await ask(t(lang, "cli.iocs"))) || "");
    const snapAns = await ask(t(lang, "cli.snapshot"));
    const snap = !/^n/i.test(snapAns || "");
    const reportDir = path.join(ctx.env.EXT_GAUGE_HOME || path.join(ctx.home, ".ext-gauge"), "reports");
    const repAns = await ask(t(lang, "cli.reportAsk", { dir: homeShort(reportDir, ctx.home) }));
    const argv = ["--lang", lang, "--diff", "latest"];
    for (const d of dirs) argv.push("--dir", d);
    if (deep) argv.push("--deep");
    if (iocs) argv.push("--check-iocs");
    if (snap) argv.push("--snapshot");
    if (!/^n/i.test(repAns || "")) {
      const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
      argv.push("--html", path.join(reportDir, "ext-gauge-" + stamp + ".html"));
    }
    out("\n");
    const code = await main(Object.assign({}, ctx, { argv: argv }));
    out("\n" + t(lang, "cli.bye") + "\n");
    return code;
  } finally { rl.close(); }
}
