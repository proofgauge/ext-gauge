// Node.js file access with the same shape as memoryFs. Never follows symbolic links; only lists and reads
// what the core asks for (and the core only asks through guardFs, which enforces the allow/deny lists).
import { promises as fsp } from "node:fs";
import path from "node:path";

const MAX_TEXT = 20 * 1024 * 1024;

export function nodeFs(options) {
  const withSizes = !!(options && options.sizes);
  const spy = options && options.spy;
  function j(p, n) { return path.join(p, n); }
  return {
    async list(p) {
      let st;
      try { st = await fsp.lstat(p); } catch (e) { return null; }
      if (!st.isDirectory()) return null;
      let ents;
      try { ents = await fsp.readdir(p, { withFileTypes: true }); } catch (e) { return null; }
      const out = [];
      for (const e of ents) {
        if (e.isSymbolicLink()) continue;
        if (e.isDirectory()) out.push({ name: e.name, type: "dir" });
        else if (e.isFile()) {
          let size;
          if (withSizes) { try { size = (await fsp.lstat(j(p, e.name))).size; } catch (err) { size = -1; } }
          out.push(size === undefined ? { name: e.name, type: "file" } : { name: e.name, type: "file", size: size });
        }
      }
      out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      return out;
    },
    async stat(p) {
      try {
        const st = await fsp.lstat(p);
        if (st.isDirectory()) return { type: "dir" };
        if (st.isFile()) return { type: "file", size: st.size };
        return null;
      } catch (e) { return null; }
    },
    async readText(p) {
      const st = await fsp.lstat(p);
      if (!st.isFile()) throw new Error("not a regular file");
      if (st.size > MAX_TEXT) throw new Error("file too large");
      if (spy) spy(p);
      return fsp.readFile(p, "utf8");
    },
    async readBytes(p) {
      const st = await fsp.lstat(p);
      if (!st.isFile()) throw new Error("not a regular file");
      if (spy) spy(p);
      return new Uint8Array(await fsp.readFile(p));
    }
  };
}

/** Does anything exist at this path? Uses lstat only: the file is never opened. */
export async function existsNoOpen(p) {
  try { await fsp.lstat(p); return true; } catch (e) { return false; }
}
