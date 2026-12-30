// (a) Design guard: typography and colour rules from docs/DESIGN_REVAMP_PLAN.md §3, enforced by grep.
//   - No weight above 500 (font-semibold / font-bold / font-extrabold / font-black / font-[600+]).
//   - No text below 12px, except 11px mono kickers (same line carries font-mono-num / ledger-kicker / hero-kicker / tag).
//   - No tight leading on non-numeric, non-serif text (Indic matras need ≥ 1.55).
//   - No hard-coded palette colours: dark mode must work through tokens alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SRC, lineOf, read, rel, walk } from "./helpers.mjs";

const files = walk(SRC, [".tsx"]).map((p) => ({ path: rel(p), text: readFileSync(p, "utf8") }));

function lineAt(text, index) {
  const start = text.lastIndexOf("\n", index) + 1;
  const end = text.indexOf("\n", index);
  return text.slice(start, end < 0 ? text.length : end);
}

function scan(re, filter = () => true) {
  const hits = [];
  for (const f of files) {
    for (const m of f.text.matchAll(re)) {
      if (filter(m, f)) hits.push(`${f.path}:${lineOf(f.text, m.index)}  ${m[0]}`);
    }
  }
  return hits;
}

test("source tree has the expected components (guard is not scanning an empty set)", () => {
  assert.ok(files.length >= 12, `only ${files.length} tsx files found`);
  assert.ok(files.some((f) => f.path.endsWith("MoneyToolsPanel.tsx")));
});

test("no font weight above 500 in components", () => {
  const hits = [
    ...scan(/(?<![\w-])font-(semibold|bold|extrabold|black)(?![\w-])/g),
    ...scan(/(?<![\w-])font-\[(6|7|8|9)00\]/g),
    ...scan(/fontWeight\s*:\s*["']?(6|7|8|9)00/g),
  ];
  assert.deepEqual(hits, [], `banned weights:\n${hits.join("\n")}`);
});

test("no text below 12px except 11px mono kickers", () => {
  const tiny = scan(/text-\[(\d+(?:\.\d+)?)px\]/g, (m, f) => {
    const px = Number(m[1]);
    if (px >= 12) return false;
    if (px === 11) return !/font-mono-num|ledger-kicker|hero-kicker|(?<![\w-])tag(?![\w-])/.test(lineAt(f.text, m.index));
    return true;
  });
  const rem = scan(/text-\[(0?\.\d+)rem\]/g, (m) => Number(m[1]) < 0.75);
  const inline = scan(/fontSize\s*:\s*["']?(\d+(?:\.\d+)?)(px)?["']?/g, (m) => Number(m[1]) < 12);
  const hits = [...tiny, ...rem, ...inline];
  assert.deepEqual(hits, [], `text below 12px:\n${hits.join("\n")}`);
});

test("no Tailwind important modifier overrides (e.g. !text-[9px]) in components", () => {
  const hits = scan(/(?<=["'`\s{])![a-z][\w-]*-/g);
  assert.deepEqual(hits, [], `important modifiers:\n${hits.join("\n")}`);
});

test("tight leading only on numeric or serif display text (Indic line-height ≥ 1.55)", () => {
  const hits = scan(/(?<![\w-])leading-(none|tight|snug|\[(?:0?\.\d+|1(?:\.[0-4]\d*)?)\])(?![\w-])/g, (m, f) => {
    const line = lineAt(f.text, m.index);
    return !/font-mono-num|font-editorial/.test(line);
  });
  assert.deepEqual(hits, [], `tight leading on UI text:\n${hits.join("\n")}`);
});

test("no hard-coded palette colours (tokens only, so dark mode needs no overrides)", () => {
  const palette =
    "emerald|amber|rose|orange|indigo|violet|red|green|blue|yellow|sky|teal|purple|slate|gray|stone|zinc|neutral|lime|cyan|fuchsia|pink";
  const hits = [
    // Tailwind default palette shades: bg-emerald-50, text-rose-700, border-amber-200/60 …
    ...scan(new RegExp(`(?<![\\w-])(?:[a-z]+:)*(?:bg|text|border|divide|ring|from|via|to|fill|stroke|accent|outline|shadow|placeholder|decoration)-(?:${palette})-\\d{2,3}(?![\\w-])`, "g")),
    // Arbitrary hex utilities: bg-[#FAF7F2], text-[#122620], border-[#EAE2D6] …
    ...scan(/(?<![\w-])(?:[a-z]+:)*(?:bg|text|border|divide|ring|from|via|to|fill|stroke|accent|outline|shadow|placeholder|decoration)-\[#[0-9a-fA-F]{3,8}\]/g),
    // Fixed white / black utilities that break one of the themes
    ...scan(/(?<![\w-])(?:[a-z]+:)*(?:bg|text|border)-(?:white|black)(?![\w-])/g),
  ];
  assert.deepEqual(hits, [], `hard-coded colours:\n${hits.join("\n")}`);
});

test("globals.css: no weight above 500 and no font-size below 11px; 11px only for mono", () => {
  const css = read("src/app/globals.css");
  const weights = [...css.matchAll(/font-weight\s*:\s*(\d+)/g)].filter((m) => Number(m[1]) > 500);
  assert.deepEqual(weights.map((m) => m[0]), []);
  const rules = css.split("}");
  const bad = [];
  for (const rule of rules) {
    for (const m of rule.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/g)) {
      const px = Number(m[1]);
      if (px < 11 || (px < 12 && !/var\(--mono\)/.test(rule))) bad.push(rule.trim().split("{")[0].trim() + " → " + m[0]);
    }
  }
  assert.deepEqual(bad, [], `small CSS sizes:\n${bad.join("\n")}`);
});

test("globals.css: b/strong are capped at 500 and body line-height is ≥ 1.55", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /(^|\n)\s*b,\s*\n?\s*strong[^{]*\{[^}]*font-weight:\s*500/);
  const body = /html,\s*\nbody\s*\{([^}]*)\}/.exec(css);
  assert.ok(body, "html, body block missing");
  const lh = /line-height:\s*([\d.]+)/.exec(body[1]);
  assert.ok(lh && Number(lh[1]) >= 1.55, `body line-height ${lh && lh[1]}`);
  assert.match(css, /html:not\(\[lang\|="en"\]\)/, "Indic locales must raise heading line-height");
  assert.match(
    css,
    /html:not\(\[lang\|="en"\]\) :is\(\.ledger-kicker, \.hero-kicker\)\s*\{[^}]*letter-spacing:\s*0;/,
    "translated kickers must drop tracking so matras stay attached"
  );
});

test("motion respects prefers-reduced-motion and focus-visible rings exist", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/);
  assert.match(css, /@keyframes pulse-ring/);
  assert.match(css, /@keyframes dial-fill/);
});

test("every class-level animation is switched off under reduced motion", () => {
  // A class selector beats the `*` reset by specificity, so each animated class must be named in the block.
  const css = read("src/app/globals.css");
  const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
  assert.ok(start >= 0);
  let depth = 0;
  let end = start;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) { end = i; break; }
  }
  const block = css.slice(start, end);
  const outside = css.slice(0, start) + css.slice(end);
  const animated = new Set();
  for (const m of outside.matchAll(/(^|\n)\s*\.([a-z][\w-]*)\s*\{[^}]*animation:\s*(?!none)[^;]+;/g)) animated.add(m[2]);
  assert.ok(animated.size >= 5, `found only ${[...animated]}`);
  for (const cls of animated) {
    assert.match(block, new RegExp(`\\.${cls}[\\s,{]`), `.${cls} keeps animating under prefers-reduced-motion`);
  }
});
