// The HTML app and the CLI must give the same answer for the same files.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildHtml } from "../scripts/build-html.mjs";
import { runCheck, runSample } from "../src/core/engine.js";
import { memoryFs } from "../src/core/memfs.js";
import { sampleEntries, SAMPLE_TARGETS } from "../src/core/sample.js";
import { buildView } from "../src/core/view.js";
import { renderText } from "../src/core/render-text.js";
import { renderHtml } from "../src/core/render-html.js";
import { nodeFs } from "../src/node-fs.js";
import { tmpDir, writeTree } from "./helpers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function bundledCore(html) {
  const a = html.indexOf("/*CORE-START*/"), b = html.indexOf("/*CORE-END*/");
  assert.ok(a > 0 && b > a);
  const ctx = { TextEncoder, TextDecoder };
  vm.createContext(ctx);
  vm.runInContext(html.slice(a, b) + "\n;globalThis.__core = ExtGaugeCore;", ctx);
  return ctx.__core;
}

test("the core bundled into ext-gauge.html gives byte-identical reports to the CLI's core", async () => {
  const html = readFileSync(path.join(root, "ext-gauge.html"), "utf8");
  const C = bundledCore(html);
  const a = await runSample();
  const b = await C.runSample();
  assert.equal(JSON.stringify(b.report), JSON.stringify(a.report));
  assert.equal(JSON.stringify(b.snapshot), JSON.stringify(a.snapshot));
  for (const lang of ["en", "ja"]) {
    assert.equal(C.renderText(C.buildView(b.report, lang)), renderText(buildView(a.report, lang)));
    assert.equal(C.renderHtml(C.buildView(b.report, lang, { context: "web" })), renderHtml(buildView(a.report, lang, { context: "web" })));
  }
  const deepA = await runSample({ deep: true }), deepB = await C.runSample({ deep: true });
  assert.equal(JSON.stringify(deepB.report), JSON.stringify(deepA.report));
});

test("same files on disk (CLI) and picked in the browser (memory) give the same report", async () => {
  const dir = tmpDir("parity");
  const entries = sampleEntries(true);
  writeTree(dir, entries);
  const diskTargets = SAMPLE_TARGETS.map((t) => Object.assign({}, t, { path: path.join(dir, t.path) }));
  for (const deep of [false, true]) {
    const mem = await runCheck({ fs: memoryFs(entries), targets: SAMPLE_TARGETS, deep, now: "2026-12-13T00:00:00Z" });
    const disk = await runCheck({ fs: nodeFs({ sizes: deep }), targets: diskTargets, deep, now: "2026-12-13T00:00:00Z" });
    assert.equal(JSON.stringify(disk.report), JSON.stringify(mem.report), "deep=" + deep);
    assert.equal(disk.snapshot.sha256, mem.snapshot.sha256);
  }
});

test("ext-gauge.html is up to date, offline by construction and has one disclaimer section", () => {
  const r = spawnSync(process.execPath, ["scripts/build-html.mjs", "--check"], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(path.join(root, "ext-gauge.html"), "utf8");
  assert.equal(html, buildHtml());
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  for (const d of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'"]) assert.ok(csp.includes(d), d);
  assert.match(csp, /script-src 'sha256-[A-Za-z0-9+\/=]+'/);
  assert.ok(!/<(link|iframe|img|object|embed)\b/i.test(html.split("<script>")[0]), "no external resources in the markup");
  assert.ok(!/\sstyle="/.test(html), "no inline style attributes");
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB/.test(readFileSync(path.join(root, "src/web/app.js"), "utf8")), "the app uses no HTML injection, network or storage APIs");
  assert.equal((html.match(/id="disclaimer-section"/g) || []).length, 1);
  assert.equal((html.match(/<script>/g) || []).length, 1);
});
