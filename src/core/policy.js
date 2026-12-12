// What ext-gauge may open. Every read in the CLI and in the HTML app goes through guardFs().
import { baseName, pathSegments } from "./util.js";

/** File names whose contents ext-gauge reads in normal (Quick) mode. Nothing else is opened. */
export const READ_ALLOW = {
  "package.json": "package.json",
  "package.nls.json": "package.nls.json",
  "extensions.json": "extensions.json",
  ".obsolete": ".obsolete",
  "manifest.json": "manifest.json",
  "messages.json": "_locales messages.json",
  "registry.json": "registry.json",
  "plugin.json": "plugin.json",
  ".mcp.json": ".mcp.json",
  "hooks.json": "hooks.json",
  ".lsp.json": ".lsp.json"
};

/** Never opened, not even in Deep mode, whatever folder they are in. Compared case-insensitively. */
export const READ_DENY_NAMES = [
  "cookies", "cookies-journal", "login data", "login data-journal", "login data for account", "web data", "history", "history-journal",
  "preferences", "secure preferences", "local state", "bookmarks", "top sites", "visited links", "shortcuts", "network action predictor",
  "current session", "current tabs", "last session", "last tabs", "favicons", "trust tokens", "sync data",
  "logins.json", "logins-backup.json", "key3.db", "key4.db", "cert9.db", "cookies.sqlite", "places.sqlite", "formhistory.sqlite",
  "permissions.sqlite", "webappsstore.sqlite", "sessionstore.jsonlz4", "prefs.js", "user.js", "signedinuser.json",
  "auth.json", "mcp_credentials.json", "credentials.json", ".credentials.json", "config.toml", "settings.json", "state.vscdb",
  "storage.json", ".env", ".npmrc", ".netrc", ".git-credentials", "hosts.yml", "authorized_keys", "known_hosts",
  "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519"
];
const DENY_SET = new Set(READ_DENY_NAMES);
/** Folders never entered (any depth). */
export const READ_DENY_DIRS = [".ssh", ".aws", ".gnupg", ".kube", ".docker", "local storage", "session storage", "indexeddb", "sync data", "network", "safe browsing", "service worker"];
const DENY_DIR_SET = new Set(READ_DENY_DIRS);

/** Names that show a folder is a whole browser profile or home folder (not just its Extensions folder). */
export const PROFILE_MARKERS = ["cookies", "login data", "history", "preferences", "secure preferences", "local state", "web data",
  "logins.json", "key4.db", "cookies.sqlite", "places.sqlite", "prefs.js", "auth.json", "authorized_keys", "id_rsa", "id_ed25519"];
const PROFILE_SET = new Set(PROFILE_MARKERS);

export function isDeniedPath(p) {
  const segs = pathSegments(p).map((s) => s.toLowerCase());
  if (!segs.length) return false;
  const name = segs[segs.length - 1];
  if (DENY_SET.has(name)) return true;
  if (/\.(sqlite|sqlite-wal|sqlite-shm|db|ldb|log|pem|key|p12|pfx|kdbx)$/.test(name)) return true;
  if (/^\.env(\.|$)/.test(name)) return true;
  for (let i = 0; i < segs.length - 1; i++) if (DENY_DIR_SET.has(segs[i])) return true;
  return false;
}

/**
 * Look at file/folder names only (never contents). Returns the marker names found, so the caller
 * can refuse a whole browser profile, home folder or .ssh folder before anything is read.
 */
export function detectProfileRoot(relativePaths) {
  const found = new Set();
  for (const p of relativePaths) {
    const segs = pathSegments(p).map((s) => s.toLowerCase());
    for (const s of segs) {
      if (PROFILE_SET.has(s)) found.add(s);
      if (s === ".ssh" || s === ".aws" || s === ".gnupg") found.add(s);
    }
  }
  return Array.from(found).sort();
}

export function newReceipt() {
  return { opened: {}, deepFiles: 0, deepBytes: 0, refused: 0, skippedOverCap: 0, listedFolders: 0, statted: 0 };
}

/** Count a file the user chose on purpose (their own snapshot or advisory list), so the receipt stays complete. */
export function countOwnFile(receipt, kind) {
  receipt.opened[kind] = (receipt.opened[kind] || 0) + 1;
}

/**
 * Wraps a raw file access object ({list, readText, readBytes, stat}) so that:
 * - readText only opens names in READ_ALLOW,
 * - readBytes only works in Deep mode,
 * - anything in the deny lists is refused before the raw function is called,
 * - every open is counted in the receipt (file kinds and counts are shown to the user).
 */
export function guardFs(raw, options) {
  const opts = options || {};
  const receipt = opts.receipt || newReceipt();
  const deep = !!opts.deep;
  const perFileCap = opts.perFileCap || 50 * 1024 * 1024;
  const seen = new Set();
  function refuse(p) { receipt.refused++; const e = new Error("ext-gauge refused to open " + baseName(p)); e.code = "EXTGAUGE_REFUSED"; throw e; }
  return {
    receipt,
    deep,
    async list(p) { receipt.listedFolders++; if (pathSegments(p).some((s) => DENY_DIR_SET.has(s.toLowerCase()))) return null; return raw.list(p); },
    async stat(p) { receipt.statted++; return raw.stat(p); },
    async readText(p) {
      const name = baseName(p);
      if (isDeniedPath(p)) refuse(p);
      const kind = READ_ALLOW[name] || READ_ALLOW[name.toLowerCase()];
      if (!kind) refuse(p);
      const t = await raw.readText(p);
      if (!seen.has(p)) { seen.add(p); receipt.opened[kind] = (receipt.opened[kind] || 0) + 1; }
      return t;
    },
    async readBytes(p, size) {
      if (!deep) refuse(p);
      if (isDeniedPath(p)) refuse(p);
      if (typeof size === "number" && size > perFileCap) { receipt.skippedOverCap++; return null; }
      const b = await raw.readBytes(p);
      receipt.deepFiles++;
      receipt.deepBytes += b.length;
      return b;
    }
  };
}
