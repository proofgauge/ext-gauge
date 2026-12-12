// Where each app keeps its extensions, per operating system. Pure data: nothing here touches the disk.

/** VS Code-family folders in the home folder: "<home>/<dir>/extensions". Unknown ".<name>/extensions" folders are also discovered at run time. */
export const VSCODE_FAMILY_DIRS = [
  { dir: ".vscode", app: "VS Code" },
  { dir: ".vscode-insiders", app: "VS Code Insiders" },
  { dir: ".vscode-oss", app: "VSCodium" },
  { dir: ".vscode-server", app: "VS Code Server" },
  { dir: ".cursor", app: "Cursor" },
  { dir: ".windsurf", app: "Windsurf" },
  { dir: ".devin", app: "Devin Desktop (Windsurf)" },
  { dir: ".kiro", app: "Kiro" },
  { dir: ".trae", app: "Trae" },
  { dir: ".antigravity", app: "Antigravity" },
  { dir: ".positron", app: "Positron" }
];

/** App family used by advisories that are limited to one app's marketplace. */
export function appFamilyOf(app) {
  const a = String(app || "");
  if (/^Cursor/.test(a)) return "Cursor";
  if (/^VS Code/.test(a)) return "VS Code";
  if (/Windsurf|Devin/.test(a)) return "Windsurf";
  return a;
}

function chromiumRoots(platform, home, env) {
  const e = env || {};
  if (platform === "darwin") {
    const as = home + "/Library/Application Support/";
    return [
      ["Chrome", as + "Google/Chrome"], ["Chrome Beta", as + "Google/Chrome Beta"], ["Chrome Dev", as + "Google/Chrome Dev"], ["Chrome Canary", as + "Google/Chrome Canary"],
      ["Chromium", as + "Chromium"], ["Edge", as + "Microsoft Edge"], ["Edge Beta", as + "Microsoft Edge Beta"], ["Edge Dev", as + "Microsoft Edge Dev"], ["Edge Canary", as + "Microsoft Edge Canary"],
      ["Brave", as + "BraveSoftware/Brave-Browser"]
    ];
  }
  if (platform === "win32") {
    const la = e.LOCALAPPDATA || (home + "\\AppData\\Local");
    return [
      ["Chrome", la + "\\Google\\Chrome\\User Data"], ["Chrome Beta", la + "\\Google\\Chrome Beta\\User Data"], ["Chrome Dev", la + "\\Google\\Chrome Dev\\User Data"], ["Chrome Canary", la + "\\Google\\Chrome SxS\\User Data"],
      ["Chromium", la + "\\Chromium\\User Data"], ["Edge", la + "\\Microsoft\\Edge\\User Data"], ["Edge Beta", la + "\\Microsoft\\Edge Beta\\User Data"], ["Edge Dev", la + "\\Microsoft\\Edge Dev\\User Data"], ["Edge Canary", la + "\\Microsoft\\Edge SxS\\User Data"],
      ["Brave", la + "\\BraveSoftware\\Brave-Browser\\User Data"]
    ];
  }
  const cfg = e.CHROME_CONFIG_HOME || e.XDG_CONFIG_HOME || (home + "/.config");
  const xdg = e.XDG_CONFIG_HOME || (home + "/.config");
  return [
    ["Chrome", cfg + "/google-chrome"], ["Chrome Beta", cfg + "/google-chrome-beta"], ["Chrome Dev", cfg + "/google-chrome-unstable"], ["Chromium", cfg + "/chromium"],
    ["Chromium (snap)", home + "/snap/chromium/common/chromium"],
    ["Edge", xdg + "/microsoft-edge"], ["Edge Beta", xdg + "/microsoft-edge-beta"], ["Edge Dev", xdg + "/microsoft-edge-dev"],
    ["Brave", xdg + "/BraveSoftware/Brave-Browser"]
  ];
}

function firefoxRoots(platform, home, env) {
  const e = env || {};
  if (platform === "darwin") return [["Firefox", home + "/Library/Application Support/Firefox/Profiles"]];
  if (platform === "win32") return [["Firefox", (e.APPDATA || (home + "\\AppData\\Roaming")) + "\\Mozilla\\Firefox\\Profiles"]];
  return [["Firefox", home + "/.mozilla/firefox"], ["Firefox (snap)", home + "/snap/firefox/common/.mozilla/firefox"], ["Firefox (flatpak)", home + "/.var/app/org.mozilla.firefox/.mozilla/firefox"]];
}

