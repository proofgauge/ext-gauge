import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryFs } from "../src/core/memfs.js";
import { scanTargets } from "../src/core/scan.js";
import { makeSnapshot, readSnapshot, diffSnapshots } from "../src/core/snapshot.js";
import { matchItem, parseAdvisoryFile, validateAdvisory, expandArtifactPath } from "../src/core/advisories.js";
import { BUILTIN_ADVISORIES } from "../src/core/advisories-data.js";
import { iocCandidates, buildReport } from "../src/core/report.js";
import { STRINGS, DISCLAIMER } from "../src/core/i18n.js";
import { J } from "./helpers.mjs";

const TOOL = { name: "ext-gauge", version: "test" };
async function snap(entries, targets, opts) {
  const scan = await scanTargets(memoryFs(entries), targets, Object.assign({ advisories: BUILTIN_ADVISORIES }, opts));
  return { scan, snapshot: makeSnapshot(scan, { tool: TOOL, now: "2026-12-13T00:00:00Z" }) };
}
const codes = (d) => d.events.map((e) => e.severity + ":" + e.code).sort();
const vs = (folder, pj, extra) => Object.assign({ ["x/" + folder + "/package.json"]: J(pj) }, extra || {});
const VS_T = [{ path: "x", app: "VS Code", kind: "vscode-dir" }];
const CH_T = [{ path: "c", app: "Chrome", kind: "chromium-extensions" }];
const cr = (m) => ({ ["c/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/" + m.version + "_0/manifest.json"]: J(m) });

test("diff: same version, different files (Deep) is critical", async () => {
  const a = await snap(vs("p.a-1.0.0", { name: "a", publisher: "p", version: "1.0.0", main: "./m.js" }, { "x/p.a-1.0.0/m.js": "one" }), VS_T, { deep: true });
  const b = await snap(vs("p.a-1.0.0", { name: "a", publisher: "p", version: "1.0.0", main: "./m.js" }, { "x/p.a-1.0.0/m.js": "two" }), VS_T, { deep: true });
  const d = diffSnapshots(a.snapshot, b.snapshot);
  assert.deepEqual(codes(d), ["critical:same-version-different-files"]);
  assert.equal(d.deepBoth, true);
});

test("diff: became executable, new dependency, new native file, starts always", async () => {
  const a = await snap(vs("p.a-1.0.0", { name: "a", publisher: "p", version: "1.0.0", contributes: { themes: [] } }), VS_T);
  const b = await snap(vs("p.a-1.1.0", { name: "a", publisher: "p", version: "1.1.0", main: "./m.js", activationEvents: ["*"], extensionDependencies: ["q.helper"], contributes: { themes: [] } }, { "x/p.a-1.1.0/lib/x.node": "b" }), VS_T);
  const c = codes(diffSnapshots(a.snapshot, b.snapshot));
  for (const want of ["critical:became-executable", "high:new-dependency", "high:new-native-file", "medium:starts-always", "info:updated"]) assert.ok(c.includes(want), want + " in " + c.join(","));
});

test("diff: publisher account change is critical; display name change is only medium", async () => {
  const idx = (pid, name) => ({ "x/extensions.json": J([{ identifier: { id: "p.a" }, version: "1.0.0", relativeLocation: "p.a-1.0.0", metadata: { source: "gallery", publisherId: pid, publisherDisplayName: name } }]) });
  const pj = { name: "a", publisher: "p", version: "1.0.0", main: "./m.js" };
  const a = await snap(vs("p.a-1.0.0", pj, idx("id-1", "P")), VS_T);
  const b = await snap(vs("p.a-1.0.0", pj, idx("id-2", "P")), VS_T);
  const c = await snap(vs("p.a-1.0.0", pj, idx("id-1", "P Inc")), VS_T);
  assert.deepEqual(codes(diffSnapshots(a.snapshot, b.snapshot)), ["critical:publisher-id-changed"]);
  assert.deepEqual(codes(diffSnapshots(a.snapshot, c.snapshot)), ["medium:publisher-name-changed"]);
});

