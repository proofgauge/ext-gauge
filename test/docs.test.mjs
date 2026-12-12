import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DISCLAIMER } from "../src/core/i18n.js";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("README.md and README.ja.md each have exactly one disclaimer section, matching the tool word for word", () => {
  const en = read("README.md"), ja = read("README.ja.md");
  assert.equal((en.match(/^## Disclaimer$/gm) || []).length, 1);
  assert.equal((ja.match(/^## 免責事項$/gm) || []).length, 1);
  assert.ok(en.includes(DISCLAIMER.en));
  assert.ok(ja.includes(DISCLAIMER.ja));
  assert.equal(en.split(DISCLAIMER.en).length, 2, "the English disclaimer appears once");
  for (const f of ["README.md", "README.ja.md"]) {
    const s = read(f);
    assert.ok(s.includes("https://proofgauge.github.io/") && s.includes("https://x.com/proofgauge"), f + " links proofgauge");
    assert.match(s, /Grok Bot/);
  }
});

test("beginner guides: no git or terminal needed, a 3-step start, and they point to the one disclaimer instead of repeating it", () => {
  for (const f of ["docs/beginner-en.md", "docs/beginner-ja.md"]) {
    const s = read(f);
    assert.ok(!/\bgit (clone|pull|checkout)\b/.test(s), f);
    assert.ok(s.includes("ext-gauge.html"));
    assert.ok(s.includes("Download ZIP"));
    assert.ok(!s.includes(DISCLAIMER.en.slice(0, 40)) && !s.includes(DISCLAIMER.ja.slice(0, 20)), f + " must not copy the disclaimer");
    assert.equal((s.match(/^## (Step|ステップ)[ 0-9１-９]/gm) || []).length, 3, f + " has 3 steps");
  }
});

test("MIT license, no runtime or dev dependencies", () => {
  assert.match(read("LICENSE"), /^MIT License/);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.license, "MIT");
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.private, true);
});