/**
 * All default locations for one computer. kind:
 *  vscode-dir        an IDE "extensions" folder
 *  chromium-userdata a Chromium browser's user data folder (only its "<Profile>/Extensions" sub-folders are read)
 *  firefox-profiles  a folder of Firefox profiles (only "<profile>/extensions.json" is read)
 *  grok-plugins      Grok Build's installed-plugins folder
 */
export function defaultLocations(platform, home, env) {
  const e = env || {};
  const sep = platform === "win32" ? "\\" : "/";
  const out = [];
  for (const v of VSCODE_FAMILY_DIRS) out.push({ kind: "vscode-dir", app: v.app, path: home + sep + v.dir + sep + "extensions" });
  out.push({ kind: "vscode-dir", app: "VS Code (portable)", path: null, note: "portable: <VS Code folder>/data/extensions (use --dir)" });
  const grokHome = e.GROK_HOME || (home + sep + ".grok");
  out.push({ kind: "grok-plugins", app: "Grok Build", path: grokHome + sep + "installed-plugins" });
  for (const r of chromiumRoots(platform, home, e)) out.push({ kind: "chromium-userdata", app: r[0], path: r[1] });
  for (const r of firefoxRoots(platform, home, e)) out.push({ kind: "firefox-profiles", app: r[0], path: r[1] });
  return out.filter((x) => x.path);
}

/** Paths shown in the HTML app, with the exact folder (or file) to pick. "<Profile>" means Default, Profile 1, ... */
export function pickGuide(platform) {
  if (platform === "win32") return [
    { app: "VS Code", pick: "%USERPROFILE%\\.vscode\\extensions" },
    { app: "Cursor", pick: "%USERPROFILE%\\.cursor\\extensions" },
    { app: "Windsurf / Devin Desktop", pick: "%USERPROFILE%\\.windsurf\\extensions  /  %USERPROFILE%\\.devin\\extensions" },
    { app: "Chrome", pick: "%LOCALAPPDATA%\\Google\\Chrome\\User Data\\<Profile>\\Extensions" },
    { app: "Edge", pick: "%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\<Profile>\\Extensions" },
    { app: "Brave", pick: "%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\User Data\\<Profile>\\Extensions" },
    { app: "Firefox", pick: "%APPDATA%\\Mozilla\\Firefox\\Profiles\\<profile>\\extensions.json", file: true },
    { app: "Grok Build", pick: "%USERPROFILE%\\.grok\\installed-plugins" }
  ];
  if (platform === "darwin") return [
    { app: "VS Code", pick: "~/.vscode/extensions" },
    { app: "Cursor", pick: "~/.cursor/extensions" },
    { app: "Windsurf / Devin Desktop", pick: "~/.windsurf/extensions  /  ~/.devin/extensions" },
    { app: "Chrome", pick: "~/Library/Application Support/Google/Chrome/<Profile>/Extensions" },
    { app: "Edge", pick: "~/Library/Application Support/Microsoft Edge/<Profile>/Extensions" },
    { app: "Brave", pick: "~/Library/Application Support/BraveSoftware/Brave-Browser/<Profile>/Extensions" },
    { app: "Firefox", pick: "~/Library/Application Support/Firefox/Profiles/<profile>/extensions.json", file: true },
    { app: "Grok Build", pick: "~/.grok/installed-plugins" }
  ];
  return [
    { app: "VS Code", pick: "~/.vscode/extensions" },
    { app: "Cursor", pick: "~/.cursor/extensions" },
    { app: "Windsurf / Devin Desktop", pick: "~/.windsurf/extensions  /  ~/.devin/extensions" },
    { app: "Chrome", pick: "~/.config/google-chrome/<Profile>/Extensions" },
    { app: "Edge", pick: "~/.config/microsoft-edge/<Profile>/Extensions" },
    { app: "Brave", pick: "~/.config/BraveSoftware/Brave-Browser/<Profile>/Extensions" },
    { app: "Firefox", pick: "~/.mozilla/firefox/<profile>/extensions.json", file: true },
    { app: "Grok Build", pick: "~/.grok/installed-plugins" }
  ];
}

/** Chromium profile folder names worth looking into ("Default", "Profile 3", ...). Names only. */
export function isChromiumProfileName(name) {
  return name === "Default" || /^Profile \d+$/.test(name) || name === "Guest Profile";
}

/** Chromium extension IDs are 32 letters a-p. */
export function isChromiumExtensionId(name) {
  return /^[a-p]{32}$/.test(name);
}