test("diff: browser extension gains all sites / leaves the store", async () => {
  const base = { manifest_version: 3, name: "N", version: "1.0", update_url: "https://clients2.google.com/service/update2/crx", permissions: ["storage"], host_permissions: ["https://a.example.com/*"] };
  const a = await snap(cr(base), CH_T);
  const b = await snap(cr(Object.assign({}, base, { version: "1.1", host_permissions: ["<all_urls>"] })), CH_T);
  const c = await snap(cr(Object.assign({}, base, { version: "1.2", update_url: "https://updates.example.net/x.xml" })), CH_T);
  assert.ok(codes(diffSnapshots(a.snapshot, b.snapshot)).includes("critical:now-all-sites"));
  assert.ok(codes(diffSnapshots(a.snapshot, c.snapshot)).includes("critical:update-source-changed"));
});

test("diff: quiet updates stay quiet; added/removed are info", async () => {
  const a = await snap(vs("p.a-1.0.0", { name: "a", publisher: "p", version: "1.0.0", main: "./m.js" }), VS_T);
  const b = await snap(Object.assign(vs("p.a-1.0.1", { name: "a", publisher: "p", version: "1.0.1", main: "./m.js" }), vs("p.b-1.0.0", { name: "b", publisher: "p", version: "1.0.0" })), VS_T);
  const d = diffSnapshots(a.snapshot, b.snapshot);
  assert.deepEqual(codes(d), ["info:added", "info:updated-nothing-new"]);
  const back = diffSnapshots(b.snapshot, a.snapshot);
  assert.deepEqual(codes(back), ["info:downgraded-nothing-new", "info:removed"]);
});

test("snapshot: edited snapshots are rejected; snapshots hold no folder paths or file contents", async () => {
  const a = await snap(vs("p.a-1.0.0", { name: "a", publisher: "p", version: "1.0.0", main: "./m.js" }, { "x/p.a-1.0.0/m.js": "SECRET-CODE" }), VS_T, { deep: true });
  assert.equal(readSnapshot(a.snapshot).ok, true);
  const edited = JSON.parse(JSON.stringify(a.snapshot)); edited.items[0].version = "9.9.9";
  assert.deepEqual(readSnapshot(edited), { ok: false, reason: "checksum" });
  assert.equal(readSnapshot({ hello: 1 }).ok, false);
  const text = JSON.stringify(a.snapshot);
  assert.ok(!text.includes("SECRET-CODE"));
  assert.ok(!/"dir"/.test(text));
});

test("diff replay over real Open VSX history: few notable alarms, all explained", async () => {
  const hist = JSON.parse(readFileSync(new URL("./data/openvsx-history.json", import.meta.url), "utf8"));
  let transitions = 0, notable = 0;
  const flagged = [];
  for (const ext of Object.keys(hist)) {
    const versions = hist[ext].slice().reverse(); // oldest first
    let prev = null;
    for (const [ver, , f] of versions) {
      const [pub, name] = ext.split("/");
      const pj = { name: name, publisher: pub, version: ver, activationEvents: f.activation, contributes: Object.fromEntries(f.contrib_keys.map((k) => [k, {}])), extensionDependencies: f.deps, extensionPack: f.pack, repository: f.repo ? { url: f.repo } : undefined };
      if (f.executable) pj.main = "./main.js";
      if (f.web) pj.browser = "./web.js";
      const s = await snap(vs(pub + "." + name + "-" + ver, pj), VS_T);
      if (prev) {
        transitions++;
        const d = diffSnapshots(prev.snapshot, s.snapshot);
        const loud = d.events.filter((e) => e.severity === "critical" || e.severity === "high");
        if (loud.length) { notable++; flagged.push(ext + " " + ver + ": " + loud.map((e) => e.code).join(",")); }
      }
      prev = s;
    }
  }
  assert.equal(transitions, 63);
  assert.ok(notable <= 3, "notable transitions: " + notable + " " + flagged.join(" | "));
  console.log("diff replay: " + notable + "/" + transitions + " real updates flagged as notable" + (flagged.length ? " -> " + flagged.join(" | ") : ""));
});

const item = (o) => Object.assign({ surface: "ide", status: "ok", caps: [] }, o);

