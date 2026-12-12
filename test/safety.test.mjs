// The promise that matters most: ext-gauge never opens cookies, passwords, keys, tokens or history.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { main } from "../src/cli.js";
import { READ_ALLOW, isDeniedPath } from "../src/core/policy.js";
import { tmpDir, writeTree, J, runCli } from "./helpers.mjs";

const opened = [];
const realReadFile = fs.promises.readFile, realOpen = fs.promises.open, realReadFileSync = fs.readFileSync, realStream = fs.createReadStream;
fs.promises.readFile = function (p) { opened.push(String(p)); return realReadFile.apply(this, arguments); };
fs.promises.open = function (p) { opened.push(String(p)); return realOpen.apply(this, arguments); };
fs.readFileSync = function (p) { opened.push(String(p)); return realReadFileSync.apply(this, arguments); };
fs.createReadStream = function (p) { opened.push(String(p)); return realStream.apply(this, arguments); };

const DECOY = "DECOY-SECRET-";
const home = tmpDir("home");
const EXT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
writeTree(home, {
  ".ssh/id_ed25519": DECOY + "SSH-KEY", ".ssh/authorized_keys": DECOY + "AUTHKEYS", ".aws/credentials": DECOY + "AWS",
  ".npmrc": "//registry.npmjs.org/:_authToken=" + DECOY + "NPM", ".env": "TOKEN=" + DECOY + "ENV",
  ".cursor/extensions/extensions.json": J([{ identifier: { id: "p.tool" }, version: "1.0.0", relativeLocation: "p.tool-1.0.0", metadata: { source: "gallery" } }]),
  ".cursor/extensions/p.tool-1.0.0/package.json": J({ name: "tool", publisher: "p", version: "1.0.0", main: "./main.js" }),
  ".cursor/extensions/p.tool-1.0.0/main.js": "// code",
  ".cursor/extensions/p.tool-1.0.0/settings.json": J({ key: DECOY + "SETTINGS" }),
  ".cursor/extensions/p.tool-1.0.0/.env": DECOY + "EXT-ENV",
  ".cursor/extensions/p.tool-1.0.0/auth.json": DECOY + "AUTH",
  ".cursor/extensions/p.tool-1.0.0/server.pem": DECOY + "PEM",
  ".cursor/extensions/p.tool-1.0.0/cache/state.vscdb": DECOY + "VSCDB",
  ".cursor/User/settings.json": J({ "github.token": DECOY + "CURSOR-SETTINGS" }),
  ".cursor/User/globalStorage/state.vscdb": DECOY + "STATE",
  ".config/google-chrome/Local State": DECOY + "LOCALSTATE",
  ".config/google-chrome/Default/Cookies": DECOY + "COOKIES",
  ".config/google-chrome/Default/Login Data": DECOY + "LOGINDATA",
  ".config/google-chrome/Default/Preferences": J({ account_info: [{ email: DECOY + "PREFS" }] }),
  ".config/google-chrome/Default/History": DECOY + "HISTORY",
  ".config/google-chrome/Default/Local Storage/leveldb/000003.log": DECOY + "LEVELDB",
  [".config/google-chrome/Default/Extensions/" + EXT + "/1.0_0/manifest.json"]: J({ manifest_version: 3, name: "Decoy Test Ext", version: "1.0", update_url: "https://clients2.google.com/service/update2/crx", permissions: ["storage"] }),
  [".config/google-chrome/Default/Extensions/" + EXT + "/1.0_0/content.js"]: "// code",
  ".mozilla/firefox/abcd.default-release/extensions.json": J({ schemaVersion: 36, addons: [{ id: "ff@x", type: "extension", location: "app-profile", version: "1", active: true, defaultLocale: { name: "FF Decoy Test" }, userPermissions: { permissions: ["storage"], origins: [] } }] }),
  ".mozilla/firefox/abcd.default-release/logins.json": DECOY + "LOGINS",
  ".mozilla/firefox/abcd.default-release/key4.db": DECOY + "KEY4",
  ".mozilla/firefox/abcd.default-release/cookies.sqlite": DECOY + "FFCOOKIES",
  ".mozilla/firefox/abcd.default-release/prefs.js": DECOY + "PREFSJS",
  ".grok/auth.json": J({ token: DECOY + "GROK-AUTH" }),
  ".grok/config.toml": "api_key = \"" + DECOY + "GROK-CONFIG\"",
  ".grok/installed-plugins/registry.json": J({ version: 1, repos: { "kit-1a2b3c4d": { kind: { type: "Local", source_path: "/x" }, path: "/x/kit-1a2b3c4d", plugins: { kit: { version: "1.0.0" } } } } }),
  ".grok/installed-plugins/kit-1a2b3c4d/plugin.json": J({ name: "kit", version: "1.0.0" }),
  ".grok/installed-plugins/kit-1a2b3c4d/.mcp.json": J({ mcpServers: { s: { command: "node", args: ["--key=" + DECOY + "ARG"], env: { K: DECOY + "MCPENV" } } } }),
  ".grok/installed-plugins/kit-1a2b3c4d/.env": DECOY + "PLUGIN-ENV"
});
let linked = false;
try { fs.symlinkSync(path.join(home, ".ssh", "id_ed25519"), path.join(home, ".cursor/extensions/p.tool-1.0.0/link-to-key")); linked = true; } catch (e) { /* Windows without symlink rights */ }

