// In-memory file access with the same shape as the Node adapter. Used by the HTML app
// (files picked in the browser), the built-in sample and the tests.
import { pathSegments } from "./util.js";

/**
 * entries: { "relative/path/file.json": content } where content is a string, a Uint8Array,
 * or a browser File-like object ({ size, text(), arrayBuffer() }). Folders are implied by paths.
 */
export function memoryFs(entries) {
  const files = new Map();
  const dirs = new Map();
  dirs.set("", new Map());
  function norm(p) { return pathSegments(p).join("/"); }
  for (const key of Object.keys(entries)) {
    const segs = pathSegments(key);
    if (!segs.length) continue;
    let cur = "";
    for (let i = 0; i < segs.length - 1; i++) {
      const next = cur ? cur + "/" + segs[i] : segs[i];
      if (!dirs.has(next)) { dirs.set(next, new Map()); dirs.get(cur).set(segs[i], "dir"); }
      cur = next;
    }
    const full = segs.join("/");
    files.set(full, entries[key]);
    dirs.get(cur).set(segs[segs.length - 1], "file");
  }
  function sizeOf(v) {
    if (typeof v === "string") return new TextEncoder().encode(v).length;
    if (v && typeof v.length === "number" && v.BYTES_PER_ELEMENT === 1) return v.length;
    if (v && typeof v.size === "number") return v.size;
    return 0;
  }
  return {
    async list(p) {
      const d = dirs.get(norm(p));
      if (!d) return null;
      const base = norm(p);
      return Array.from(d.entries()).map(function (e) {
        const full = base ? base + "/" + e[0] : e[0];
        return e[1] === "dir" ? { name: e[0], type: "dir" } : { name: e[0], type: "file", size: sizeOf(files.get(full)) };
      }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
    async stat(p) {
      const n = norm(p);
      if (dirs.has(n)) return { type: "dir" };
      if (files.has(n)) return { type: "file", size: sizeOf(files.get(n)) };
      return null;
    },
    async readText(p) {
      const v = files.get(norm(p));
      if (v === undefined) throw new Error("not found");
      if (typeof v === "string") return v;
      if (v && typeof v.text === "function") return v.text();
      return new TextDecoder().decode(v);
    },
    async readBytes(p) {
      const v = files.get(norm(p));
      if (v === undefined) throw new Error("not found");
      if (typeof v === "string") return new TextEncoder().encode(v);
      if (v && typeof v.arrayBuffer === "function") return new Uint8Array(await v.arrayBuffer());
      return v;
    }
  };
}