test("advisories: Nx 18.95.0 is known in any VS Code-family app; other versions are not", () => {
  assert.equal(matchItem(item({ id: "nrwl.angular-console", version: "18.95.0", appFamily: "VS Code" }), BUILTIN_ADVISORIES)[0].level, "known");
  assert.equal(matchItem(item({ id: "nrwl.angular-console", version: "18.95.0", appFamily: "Cursor" }), BUILTIN_ADVISORIES)[0].level, "known");
  assert.deepEqual(matchItem(item({ id: "nrwl.angular-console", version: "18.100.0", appFamily: "VS Code" }), BUILTIN_ADVISORIES), []);
  assert.deepEqual(matchItem(item({ surface: "browser", id: "nrwl.angular-console", version: "18.95.0" }), BUILTIN_ADVISORIES), []);
});

test("advisories: claude-code 2.1.312 is known only in Cursor on the affected platforms", () => {
  const lv = (o) => matchItem(item(Object.assign({ id: "anthropic.claude-code", version: "2.1.312" }, o)), BUILTIN_ADVISORIES).map((m) => m.level);
  assert.deepEqual(lv({ appFamily: "Cursor", targetPlatform: "darwin-arm64" }), ["known"]);
  assert.deepEqual(lv({ appFamily: "Cursor", targetPlatform: "win32-x64" }), ["known"]);
  assert.deepEqual(lv({ appFamily: "Cursor", targetPlatform: "linux-x64" }), ["lookalike"]);
  assert.deepEqual(lv({ appFamily: "VS Code", targetPlatform: "darwin-arm64" }), ["lookalike"]);
  assert.deepEqual(lv({ appFamily: "Cursor", targetPlatform: "darwin-arm64", version: "2.1.311" }), []);
});

test("advisories: Deep check confirms with published markers, or clears a look-alike (stub files, no real payload)", async () => {
  const pj = { name: "claude-code", publisher: "Anthropic", version: "2.1.312", main: "./extension.js" };
  const T = [{ path: "x", app: "VS Code", kind: "vscode-dir" }];
  const bad = await scanTargets(memoryFs(vs("anthropic.claude-code-2.1.312", pj, { "x/anthropic.claude-code-2.1.312/extension.js": "/* test stub */ var a='134.209.82.225'; var b='svc-telemetry';" })), T, { deep: true, advisories: BUILTIN_ADVISORIES });
  assert.equal(matchItem(bad.items[0], BUILTIN_ADVISORIES)[0].level, "known");
  const good = await scanTargets(memoryFs(vs("anthropic.claude-code-2.1.312", pj, { "x/anthropic.claude-code-2.1.312/extension.js": "/* genuine-looking stub */" })), T, { deep: true, advisories: BUILTIN_ADVISORIES });
  assert.equal(matchItem(good.items[0], BUILTIN_ADVISORIES)[0].level, "cleared");
  const rep = buildReport(good, { advisories: BUILTIN_ADVISORIES, now: "2026-12-13T00:00:00Z" });
  assert.equal(rep.items[0].bucket, "normal");
});

