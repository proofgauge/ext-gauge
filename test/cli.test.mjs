import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { main, parseArgs } from "../src/cli.js";
import { cleanDroppedPath } from "../src/wizard.js";
import { tmpDir, writeTree, J, runCli } from "./helpers.mjs";

const NOW = ["--now", "2026-12-13T09:00:00Z"];

function homeWith(exts) {
  const home = tmpDir("cli");
  const entries = {};
  for (const e of exts) entries[".vscode/extensions/" + e.folder + "/package.json"] = J(e.pj);
  writeTree(home, entries);
  return { home, env: { EXT_GAUGE_HOME: path.join(home, ".eg") }, platform: "linux", cwd: home };
}
const TOOL_V1 = { folder: "p.tool-1.0.0", pj: { name: "tool", publisher: "p", displayName: "Tool", version: "1.0.0", main: "./m.js" } };

test("--demo: known-malicious sample gives exit 1, in English and Japanese", async () => {
  const en = await runCli(main, { argv: ["--demo", "--lang", "en"] });
  assert.equal(en.code, 1);
  assert.match(en.out, /=== KNOWN MALICIOUS ===/);
  assert.match(en.out, /Disclaimer: /);
  const ja = await runCli(main, { argv: ["--demo", "--lang", "ja"] });
  assert.equal(ja.code, 1);
  assert.match(ja.out, /既知の悪性あり/);
  assert.match(ja.out, /免責事項: /);
});

test("output is deterministic for the same input and time", async () => {
  const a = await runCli(main, { argv: ["--demo", "--json"] });
  const b = await runCli(main, { argv: ["--demo", "--json"] });
  assert.equal(a.out, b.out);
  const h = homeWith([TOOL_V1]);
  const c = await runCli(main, Object.assign({ argv: ["--json"].concat(NOW) }, h));
  const d = await runCli(main, Object.assign({ argv: ["--json"].concat(NOW) }, h));
  assert.equal(c.out, d.out);
  const e = await runCli(main, Object.assign({}, h, { argv: ["--json"], env: Object.assign({ SOURCE_DATE_EPOCH: "1765616400" }, h.env) }));
  assert.equal(JSON.parse(e.out).generatedAt, "2025-12-13T09:00:00Z");
});

test("usage errors exit 3 with help", async () => {
  assert.equal((await runCli(main, { argv: ["--bogus"] })).code, 3);
  assert.equal((await runCli(main, { argv: ["--lang", "fr"] })).code, 3);
  assert.equal((await runCli(main, { argv: ["--dir"] })).code, 3);
  assert.equal((await runCli(main, { argv: ["--now", "yesterday"] })).code, 3);
  const h = await runCli(main, { argv: ["--help"] });
  assert.equal(h.code, 0);
  assert.match(h.out, /Exit codes/);
  assert.deepEqual(parseArgs(["--json", "--deep"]).json, true);
  assert.deepEqual(parseArgs(["--html=r.html"]).html, "r.html");
});

test("nothing to check is INCONCLUSIVE (exit 2), never a pass", async () => {
  const home = tmpDir("empty");
  const r = await runCli(main, { argv: ["--json"], home, platform: "linux", env: {}, cwd: home });
  assert.equal(r.code, 2);
  assert.equal(JSON.parse(r.out).verdict, "INCONCLUSIVE");
});

test("snapshot then diff: a quiet update passes; a new dependency and new program code is a notable change (exit 3)", async () => {
  const h = homeWith([TOOL_V1]);
  const s = await runCli(main, Object.assign({ argv: ["--snapshot"].concat(NOW) }, h));
  assert.equal(s.code, 0);
  const snaps = fs.readdirSync(path.join(h.env.EXT_GAUGE_HOME, "snapshots"));
  assert.equal(snaps.length, 1);
  assert.match(s.err, /Snapshot saved: ~/);
  const same = await runCli(main, Object.assign({ argv: ["--diff"].concat(NOW) }, h));
  assert.equal(same.code, 0);
  assert.match(same.out, /Nothing changed since the snapshot/);
  fs.rmSync(path.join(h.home, ".vscode/extensions/p.tool-1.0.0"), { recursive: true });
  writeTree(h.home, { ".vscode/extensions/p.tool-1.1.0/package.json": J({ name: "tool", publisher: "p", displayName: "Tool", version: "1.1.0", main: "./m.js", extensionDependencies: ["x.helper"] }) });
  const changed = await runCli(main, Object.assign({ argv: ["--diff", "latest"].concat(NOW) }, h));
  assert.equal(changed.code, 3);
  assert.match(changed.out, /CHANGES TO REVIEW/);
  assert.match(changed.out, /\[review\] Tool \(VS Code\): New: Requires or installs another extension: x\.helper/);
  const file = path.join(h.env.EXT_GAUGE_HOME, "snapshots", snaps[0]);
  const edited = JSON.parse(fs.readFileSync(file, "utf8")); edited.items = [];
  fs.writeFileSync(file, JSON.stringify(edited));
  assert.equal((await runCli(main, Object.assign({ argv: ["--diff", file] }, h))).code, 3, "an edited snapshot is refused");
});

