// Grok Build plugins: "~/.grok/installed-plugins/registry.json" and the plugin folders next to it.
// config.toml is never opened (it can hold MCP keys); so "enabled or not" is not known.
import { joinPath, parseJsonText, hostOfUrl, baseName, isPlainObject } from "./util.js";

async function readJson(fs, p) {
  const st = await fs.stat(p);
  if (!st || st.type !== "file") return { exists: false };
  const r = parseJsonText(await fs.readText(p));
  return r.ok ? { exists: true, ok: true, value: r.value } : { exists: true, ok: false, error: r.error };
}

function findStrings(obj, depth) {
  const out = [];
  if (depth > 4 || obj === null || obj === undefined) return out;
  if (typeof obj === "string") return [obj];
  if (Array.isArray(obj)) { for (const x of obj) out.push.apply(out, findStrings(x, depth + 1)); return out; }
  if (isPlainObject(obj)) for (const k of Object.keys(obj)) out.push.apply(out, findStrings(obj[k], depth + 1));
  return out;
}

/** Where a registry entry came from, without printing local paths. */
export function grokSourceOf(kind) {
  const type = isPlainObject(kind) && typeof kind.type === "string" ? kind.type : "unknown";
  const strs = findStrings(kind, 0);
  const url = strs.find((s) => /^(https?:\/\/|git@|ssh:\/\/)/.test(s)) || null;
  const sha = strs.find((s) => /^[0-9a-f]{40}$/i.test(s)) || null;
  let host = null;
  if (url) host = url.startsWith("git@") ? url.slice(4).split(":")[0].toLowerCase() : hostOfUrl(url);
  if (/^local$/i.test(type)) return { source: "local", host: null, pinned: null, type: type };
  if (url || /git/i.test(type)) return { source: "git", host: host, pinned: !!sha, type: type };
  return { source: type.toLowerCase(), host: host, pinned: sha ? true : null, type: type };
}

function mcpTarget(cfg) {
  if (!isPlainObject(cfg)) return "?";
  if (typeof cfg.url === "string") return hostOfUrl(cfg.url) || "url";
  if (typeof cfg.command === "string") return baseName(cfg.command) || "command";
  return "?";
}

async function componentCaps(fs, dir, pj) {
  const caps = [];
  const summary = { skills: 0, agents: false, commands: false, hooks: [], mcpServers: [], lsp: false };
  const entries = (await fs.list(dir)) || [];
  const names = new Set(entries.map((e) => e.name));
  if (names.has("skills")) {
    const sk = (await fs.list(joinPath(dir, "skills"))) || [];
    summary.skills = sk.filter((e) => e.type === "dir").length;
    if (summary.skills) caps.push({ id: "grok:skills:" + summary.skills, tier: 2 });
  }
  if (names.has("agents")) { summary.agents = true; caps.push({ id: "grok:agents", tier: 2 }); }
  if (names.has("commands")) { summary.commands = true; caps.push({ id: "grok:commands", tier: 2 }); }
  let hooksObj = pj && isPlainObject(pj.hooks) ? pj.hooks : null;
  if (!hooksObj && names.has("hooks")) {
    const h = await readJson(fs, joinPath(joinPath(dir, "hooks"), "hooks.json"));
    if (h.ok && isPlainObject(h.value)) hooksObj = isPlainObject(h.value.hooks) ? h.value.hooks : h.value;
  }
  if (hooksObj) for (const ev of Object.keys(hooksObj).sort()) { summary.hooks.push(ev); caps.push({ id: "grok:hook:" + ev, tier: 3 }); }
  let mcp = pj && isPlainObject(pj.mcpServers) ? pj.mcpServers : null;
  if (!mcp && names.has(".mcp.json")) {
    const m = await readJson(fs, joinPath(dir, ".mcp.json"));
    if (m.ok && isPlainObject(m.value)) mcp = isPlainObject(m.value.mcpServers) ? m.value.mcpServers : m.value;
  }
  if (mcp) for (const n of Object.keys(mcp).sort()) { const t = n + " (" + mcpTarget(mcp[n]) + ")"; summary.mcpServers.push(t); caps.push({ id: "grok:mcp:" + t, tier: 3 }); }
  if (names.has(".lsp.json")) { summary.lsp = true; caps.push({ id: "grok:lsp", tier: 2 }); }
  return { caps, summary };
}

/** Scan Grok Build's installed-plugins folder. */
export async function scanGrokPlugins(fs, dir, ctx) {
  const reg = await readJson(fs, joinPath(dir, "registry.json"));
  if (!reg.exists) return { items: [], notes: ["no-registry"], skipped: 0 };
  if (!reg.ok || !isPlainObject(reg.value) || !isPlainObject(reg.value.repos)) return { items: [{ surface: "grok", app: "Grok Build", key: "grok:registry", id: "registry.json", name: "registry.json", version: "", status: "unreadable", error: "registry.json: " + (reg.error || "unexpected format"), caps: [], location: "registry.json" }], notes: [], skipped: 0 };
  const items = [];
  for (const repoKey of Object.keys(reg.value.repos).sort()) {
    const repo = reg.value.repos[repoKey];
    if (!isPlainObject(repo)) continue;
    const src = grokSourceOf(repo.kind);
    const folder = typeof repo.path === "string" && baseName(repo.path) ? baseName(repo.path) : repoKey;
    const repoDir = joinPath(dir, folder);
    const plugins = isPlainObject(repo.plugins) ? repo.plugins : {};
    for (const name of Object.keys(plugins).sort()) {
      const cands = [repoDir, joinPath(repoDir, name), joinPath(joinPath(repoDir, "plugins"), name)];
      let pdir = null, pj = null;
      for (const c of cands) {
        const a = await readJson(fs, joinPath(c, "plugin.json"));
        const b = a.exists ? a : await readJson(fs, joinPath(joinPath(c, ".claude-plugin"), "plugin.json"));
        if (b.exists && b.ok && isPlainObject(b.value) && (!b.value.name || b.value.name === name || cands.length === 1)) { pdir = c; pj = b.value; break; }
      }
      if (!pdir) { const st = await fs.stat(repoDir); if (st && st.type === "dir") pdir = repoDir; }
      const comp = pdir ? await componentCaps(fs, pdir, pj) : { caps: [], summary: {} };
      const regVersion = isPlainObject(plugins[name]) && plugins[name].version ? String(plugins[name].version) : "";
      items.push({
        surface: "grok",
        app: "Grok Build",
        appFamily: "Grok Build",
        key: "grok:" + name,
        id: name,
        name: name,
        version: regVersion || (pj && pj.version ? String(pj.version) : ""),
        publisher: null,
        source: src.source,
        sourceHost: src.host,
        pinned: src.pinned,
        installedAt: typeof repo.installed_at === "string" ? repo.installed_at : null,
        updatedAt: typeof repo.updated_at === "string" ? repo.updated_at : null,
        location: (ctx.relPrefix ? ctx.relPrefix + "/" : "") + folder,
        dir: pdir,
        components: comp.summary,
        caps: comp.caps,
        optional: [],
        status: pdir ? "ok" : "unreadable",
        error: pdir ? undefined : "plugin folder missing"
      });
    }
  }
  return { items, notes: [], skipped: 0 };
}