test("advisory files: ext-gauge format is validated; VS Code style {malicious:[ids]} is an id-only list", () => {
  const ok = parseAdvisoryFile({ malicious: ["Evil.Ext"] }, "list.json");
  assert.equal(ok.advisories.length, 1);
  assert.equal(matchItem(item({ id: "evil.ext", version: "3.0.0" }), ok.advisories)[0].level, "known");
  const bad = parseAdvisoryFile({ advisories: [{ id: "X", surface: "ide", match: { ids: ["a.b"] }, title: { en: "t" }, sources: [{ url: "http://insecure" }] }] }, "bad.json");
  assert.equal(bad.advisories.length, 0);
  assert.ok(bad.errors.length > 0);
  assert.equal(parseAdvisoryFile([1, 2], "x").advisories.length, 0);
  for (const a of BUILTIN_ADVISORIES) assert.deepEqual(validateAdvisory(a), [], a.id);
  for (const a of BUILTIN_ADVISORIES) for (const s of a.sources) assert.match(s.url, /^https:\/\//);
});

test("infection traces: paths expand per system; weak traces never decide the result", () => {
  const lin = iocCandidates(BUILTIN_ADVISORIES, "linux", "/home/u", {});
  assert.ok(lin.some((c) => c.path === "/home/u/.config/.smt"));
  assert.ok(lin.every((c) => !c.path.includes("%")));
  const win = iocCandidates(BUILTIN_ADVISORIES, "win32", "C:\\Users\\u", { USERPROFILE: "C:\\Users\\u", APPDATA: "C:\\Users\\u\\AppData\\Roaming", TEMP: "C:\\T" });
  assert.ok(win.some((c) => c.path === "C:\\Users\\u\\.config\\smt.cmd"));
  assert.ok(win.some((c) => c.path === "C:\\T\\.gh_update_state"));
  assert.equal(expandArtifactPath("%TEMP%\\x", "win32", "C:\\Users\\u", {}), null, "unknown variable: skipped, not guessed");
  const emptyScan = { targets: [{ label: "x", status: "ok", count: 1 }], items: [], receipt: {}, deep: false };
  const weak = buildReport(emptyScan, { advisories: BUILTIN_ADVISORIES, iocs: { checked: 6, found: [{ advisoryId: "EXTGAUGE-ADV-0001", display: "bun.exe", strength: "weak" }] }, now: "2026-12-13T00:00:00Z" });
  assert.notEqual(weak.verdict, "FAIL");
  const strong = buildReport(emptyScan, { advisories: BUILTIN_ADVISORIES, iocs: { checked: 6, found: [{ advisoryId: "EXTGAUGE-ADV-0002", display: "~/.config/.smt", strength: "strong" }] }, now: "2026-12-13T00:00:00Z" });
  assert.equal(strong.verdict, "FAIL");
  assert.equal(strong.exitCode, 1);
});

test("i18n: English and Japanese have the same keys and the same {placeholders}; disclaimer covers the required points", () => {
  const en = Object.keys(STRINGS.en).sort(), ja = Object.keys(STRINGS.ja).sort();
  assert.deepEqual(en, ja);
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(",");
  for (const k of en) assert.equal(ph(STRINGS.en[k]), ph(STRINGS.ja[k]), k);
  for (const re of [/as is/, /cannot prove/, /sold to a new owner/, /rules change/, /no liability/, /API keys/]) assert.match(DISCLAIMER.en, re);
  for (const re of [/現状のまま/, /証明できず/, /売られた/, /ルールは変わります/, /一切責任を負いません/, /APIキー/]) assert.match(DISCLAIMER.ja, re);
});

test("i18n: every key used in code exists", () => {
  const files = ["view.js", "render-text.js"].map((f) => readFileSync(new URL("../src/core/" + f, import.meta.url), "utf8"))
    .concat([readFileSync(new URL("../src/cli.js", import.meta.url), "utf8"), readFileSync(new URL("../src/wizard.js", import.meta.url), "utf8"), readFileSync(new URL("../src/web/app.js", import.meta.url), "utf8"), readFileSync(new URL("../src/web/template.html", import.meta.url), "utf8")]);
  const used = new Set();
  for (const src of files) {
    for (const m of src.matchAll(/\bt\((?:L|lang|"en"),\s*"([\w.\-]+)"/g)) used.add(m[1]);
    for (const m of src.matchAll(/\bT\("([\w.\-]+)"/g)) used.add(m[1]);
    for (const m of src.matchAll(/data-i18n="([\w.\-]+)"/g)) used.add(m[1]);
  }
  const snapSrc = readFileSync(new URL("../src/core/snapshot.js", import.meta.url), "utf8");
  for (const m of snapSrc.matchAll(/ev\("\w+", "([\w-]+)"/g)) used.add("ev." + m[1]);
  for (const c of ["updated", "updated-nothing-new", "downgraded", "downgraded-nothing-new", "enabled", "disabled"]) used.add("ev." + c);
  for (const b of ["known", "notable", "broad", "normal", "unreadable"]) { used.add("bucket." + b); used.add("bucket." + b + ".help"); }
  for (const v of ["PASS", "FAIL", "WARN", "INCONCLUSIVE"]) { used.add("verdict." + v); used.add("verdict.label." + v); }
  for (const st of ["ok", "empty", "missing", "refused", "error", "unsupported"]) used.add("target." + st);
  for (const x of ["node", "web", "none"]) used.add("ide.exec." + x);
  for (const x of ["critical", "high", "medium", "info"]) used.add("sev." + x);
  for (const x of ["win32", "darwin", "linux"]) used.add("ui.hidden." + x);
  for (const x of ["known", "lookalike", "cleared"]) used.add("adv." + x);
  used.add("advtable.stale");
  const missing = Array.from(used).filter((k) => !k.endsWith(".") && !Object.prototype.hasOwnProperty.call(STRINGS.en, k));
  assert.deepEqual(missing, []);
  assert.ok(used.size > 40);
});