test("--html writes a static report: no scripts, strict CSP, hostile names escaped", async () => {
  const h = homeWith([{ folder: "p.x-1.0.0", pj: { name: "x", publisher: "p", displayName: "<img src=x onerror=alert(1)>", version: "1.0.0" } }]);
  const out = path.join(h.home, "r.html");
  const r = await runCli(main, Object.assign({ argv: ["--html", out].concat(NOW) }, h));
  assert.equal(r.code, 0);
  const html = fs.readFileSync(out, "utf8");
  assert.ok(!/<script/i.test(html));
  assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-/);
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!html.includes("<img src=x"));
  assert.equal((html.match(/id="disclaimer"/g) || []).length, 1);
});

test("--advisories: your own list can flag an extension; a broken list is a usage error", async () => {
  const h = homeWith([TOOL_V1]);
  writeTree(h.home, { "mine.json": J({ malicious: ["p.tool"] }), "bad.json": J({ advisories: [{ id: "x" }] }) });
  const r = await runCli(main, Object.assign({ argv: ["--advisories", "mine.json"].concat(NOW) }, h));
  assert.equal(r.code, 1);
  assert.match(r.out, /mine\.json \(1\)/);
  assert.equal((await runCli(main, Object.assign({ argv: ["--advisories", "bad.json"] }, h))).code, 3);
});

test("--check-iocs: a published infection file name is found by existence only (exit 1)", async () => {
  const h = homeWith([TOOL_V1]);
  writeTree(h.home, { ".config/.smt": "" });
  const r = await runCli(main, Object.assign({ argv: ["--check-iocs"].concat(NOW) }, h));
  assert.equal(r.code, 1);
  assert.match(r.out, /Found: ~\/\.config\/\.smt \(EXTGAUGE-ADV-0002\)/);
});

test("--list-locations shows the usual places and exits 0", async () => {
  const h = homeWith([TOOL_V1]);
  const r = await runCli(main, Object.assign({ argv: ["--list-locations"] }, h));
  assert.equal(r.code, 0);
  assert.match(r.out, /\[found\] VS Code: ~\/\.vscode\/extensions/);
  assert.match(r.out, /Grok Build: ~\/\.grok\/installed-plugins/);
});

test("VS Code forks in unknown ~/.<name>/extensions folders are discovered", async () => {
  const h = homeWith([]);
  writeTree(h.home, { ".newfork/extensions/extensions.json": "[]", ".newfork/extensions/p.a-1.0.0/package.json": J({ name: "a", publisher: "p", version: "1.0.0" }) });
  const r = await runCli(main, Object.assign({ argv: ["--json"].concat(NOW) }, h));
  const rep = JSON.parse(r.out);
  assert.ok(rep.targets.some((t) => /newfork/.test(t.label)));
  assert.equal(rep.items.length, 1);
});

test("wizard (npm start): plain questions with piped answers, Japanese", async () => {
  const h = homeWith([TOOL_V1]);
  const stdin = Readable.from(["2\n", "\n", "\n", "n\n", "n\n", "y\n", "n\n"]);
  const r = await runCli(main, Object.assign({ argv: ["-i"], stdin: stdin }, h));
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /このパソコンで見つかったもの/);
  assert.match(r.out, /完了です/);
  assert.equal(fs.readdirSync(path.join(h.env.EXT_GAUGE_HOME, "snapshots")).length, 1);
});

test("wizard: paths dragged into a terminal are cleaned", () => {
  assert.equal(cleanDroppedPath("'/Users/me/My Folder/extensions' "), "/Users/me/My Folder/extensions");
  assert.equal(cleanDroppedPath("/Users/me/My\\ Folder"), "/Users/me/My Folder");
  assert.equal(cleanDroppedPath("& 'C:\\Users\\me\\x y'"), "C:\\Users\\me\\x y");
  assert.equal(cleanDroppedPath("\"C:\\a b\""), "C:\\a b");
});
