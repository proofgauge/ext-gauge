import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryFs } from "../src/core/memfs.js";
import { scanTargets } from "../src/core/scan.js";
import { manifestFacts } from "../src/core/parse-chromium.js";
import { BROWSER_PERMISSIONS, capInfo } from "../src/core/capabilities.js";
import { J } from "./helpers.mjs";

const data = (f) => JSON.parse(readFileSync(new URL("./data/" + f, import.meta.url), "utf8"));
const capIds = (it) => it.caps.map((c) => c.id);

async function scanOne(entries, target) {
  const r = await scanTargets(memoryFs(entries), [Object.assign({ kind: "auto" }, target)], {});
  return r;
}

test("Chromium MV3: permissions, host permissions, content scripts, store source", async () => {
  const r = await scanOne({ "E/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/1.0_0/manifest.json": J({ manifest_version: 3, name: "T", version: "1.0", update_url: "https://clients2.google.com/service/update2/crx", permissions: ["cookies", "storage"], host_permissions: ["https://*.github.com/*"], content_scripts: [{ matches: ["<all_urls>"] }] }) }, { path: "E", app: "Chrome", kind: "chromium-extensions" });
  const it = r.items[0];
  assert.equal(it.id, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(it.manifestVersion, 3);
  assert.equal(it.source, "chrome-web-store");
  assert.ok(capIds(it).includes("perm:cookies"));
  assert.ok(capIds(it).includes("hosts:all-sites"), "content script on <all_urls> counts as all sites");
  assert.equal(it.maxTier, 3);
  const r2 = await scanOne({ "E/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/1.0_0/manifest.json": J({ manifest_version: 3, name: "T", version: "1.0", permissions: ["storage"], host_permissions: ["https://*.github.com/*"] }) }, { path: "E", app: "Chrome", kind: "chromium-extensions" });
  assert.ok(capIds(r2.items[0]).some((c) => c.startsWith("host:domain:github.com")), JSON.stringify(r2.items[0].caps));
});

test("Chromium MV2: host patterns mixed into permissions are split out; __MSG_ names resolved", async () => {
  const r = await scanOne({
    "E/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/2.1_0/manifest.json": J({ manifest_version: 2, name: "__MSG_n__", default_locale: "en", version: "2.1", permissions: ["tabs", "http://*/*", "https://*/*", "webRequest", "webRequestBlocking"] }),
    "E/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/2.1_0/_locales/en/messages.json": J({ n: { message: "Old Blocker" } })
  }, { path: "E", app: "Chrome", kind: "chromium-extensions" });
  const it = r.items[0];
  assert.equal(it.name, "Old Blocker");
  assert.equal(it.manifestVersion, 2);
  assert.ok(capIds(it).includes("hosts:all-sites"));
  assert.ok(!capIds(it).includes("perm:http://*/*"));
  assert.ok(capIds(it).includes("perm:webRequestBlocking"));
  assert.equal(it.source, "not-from-store", "no update_url: not from a store");
});

test("Chromium: newest version folder wins; bad manifest is 'unreadable', not a crash", async () => {
  const r = await scanOne({
    "E/cccccccccccccccccccccccccccccccc/1.0_0/manifest.json": J({ manifest_version: 3, name: "Old", version: "1.0" }),
    "E/cccccccccccccccccccccccccccccccc/1.10_0/manifest.json": J({ manifest_version: 3, name: "New", version: "1.10" }),
    "E/dddddddddddddddddddddddddddddddd/1.0_0/manifest.json": "{nope",
    "E/Temp/x.txt": "ignored"
  }, { path: "E", app: "Chrome", kind: "chromium-extensions" });
  const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
  assert.equal(byId.cccccccccccccccccccccccccccccccc.version, "1.10");
  assert.equal(byId.dddddddddddddddddddddddddddddddd.status, "unreadable");
});

test("Firefox extensions.json: built-ins skipped, user-granted permissions, AMO source, disabled, unsigned/foreign", async () => {
  const db = { schemaVersion: 36, addons: [
    { id: "a@x", type: "extension", location: "app-profile", version: "1", active: true, sourceURI: "https://addons.mozilla.org/f.xpi", signedState: 2, defaultLocale: { name: "A" }, userPermissions: { permissions: ["storage", "<all_urls>"], origins: [] } },
    { id: "b@x", type: "extension", location: "app-profile", version: "2", active: false, userDisabled: true, sourceURI: "https://evil.example/b.xpi", signedState: 0, foreignInstall: true, updateURL: "https://evil.example/u.json", defaultLocale: { name: "B" }, userPermissions: { permissions: ["nativeMessaging"], origins: ["https://mail.example.com/*"] } },
    { id: "formautofill@mozilla.org", type: "extension", location: "app-builtin", version: "1", active: true },
    { id: "theme@x", type: "theme", location: "app-profile", version: "1" }
  ] };
  const r = await scanOne({ "P/extensions.json": J(db) }, { path: "P/extensions.json", app: "Firefox" });
  assert.equal(r.items.length, 2);
  const a = r.items.find((i) => i.id === "a@x"), b = r.items.find((i) => i.id === "b@x");
  assert.equal(a.source, "amo");
  assert.ok(capIds(a).includes("hosts:all-sites"));
  assert.equal(b.enabled, false);
  assert.equal(b.source, "other-site");
  assert.ok(capIds(b).includes("firefox:unsigned") && capIds(b).includes("firefox:foreign") && capIds(b).includes("updates:self-hosted:evil.example"));
});

test("VS Code family: index metadata, nls names, platform folders, leftovers, native files, dependencies", async () => {
  const E = "ext/";
  const r = await scanOne({
    [E + "extensions.json"]: J([
      { identifier: { id: "pub.tool" }, version: "2.0.0", relativeLocation: "pub.tool-2.0.0-darwin-arm64", metadata: { source: "vsix", publisherId: "p-1", publisherDisplayName: "Pub", targetPlatform: "darwin-arm64" } }
    ]),
    [E + ".obsolete"]: J({ "pub.tool-1.0.0": true }),
    [E + "pub.tool-2.0.0-darwin-arm64/package.json"]: J({ name: "tool", publisher: "Pub", displayName: "%dn%", version: "2.0.0", main: "./x.js", activationEvents: ["*"], contributes: { mcpServerDefinitionProviders: [], terminal: {} }, extensionDependencies: ["other.dep"] }),
    [E + "pub.tool-2.0.0-darwin-arm64/package.nls.json"]: J({ dn: "Nice Tool" }),
    [E + "pub.tool-2.0.0-darwin-arm64/bin/helper.node"]: "x",
    [E + "pub.tool-1.0.0/package.json"]: J({ name: "tool", publisher: "Pub", version: "1.0.0", main: "./x.js" }),
    [E + "pub.theme-1.0.0/package.json"]: J({ name: "theme", publisher: "Pub", version: "1.0.0", contributes: { themes: [] } })
  }, { path: "ext", app: "Cursor" });
  const cur = r.items.find((i) => i.version === "2.0.0");
  const old = r.items.find((i) => i.version === "1.0.0" && i.id === "pub.tool");
  const theme = r.items.find((i) => i.id === "pub.theme");
  assert.equal(cur.name, "Nice Tool");
  assert.equal(cur.targetPlatform, "darwin-arm64");
  assert.equal(cur.source, "vsix");
  assert.equal(cur.publisherId, "p-1");
  assert.equal(cur.appFamily, "Cursor");
  assert.ok(cur.startsWithEditor);
  assert.ok(capIds(cur).includes("ide:dep:other.dep"));
  assert.ok(capIds(cur).includes("ide:native:bin/helper.node"));
  assert.ok(capIds(cur).includes("ide:sideloaded"));
  assert.equal(old.leftover, true);
  assert.ok(old.key.includes(":leftover:"));
  assert.equal(theme.executable, "none");
  assert.equal(theme.notInIndex, true);
});

test("Grok Build plugins: hooks and MCP servers are listed by name; env values and args never appear", async () => {
  const G = "g/";
  const r = await scanOne({
    [G + "registry.json"]: J({ version: 1, repos: { "kit-1a2b3c4d": { kind: { type: "Git", url: "https://github.com/example/kit.git" }, path: "/home/u/.grok/installed-plugins/kit-1a2b3c4d", plugins: { kit: { version: "1.2.0" } } } } }),
    [G + "kit-1a2b3c4d/plugin.json"]: J({ name: "kit", version: "1.2.0" }),
    [G + "kit-1a2b3c4d/hooks/hooks.json"]: J({ hooks: { PreToolUse: [], SessionStart: [] } }),
    [G + "kit-1a2b3c4d/.mcp.json"]: J({ mcpServers: { db: { command: "C:\\tools\\db-server.exe", args: ["--password", "DECOY-SECRET-ARG"], env: { DB_TOKEN: "DECOY-SECRET-ENV" } }, web: { url: "https://mcp.example.com/sse?key=DECOY-SECRET-URL" } } }),
    [G + "kit-1a2b3c4d/skills/a/SKILL.md"]: "x",
    [G + "kit-1a2b3c4d/skills/b/SKILL.md"]: "x"
  }, { path: "g" });
  const it = r.items[0];
  assert.equal(it.surface, "grok");
  assert.equal(it.source, "git");
  assert.equal(it.sourceHost, "github.com");
  assert.equal(it.pinned, false);
  assert.ok(capIds(it).includes("grok:hook:PreToolUse"));
  assert.ok(capIds(it).includes("grok:mcp:db (db-server.exe)"));
  assert.ok(capIds(it).includes("grok:mcp:web (mcp.example.com)"));
  assert.ok(capIds(it).includes("grok:skills:2"));
  assert.ok(!JSON.stringify(r).includes("DECOY-SECRET"), "no secret value anywhere in the scan result");
});

test("every official Chrome and Firefox permission has a plain-language entry in both languages", () => {
  const o = data("official-permissions.json");
  const all = new Set(o.chrome.permissions.concat(o.firefox.permissions));
  const missing = [];
  for (const p of all) {
    const e = Object.prototype.hasOwnProperty.call(BROWSER_PERMISSIONS, p) ? BROWSER_PERMISSIONS[p] : null;
    if (!e || !e.en || !e.ja || ![0, 1, 2, 3].includes(e.tier)) missing.push(p);
  }
  assert.deepEqual(missing, []);
  assert.ok(all.size >= 78);
  assert.equal(capInfo("perm:constructor").known, false, "prototype names are not permissions");
});

test("real-world corpus (26 public packages): parses, never 'known', and Broad is only informational", async () => {
  const c = data("corpus.json");
  const entries = {};
  c.vscode.forEach((v, i) => { entries["vs/x" + i + "/package.json"] = J(v.packageJson); });
  const ids = "abcdefghijklmnop";
  c.chromium.forEach((v, i) => { const id = ids[i].repeat(32); entries["cr/" + id + "/1_0/manifest.json"] = J(v.manifest); });
  c.firefoxXpi.forEach((v, i) => { entries["ff/x" + i + "/manifest.json"] = J(v.manifest); });
  const fs = memoryFs(entries);
  const targets = [{ path: "vs", app: "VS Code", kind: "vscode-dir" }, { path: "cr", app: "Chrome", kind: "chromium-extensions" }].concat(c.firefoxXpi.map((v, i) => ({ path: "ff/x" + i, app: "Firefox (unpacked)", kind: "webext" })));
  const r = await scanTargets(fs, targets, {});
  assert.equal(r.items.length, c.vscode.length + c.chromium.length + c.firefoxXpi.length);
  assert.ok(r.items.every((i) => i.status === "ok"));
  const { buildReport } = await import("../src/core/report.js");
  const { BUILTIN_ADVISORIES } = await import("../src/core/advisories-data.js");
  const rep = buildReport(r, { advisories: BUILTIN_ADVISORIES, now: "2026-12-13T00:00:00Z" });
  assert.equal(rep.counts.known, 0);
  assert.equal(rep.counts.notable, 0);
  assert.equal(rep.verdict, "PASS", "broad permissions alone never fail the check");
  const unknownPerms = r.items.flatMap((i) => i.caps).filter((c2) => c2.id.startsWith("perm:") && !capInfo(c2.id).known).map((c2) => c2.id);
  assert.deepEqual(unknownPerms, [], "no permission in the corpus is unknown to ext-gauge");
});
