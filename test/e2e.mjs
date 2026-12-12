#!/usr/bin/env node
// Real-browser test of ext-gauge.html over file:// using the Chrome DevTools Protocol (no npm packages).
// Usage: node test/e2e.mjs [--require]   (CHROME_PATH=/path/to/chrome to choose the browser)
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requireChrome = process.argv.includes("--require");

function findChrome() {
  const c = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"];
  return c.find((p) => p && existsSync(p)) || null;
}

const results = [];
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail: detail || "" }); console.log((ok ? "ok   " : "FAIL ") + name + (detail ? "  — " + detail : "")); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function write(base, rel, text) { const p = path.join(base, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text); }

function makeFixtures(dir) {
  const ext = path.join(dir, "extensions");
  write(ext, "extensions.json", JSON.stringify([{ identifier: { id: "sample.e2e-helper" }, version: "1.0.0", relativeLocation: "sample.e2e-helper-1.0.0", metadata: { source: "gallery" } }]));
  write(ext, "sample.e2e-helper-1.0.0/package.json", JSON.stringify({ name: "e2e-helper", publisher: "sample", displayName: "E2E Helper", version: "1.0.0", main: "./main.js", contributes: { commands: [] } }));
  write(ext, "sample.e2e-helper-1.0.0/main.js", "// placeholder\n");
  write(ext, "sample.e2e-helper-1.0.0/settings.json", "{\"apiKey\":\"DECOY-SECRET-SETTINGS\"}");
  write(ext, "sample.e2e-helper-1.0.0/.env", "TOKEN=DECOY-SECRET-ENV");
  const prof = path.join(dir, "Default");
  write(prof, "Cookies", "DECOY-SECRET-COOKIES");
  write(prof, "Preferences", "{\"account_info\":\"DECOY-SECRET-PREFS\"}");
  write(prof, "Login Data", "DECOY-SECRET-LOGIN");
  write(prof, "Extensions/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/1.0_0/manifest.json", JSON.stringify({ manifest_version: 3, name: "X", version: "1.0" }));
  const ff = path.join(dir, "ffprofile");
  write(ff, "extensions.json", JSON.stringify({ schemaVersion: 36, addons: [{ id: "e2e@sample.invalid", type: "extension", location: "app-profile", version: "2.0", active: true, sourceURI: "https://addons.mozilla.org/x.xpi", signedState: 2, defaultLocale: { name: "E2E Firefox Add-on" }, userPermissions: { permissions: ["storage"], origins: ["<all_urls>"] } }] }));
  return { ext, prof, ffdb: path.join(ff, "extensions.json") };
}

class Cdp {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.listeners = []; }
  open() { return new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; this.ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && this.pending.has(d.id)) { const p = this.pending.get(d.id); this.pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } else for (const l of this.listeners) l(d); }; }); }
  send(method, params) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params: params || {} })); return new Promise((res, rej) => this.pending.set(id, { res, rej })); }
  on(fn) { this.listeners.push(fn); }
}

