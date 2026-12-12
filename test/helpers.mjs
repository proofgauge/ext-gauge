// Shared test helpers (no dependencies).
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function tmpDir(name) { return mkdtempSync(path.join(os.tmpdir(), "ext-gauge-" + (name || "t") + "-")); }

export function writeTree(base, entries) {
  for (const rel of Object.keys(entries)) {
    const p = path.join(base, ...rel.split("/"));
    mkdirSync(path.dirname(p), { recursive: true });
    const v = entries[rel];
    writeFileSync(p, typeof v === "string" ? v : (v instanceof Uint8Array ? v : JSON.stringify(v)));
  }
}

export const J = (v) => JSON.stringify(v);

/** Run the CLI in-process and capture output. */
export async function runCli(main, ctx) {
  let out = "", err = "";
  const code = await main(Object.assign({ env: {}, cwd: process.cwd(), home: os.tmpdir(), platform: process.platform, argv: [] }, ctx, { stdout: (s) => { out += s; }, stderr: (s) => { err += s; } }));
  return { code, out, err };
}