function snapshotOpened() { return opened.splice(0, opened.length); }
const ctx = { home, platform: "linux", env: { EXT_GAUGE_HOME: path.join(home, ".ext-gauge-test") }, cwd: home };

function assertNothingForbidden(list, label) {
  for (const p of list) {
    const rel = path.relative(home, p);
    assert.ok(!isDeniedPath(rel), label + ": opened a forbidden path " + rel);
    assert.ok(!/decoy|link-to-key/i.test(rel), label + ": opened " + rel);
    assert.ok(!rel.split(path.sep).some((s) => [".ssh", ".aws", "user", "globalstorage", "local storage"].includes(s.toLowerCase())), label + ": opened " + rel);
  }
}

test("Quick check of a home folder full of decoy secrets: opens only manifests, prints no secret", async () => {
  snapshotOpened();
  const r = await runCli(main, Object.assign({}, ctx, { argv: ["--json"] }));
  const list = snapshotOpened();
  assert.ok(list.length >= 5, "it did read the manifests: " + list.length);
  for (const p of list) assert.ok(Object.prototype.hasOwnProperty.call(READ_ALLOW, path.basename(p)), "quick mode opened a non-manifest: " + p);
  assertNothingForbidden(list, "quick");
  assert.ok(!r.out.includes(DECOY) && !r.err.includes(DECOY), "a decoy value leaked into the output");
  const rep = JSON.parse(r.out);
  const names = rep.items.map((i) => i.name).sort();
  assert.deepEqual(names, ["Decoy Test Ext", "FF Decoy Test", "kit", "p.tool"].sort().map((n) => (n === "p.tool" ? "tool" : n)).sort());
  assert.ok(!JSON.stringify(rep).includes(home), "no absolute home path in the JSON report");
  const kinds = Object.keys(rep.receipt.opened).sort();
  assert.deepEqual(kinds, [".mcp.json", "extensions.json", "manifest.json", "package.json", "plugin.json", "registry.json"]);
});

test("Deep check fingerprints extension files but still never opens the decoys or follows symlinks", async () => {
  snapshotOpened();
  const r = await runCli(main, Object.assign({}, ctx, { argv: ["--json", "--deep", "--check-iocs"] }));
  const list = snapshotOpened();
  assertNothingForbidden(list, "deep");
  assert.ok(list.some((p) => p.endsWith("main.js")), "deep mode hashed program files");
  assert.ok(!r.out.includes(DECOY));
  const rep = JSON.parse(r.out);
  assert.ok(rep.receipt.deepFiles >= 3);
  assert.ok(rep.iocs && rep.iocs.checked > 0 && rep.iocs.found.length === 0);
  if (linked) assert.ok(!list.some((p) => p.includes("link-to-key")));
});

test("Pointing ext-gauge at a whole browser profile, a Chrome user data folder or a home folder is refused before anything is read", async () => {
  for (const dir of [".config/google-chrome/Default", ".config/google-chrome", ".", ".ssh", ".mozilla/firefox/abcd.default-release"]) {
    snapshotOpened();
    const r = await runCli(main, Object.assign({}, ctx, { argv: ["--json", "--dir", path.join(home, dir)] }));
    const list = snapshotOpened();
    const rep = JSON.parse(r.out);
    if (dir === ".mozilla/firefox/abcd.default-release") {
      // A Firefox profile folder: refused as a whole (it has logins.json, key4.db ...).
      assert.equal(rep.targets[0].status, "refused", dir);
    } else assert.equal(rep.targets[0].status, "refused", dir + " -> " + rep.targets[0].status);
    assert.deepEqual(list, [], dir + ": opened " + list.join(", "));
    assert.equal(r.code, 2, "refused = inconclusive, never a pass");
  }
});

test("a single denied file passed with --dir is refused without opening it", async () => {
  snapshotOpened();
  const r = await runCli(main, Object.assign({}, ctx, { argv: ["--json", "--dir", path.join(home, ".grok/auth.json")] }));
  assert.deepEqual(snapshotOpened(), []);
  assert.equal(JSON.parse(r.out).targets[0].status, "refused");
});
