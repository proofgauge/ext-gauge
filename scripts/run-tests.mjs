#!/usr/bin/env node
// Runs every test/*.test.mjs with Node's built-in test runner (works the same on Windows, macOS and Linux).
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = readdirSync(path.join(root, "test")).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => path.join("test", f));
const r = spawnSync(process.execPath, ["--test"].concat(files), { cwd: root, stdio: "inherit" });
process.exit(r.status === null ? 1 : r.status);
