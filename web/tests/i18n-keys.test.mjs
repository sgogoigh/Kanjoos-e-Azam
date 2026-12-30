// (f) Every i18n key used in components still exists (or carries an inline fallback),
//     and the revamp dropped none of the keys that were in use before it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SRC, lineOf, read, rel, walk } from "./helpers.mjs";

const i18n = read("src/lib/i18n.tsx");
const block = /DEFAULT_UI_STRINGS[^=]*=\s*\{([\s\S]*?)\n\};/.exec(i18n);
const DEFAULTS = new Set([...(block ? block[1] : "").matchAll(/^\s*([a-z0-9_]+)\s*:/gm)].map((m) => m[1]));
const baseline = JSON.parse(read("tests/fixtures/i18n-keys.baseline.json"));

const files = walk(SRC, [".tsx", ".ts"]).map((p) => ({ path: rel(p), text: readFileSync(p, "utf8") }));
const calls = [];
for (const f of files) {
  for (const m of f.text.matchAll(/\bt\(\s*(["'`])([a-z0-9_]+)\1\s*(,\s*["'`])?/g)) {
    calls.push({ key: m[2], hasFallback: Boolean(m[3]), where: `${f.path}:${lineOf(f.text, m.index)}` });
  }
}

test("DEFAULT_UI_STRINGS parsed", () => {
  assert.ok(DEFAULTS.size >= 60, `parsed ${DEFAULTS.size} keys`);
  assert.ok(DEFAULTS.has("daily_safe_to_spend"));
});

test("every t(key) without a fallback exists in DEFAULT_UI_STRINGS", () => {
  const missing = calls.filter((c) => !c.hasFallback && !DEFAULTS.has(c.key)).map((c) => `${c.where} ${c.key}`);
  assert.deepEqual(missing, []);
});

test("every key used before the revamp is still used", () => {
  const used = new Set(calls.map((c) => c.key));
  const dropped = baseline.filter((k) => !used.has(k));
  assert.deepEqual(dropped, [], `keys dropped by the revamp: ${dropped.join(", ")}`);
});

test("baseline keys still have English defaults (fallbacks unchanged)", () => {
  const baselineWithDefault = baseline.filter((k) => DEFAULTS.has(k));
  assert.ok(baselineWithDefault.length >= baseline.length - 5);
});
