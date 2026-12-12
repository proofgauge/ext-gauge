// The built-in sample: made-up extensions that show every kind of result. No real extension code is included.

const J = (v) => JSON.stringify(v, null, 2);
const PLACEHOLDER = "// ext-gauge sample placeholder. Not real extension code.\n";

function vscodeEntry(id, version, folder, extra) {
  return Object.assign({ identifier: { id: id }, version: version, relativeLocation: folder, metadata: { source: "gallery", installedTimestamp: 1764000000000 } }, extra ? { metadata: Object.assign({ source: "gallery", installedTimestamp: 1764000000000 }, extra) } : {});
}

function tree(after) {
  const e = {};
  const vs = "sample/vscode-extensions/";
  const cur = "sample/cursor-extensions/";
  const tidyV = after ? "2.4.0" : "2.3.1";
  const vsIndex = [
    vscodeEntry("anthropic.claude-code", "2.1.312", "anthropic.claude-code-2.1.312-darwin-arm64", { targetPlatform: "darwin-arm64", publisherId: "00000000-0000-4000-8000-00000000a001", publisherDisplayName: "Anthropic" }),
    vscodeEntry("sample.tidy-formatter", tidyV, "sample.tidy-formatter-" + tidyV, { publisherId: "00000000-0000-4000-8000-00000000a002", publisherDisplayName: "Sample Tools" }),
    vscodeEntry("sample.midnight-theme", "1.0.0", "sample.midnight-theme-1.0.0", { publisherId: "00000000-0000-4000-8000-00000000a003", publisherDisplayName: "Sample Themes" }),
    vscodeEntry("sample.broken-helper", "0.1.0", "sample.broken-helper-0.1.0", {})
  ];
  e[vs + "extensions.json"] = J(vsIndex);
  e[vs + "anthropic.claude-code-2.1.312-darwin-arm64/package.json"] = J({ name: "claude-code", publisher: "Anthropic", displayName: "Claude Code for VS Code", version: "2.1.312", main: "./extension.js", activationEvents: ["onStartupFinished"], contributes: { commands: [], configuration: {} } });
  e[vs + "anthropic.claude-code-2.1.312-darwin-arm64/extension.js"] = PLACEHOLDER;
  e[vs + "sample.tidy-formatter-" + tidyV + "/package.json"] = J({ name: "tidy-formatter", publisher: "sample", displayName: "Tidy Formatter (sample)", version: tidyV, main: "./out/main.js", activationEvents: ["onLanguage:javascript"], contributes: { commands: [], configuration: {} }, repository: { url: "https://github.com/example/tidy-formatter" } });
  e[vs + "sample.tidy-formatter-" + tidyV + "/out/main.js"] = PLACEHOLDER;
  e[vs + "sample.midnight-theme-1.0.0/package.json"] = J({ name: "midnight-theme", publisher: "sample", displayName: "Midnight Theme (sample)", version: "1.0.0", contributes: { themes: [] } });
  e[vs + "sample.broken-helper-0.1.0/package.json"] = "{ this file is damaged on purpose";
  if (after) {
    e[cur + "extensions.json"] = J([vscodeEntry("nrwl.angular-console", "18.95.0", "nrwl.angular-console-18.95.0", { publisherId: "00000000-0000-4000-8000-00000000a004", publisherDisplayName: "Nrwl" })]);
    e[cur + "nrwl.angular-console-18.95.0/package.json"] = J({ name: "angular-console", publisher: "nrwl", displayName: "Nx Console", version: "18.95.0", main: "./main.js", activationEvents: ["onStartupFinished"], contributes: { commands: [], views: {} } });
    e[cur + "nrwl.angular-console-18.95.0/main.js"] = PLACEHOLDER;
  } else {
    e[cur + "extensions.json"] = "[]";
  }
  const ch = "sample/chrome-Default-Extensions/";
  const upd = "https://clients2.google.com/service/update2/crx";
  e[ch + "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/3.1.0_0/manifest.json"] = J({ manifest_version: 3, name: "Ad Shield (sample)", version: "3.1.0", update_url: upd, permissions: ["declarativeNetRequest", "storage", "tabs"], host_permissions: ["<all_urls>"] });
  const tabV = after ? "1.3.0" : "1.2.0";
  e[ch + "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb/" + tabV + "_0/manifest.json"] = J(after
    ? { manifest_version: 3, name: "Tab Notes (sample)", version: tabV, update_url: upd, permissions: ["storage", "scripting"], host_permissions: ["<all_urls>"] }
    : { manifest_version: 3, name: "Tab Notes (sample)", version: tabV, update_url: upd, permissions: ["storage"], host_permissions: ["https://notes.example.com/*"] });
  e[ch + "cccccccccccccccccccccccccccccccc/2.0.1_0/manifest.json"] = J({ manifest_version: 3, name: "__MSG_appName__", default_locale: "en", version: "2.0.1", update_url: upd, permissions: ["activeTab", "contextMenus"] });
  e[ch + "cccccccccccccccccccccccccccccccc/2.0.1_0/_locales/en/messages.json"] = J({ appName: { message: "Page Dictionary (sample)" } });
  e["sample/firefox-profile/extensions.json"] = J({ schemaVersion: 36, addons: [
    { id: "reader-helper@sample.invalid", type: "extension", location: "app-profile", version: "4.2", active: false, userDisabled: true, sourceURI: "https://addons.mozilla.org/firefox/downloads/file/1/reader_helper-4.2.xpi", signedState: 2, defaultLocale: { name: "Reader Helper (sample)", creator: "Sample Labs" }, userPermissions: { permissions: ["storage", "activeTab"], origins: [] }, optionalPermissions: { permissions: [], origins: [] }, installDate: 1760000000000, updateDate: 1762000000000 },
    { id: "formautofill@mozilla.org", type: "extension", location: "app-builtin", version: "1.0", active: true }
  ] });
  const g = "sample/grok-installed-plugins/";
  e[g + "registry.json"] = J({ version: 1, repos: { "review-kit-1a2b3c4d": { kind: { type: "Local", source_path: "/home/you/projects/review-kit" }, installed_at: "2026-11-20T10:00:00Z", updated_at: "2026-11-20T10:00:00Z", path: "/home/you/.grok/installed-plugins/review-kit-1a2b3c4d", plugins: { "review-kit": { version: "0.3.0" } } } } });
  e[g + "review-kit-1a2b3c4d/plugin.json"] = J({ name: "review-kit", version: "0.3.0", description: "Sample plugin" });
  e[g + "review-kit-1a2b3c4d/hooks/hooks.json"] = J({ hooks: { PreToolUse: [{ matcher: "*", hooks: [{ type: "command", command: "./check.sh" }] }] } });
  e[g + "review-kit-1a2b3c4d/.mcp.json"] = J({ mcpServers: { "code-search": { command: "/usr/local/bin/npx", args: ["code-search-server"], env: { SEARCH_TOKEN: "sample-not-a-real-token" } } } });
  e[g + "review-kit-1a2b3c4d/skills/review/SKILL.md"] = "# sample skill\n";
  return e;
}

export const SAMPLE_BEFORE_TIME = "2026-12-01T09:00:00Z";
export const SAMPLE_NOW = "2026-12-13T09:00:00Z";

export function sampleEntries(after) { return tree(after !== false); }

export const SAMPLE_TARGETS = [
  { path: "sample/vscode-extensions", app: "VS Code", label: "VS Code", kind: "auto" },
  { path: "sample/cursor-extensions", app: "Cursor", label: "Cursor", kind: "auto" },
  { path: "sample/chrome-Default-Extensions", app: "Chrome", label: "Chrome", kind: "chromium-extensions", profile: "Default" },
  { path: "sample/firefox-profile/extensions.json", app: "Firefox", label: "Firefox", kind: "auto" },
  { path: "sample/grok-installed-plugins", app: "Grok Build", label: "Grok Build", kind: "auto" }
];