async function main() {
  const chrome = findChrome();
  if (!chrome || typeof WebSocket === "undefined") {
    console.log("e2e skipped: " + (!chrome ? "no Chrome/Chromium found (set CHROME_PATH)" : "this Node has no WebSocket (use Node 22+)"));
    process.exit(requireChrome ? 1 : 0);
  }
  const tmp = mkdtempSync(path.join(os.tmpdir(), "ext-gauge-e2e-"));
  const fx = makeFixtures(path.join(tmp, "fixtures"));
  const dl = path.join(tmp, "downloads"); mkdirSync(dl);
  const udd = path.join(tmp, "profile");
  const proc = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + udd, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--lang=en-US", "--no-sandbox", "about:blank"], { stdio: "ignore" });
  let port = null;
  for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(path.join(udd, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch (e) { /* wait */ } }
  if (!port) throw new Error("Chrome did not start");
  const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  const page = list.find((t) => t.type === "page");
  const cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.open();
  const requests = [], problems = [];
  cdp.on((d) => {
    if (d.method === "Network.requestWillBeSent") requests.push(d.params.request.url);
    if (d.method === "Runtime.exceptionThrown") problems.push("exception: " + JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text));
    if (d.method === "Log.entryAdded" && (d.params.entry.level === "error")) problems.push("log: " + d.params.entry.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") problems.push("console: " + JSON.stringify(d.params.args.map((a) => a.value)));
  });
  await cdp.send("Network.enable"); await cdp.send("Runtime.enable"); await cdp.send("Log.enable"); await cdp.send("Page.enable"); await cdp.send("DOM.enable");
  await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dl }).catch(() => cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dl }));
  const url = pathToFileURL(path.join(root, "ext-gauge.html")).href;
  await cdp.send("Page.navigate", { url });
  async function ev(expr) { const r = await cdp.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(expr + ": " + JSON.stringify(r.exceptionDetails)); return r.result.value; }
  async function waitFor(expr, ms) { const end = Date.now() + (ms || 8000); for (;;) { try { const v = await ev(expr); if (v) return v; } catch (e) { /* not yet */ } if (Date.now() > end) return null; await sleep(100); } }
  async function setFiles(selector, files) {
    const doc = await cdp.send("DOM.getDocument", { depth: 0 });
    const q = await cdp.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector });
    await cdp.send("DOM.setFileInputFiles", { nodeId: q.nodeId, files });
  }
  const loaded = await waitFor("document.readyState === 'complete' && document.querySelector('#try-sample').textContent.length > 0");
  check("page loads", loaded, loaded ? "" : problems.join(" | "));
  if (!loaded) { console.log(await ev("location.href + ' | ' + document.readyState + ' | ' + document.title + ' | ' + typeof ExtGaugeCore + ' | ' + (document.querySelector('#try-sample')||{}).outerHTML").catch((e) => String(e))); proc.kill(); process.exit(1); }
  // Spy on every file read the page does (installed by the test, not part of the page).
  await ev("window.__reads = []; (function(){ var t = Blob.prototype.text, a = Blob.prototype.arrayBuffer; Blob.prototype.text = function(){ window.__reads.push(this.name || '(blob)'); return t.call(this); }; Blob.prototype.arrayBuffer = function(){ window.__reads.push(this.name || '(blob)'); return a.call(this); }; })(); true");
  check("English by default", (await ev("document.documentElement.lang")) === "en" && /Try sample/.test(await ev("document.querySelector('#try-sample').textContent")));
  check("exactly one disclaimer section in the page", (await ev("document.querySelectorAll('#disclaimer-section').length")) === 1 && /API keys/.test(await ev("document.querySelector('#disclaimer-text').textContent")));
  // Try sample
  await ev("document.querySelector('#try-sample').click(); true");
  const verdict = await waitFor("(document.querySelector('#verdict .label') || {}).textContent");
  check("Try sample shows a verdict", verdict === "KNOWN MALICIOUS", verdict);
  check("sample shows all 5 kinds", (await ev("document.querySelectorAll('#report .item').length")) >= 9 && (await ev("['b-known','b-notable','b-broad','b-unreadable'].every(function(c){return document.querySelector('#report .'+c)})")));
  check("sample shows the receipt", /Files opened: \d+/.test(await ev("document.querySelector('#receipt').textContent")));
  check("sample banner", /made-up/.test(await ev("document.querySelector('#report .banner').textContent")));
  // JA/EN toggle
  await ev("document.querySelector('#lang-toggle').click(); true");
  check("JA toggle: page language", (await ev("document.documentElement.lang")) === "ja");
  check("JA toggle: verdict translated", (await ev("document.querySelector('#verdict .label').textContent")) === "既知の悪性あり");
  check("JA toggle: disclaimer translated", /責任を負いません/.test(await ev("document.querySelector('#disclaimer-text').textContent")));
  check("JA toggle: buttons translated", /サンプル/.test(await ev("document.querySelector('#try-sample').textContent")));
  await ev("document.querySelector('#lang-toggle').click(); true");
  check("EN toggle back", (await ev("document.querySelector('#verdict .label').textContent")) === "KNOWN MALICIOUS");
  // Download the static report
  await ev("document.querySelector('#save-html').click(); true");
  let saved = null;
  for (let i = 0; i < 50 && !saved; i++) { await sleep(100); saved = readdirSync(dl).find((n) => /^ext-gauge-report-.*\.html$/.test(n)); }
  const savedHtml = saved ? readFileSync(path.join(dl, saved), "utf8") : "";
  check("Save report (HTML) downloads a static file", saved && /<!doctype html>/i.test(savedHtml) && !/<script/i.test(savedHtml), saved || "no file");
  await ev("document.querySelector('#save-snapshot').click(); true");
  let snap = null;
  for (let i = 0; i < 50 && !snap; i++) { await sleep(100); snap = readdirSync(dl).find((n) => /^ext-gauge-snapshot-.*\.json$/.test(n)); }
  check("Save snapshot downloads a snapshot", snap && JSON.parse(readFileSync(path.join(dl, snap), "utf8")).schema === "ext-gauge/snapshot@1");
  // Folder picker with a real folder
  await ev("document.querySelector('#clear').click(); window.__reads.length = 0; true");
  await setFiles("#dir-input", [fx.ext]);
  const v2 = await waitFor("!document.querySelector('#results').hidden && (document.querySelector('#verdict .label') || {}).textContent");
  check("folder picker: real folder checked", v2 === "PASS", v2);
  check("folder picker: extension listed", /E2E Helper/.test(await ev("document.querySelector('#report').textContent")));
  const reads1 = await ev("window.__reads.slice()");
  check("folder picker: only allow-listed files read", reads1.length > 0 && reads1.every((n) => n === "package.json" || n === "extensions.json"), JSON.stringify(reads1));
  check("folder picker: decoy settings.json / .env never read", !reads1.includes("settings.json") && !reads1.includes(".env"));
  // Profile refusal guard
  await ev("document.querySelector('#clear').click(); window.__reads.length = 0; true");
  await setFiles("#dir-input", [fx.prof]);
  const st = await waitFor("(document.querySelector('#status.err') || {}).textContent");
  check("profile refusal: whole profile refused", st && /Nothing was read/.test(st), st);
  check("profile refusal: zero files read", (await ev("window.__reads.length")) === 0, JSON.stringify(await ev("window.__reads")));
  check("profile refusal: no results shown", await ev("document.querySelector('#results').hidden"));
  // Firefox extensions.json file
  await ev("document.querySelector('#clear').click(); window.__reads.length = 0; true");
  await setFiles("#file-input", [fx.ffdb]);
  const v3 = await waitFor("!document.querySelector('#results').hidden && (document.querySelector('#verdict .label') || {}).textContent");
  check("file picker: Firefox extensions.json checked", /E2E Firefox Add-on/.test(await ev("document.querySelector('#report').textContent")), v3);
  // Compare with the snapshot saved earlier (sample snapshot vs Firefox: shows changes)
  if (snap) {
    await setFiles("#snap-input", [path.join(dl, snap)]);
    const ch = await waitFor("/Changes since the snapshot/.test(document.querySelector('#report').textContent)");
    check("compare with saved snapshot", !!ch);
  }
  await sleep(300);
  const bad = requests.filter((u) => !/^(file|blob|data):/.test(u));
  check("no network requests (only file:/blob:/data:)", bad.length === 0, bad.length ? bad.join(", ") : requests.length + " local requests");
  check("no console errors, CSP violations or exceptions", problems.length === 0, problems.join(" | "));
  cdp.ws.close();
  proc.kill();
  await sleep(300);
  try { rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  const failed = results.filter((r) => !r.ok);
  console.log("\ne2e: " + (results.length - failed.length) + "/" + results.length + " passed (" + path.basename(chrome) + ")");
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
