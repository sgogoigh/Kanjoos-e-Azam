// (a) Design guard for the anti-slop ledger system (docs/ANTI_SLOP_REDESIGN_PLAN.md, sections 3, 4 and 7).
//   Components: weights 400/500, text ≥ 12px, tokens only (no palette, hex, white or black utilities),
//   no caps, tracking, italics, mono, gradients, blur or shadows, no important modifiers.
//   globals.css: the same rules in CSS, overflow-x clip, :active and :disabled states, reduced motion, focus ring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SRC, lineOf, read, rel, walk } from "./helpers.mjs";

const files = walk(SRC, [".tsx"]).map((p) => ({ path: rel(p), text: readFileSync(p, "utf8") }));
const css = read("src/app/globals.css");

function scan(re, filter = () => true) {
  const hits = [];
  for (const f of files) {
    for (const m of f.text.matchAll(re)) {
      if (filter(m, f)) hits.push(`${f.path}:${lineOf(f.text, m.index)}  ${m[0]}`);
    }
  }
  return hits;
}

function cssHits(re) {
  return [...css.matchAll(re)].map((m) => `globals.css:${lineOf(css, m.index)}  ${m[0]}`);
}

/** Body of the first block that starts at `start` (balanced braces). */
function blockAt(text, start) {
  let depth = 0;
  for (let i = text.indexOf("{", start); i < text.length; i++) {
    if (text[i] === "{") depth++;
    if (text[i] === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}

const U = "(?<![\\w-])(?:[a-z-]+:)*"; // utility prefix with optional variants (dark:, hover:, md:)

test("source tree has the expected components (guard is not scanning an empty set)", () => {
  assert.ok(files.length >= 15, `only ${files.length} tsx files found`);
  for (const name of ["MoneyToolsPanel.tsx", "LedgerView.tsx", "HoldToSpeak.tsx", "TopBar.tsx"]) {
    assert.ok(files.some((f) => f.path.endsWith(name)), `${name} missing`);
  }
});

test("components: no font weight above 500", () => {
  const hits = [
    ...scan(new RegExp(`${U}font-(semibold|bold|extrabold|black)(?![\\w-])`, "g")),
    ...scan(new RegExp(`${U}font-\\[(6|7|8|9)00\\]`, "g")),
    ...scan(/fontWeight\s*:\s*["']?(6|7|8|9)00/g),
  ];
  assert.deepEqual(hits, [], `banned weights:\n${hits.join("\n")}`);
});

test("components: no text below 12px", () => {
  const hits = [
    ...scan(/text-\[(\d+(?:\.\d+)?)px\]/g, (m) => Number(m[1]) < 12),
    ...scan(/text-\[(0?\.\d+)rem\]/g, (m) => Number(m[1]) < 0.75),
    ...scan(/fontSize\s*:\s*["']?(\d+(?:\.\d+)?)(px)?["']?/g, (m) => Number(m[1]) < 12),
  ];
  assert.deepEqual(hits, [], `text below 12px:\n${hits.join("\n")}`);
});

test("components: no Tailwind important modifiers", () => {
  const hits = scan(/(?<=["'`\s{])![a-z][\w-]*-/g);
  assert.deepEqual(hits, [], `important modifiers:\n${hits.join("\n")}`);
});

test("components: tokens only (no default palette, hex or white/black utilities)", () => {
  const palette =
    "emerald|amber|rose|orange|indigo|violet|red|green|blue|yellow|sky|teal|purple|slate|gray|stone|zinc|neutral|lime|cyan|fuchsia|pink";
  const props = "bg|text|border|divide|ring|from|via|to|fill|stroke|accent|outline|shadow|placeholder|decoration|caret";
  const hits = [
    ...scan(new RegExp(`${U}(?:${props})-(?:${palette})-\\d{2,3}(?![\\w-])`, "g")),
    ...scan(new RegExp(`${U}(?:${props})-\\[#[0-9a-fA-F]{3,8}\\]`, "g")),
    ...scan(new RegExp(`${U}(?:${props})-(?:white|black)(?![\\w-])`, "g")),
    // layout.tsx needs literal hex for <meta name="theme-color">; the next test pins those to --paper.
    ...scan(/["'`]#[0-9a-fA-F]{3,8}["'`]/g, (m, f) => f.path !== "src/app/layout.tsx"),
  ];
  assert.deepEqual(hits, [], `hard-coded colours:\n${hits.join("\n")}`);
});

test("layout theme-color matches --paper in each theme", () => {
  const layout = read("src/app/layout.tsx");
  const light = /prefers-color-scheme: light\)",\s*color:\s*"(#[0-9A-Fa-f]{6})"/.exec(layout);
  const dark = /prefers-color-scheme: dark\)",\s*color:\s*"(#[0-9A-Fa-f]{6})"/.exec(layout);
  const paperLight = /html\[data-theme="light"\]\s*\{[^}]*--paper:\s*(#[0-9A-Fa-f]{6})/.exec(css);
  const paperDark = /html\[data-theme="dark"\]\s*\{[^}]*--paper:\s*(#[0-9A-Fa-f]{6})/.exec(css);
  assert.ok(light && dark && paperLight && paperDark, "theme colours or paper tokens not found");
  assert.equal(light[1].toUpperCase(), paperLight[1].toUpperCase());
  assert.equal(dark[1].toUpperCase(), paperDark[1].toUpperCase());
});

test("components: no caps, tracking, italics, mono, gradients, blur or shadows", () => {
  const hits = [
    ...scan(new RegExp(`${U}(uppercase|italic|font-mono|tracking-[\\w\\[\\].-]+)(?![\\w-])`, "g")),
    ...scan(new RegExp(`${U}(bg-gradient-[\\w-]+|bg-linear-[\\w-]+|bg-radial[\\w-]*|bg-conic[\\w-]*)`, "g")),
    ...scan(new RegExp(`${U}(backdrop-[\\w-]+|blur(?:-[\\w-]+)?|drop-shadow(?:-[\\w-]+)?|shadow(?:-[\\w\\[\\]#/.-]+)?)(?![\\w-])`, "g")),
    ...scan(/(textTransform|fontStyle|letterSpacing)\s*:/g),
    ...scan(/(linear|radial|conic)-gradient\(/g),
  ];
  assert.deepEqual(hits, [], `banned styling:\n${hits.join("\n")}`);
});

test("components: no background images (jaali and jharokha are retired)", () => {
  const hits = [...scan(/\/backgrounds\//g), ...scan(/bg-\[url\(/g), ...scan(/backgroundImage\s*:/g)];
  assert.deepEqual(hits, [], `background images:\n${hits.join("\n")}`);
});

test("globals.css: no gradients, blur, italics, caps, tracking or background images", () => {
  const hits = [
    ...cssHits(/(linear|radial|conic)-gradient\(/g),
    ...cssHits(/backdrop-filter\s*:/g),
    ...cssHits(/font-style\s*:\s*italic/g),
    ...cssHits(/text-transform\s*:\s*uppercase/g),
    ...cssHits(/letter-spacing\s*:\s*(?!0(?:;|\s|$))[^;]+/g),
    ...cssHits(/url\(/g),
  ];
  assert.deepEqual(hits, [], `banned CSS:\n${hits.join("\n")}`);
});

test("globals.css: no transition on width, height or all", () => {
  const hits = cssHits(/transition(?:-property)?\s*:[^;]*\b(width|height|all|max-width|max-height|left|top)\b[^;]*;/g);
  assert.deepEqual(hits, [], `layout transitions:\n${hits.join("\n")}`);
});

test("globals.css: weights 400/500 only and no size below 12px", () => {
  const weights = [...css.matchAll(/font-weight\s*:\s*(\d+)/g)].filter((m) => Number(m[1]) > 500);
  assert.deepEqual(weights.map((m) => m[0]), []);
  const small = [...css.matchAll(/(?:font-size|--size-[a-z]+)\s*:\s*(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[1]) < 12);
  assert.deepEqual(small.map((m) => `globals.css:${lineOf(css, m.index)}  ${m[0]}`), []);
  assert.match(css, /(^|\n)b,\s*\nstrong,\s*\nth\s*\{[^}]*font-weight:\s*500/, "b, strong and th are capped at 500");
});

test("globals.css: html and body clip horizontal overflow", () => {
  const body = /\nhtml,\s*\nbody\s*\{([^}]*)\}/.exec(css);
  assert.ok(body, "html, body block missing");
  assert.match(body[1], /overflow-x:\s*clip/);
});

test("globals.css: Indic text gets line-height of at least 1.55", () => {
  const m = /html:not\(\[lang\|="en"\]\) body\s*\{[^}]*line-height:\s*([\d.]+)/.exec(css);
  assert.ok(m && Number(m[1]) >= 1.55, `Indic body line-height ${m && m[1]}`);
  assert.match(css, /html:not\(\[lang\|="en"\]\) :is\(h1, h2, h3\)/, "translated headings need their own line-height");
});

test("globals.css: pressed and disabled states exist", () => {
  assert.ok((css.match(/:active\b/g) || []).length >= 5, "too few :active states");
  assert.ok((css.match(/:disabled\b/g) || []).length >= 3, "too few :disabled states");
  for (const cls of ["btn-primary", "quiet", "linkbtn", "hold"]) {
    assert.match(css, new RegExp(`\\.${cls}[^{,]*:active`), `.${cls} has no :active state`);
  }
  assert.match(css, /\.btn-primary:disabled/);
});

test("globals.css: focus ring on every interactive element", () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/);
});

test("globals.css: reduced motion switches off every animation", () => {
  const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
  assert.ok(start >= 0, "no reduced-motion block");
  const block = blockAt(css, start);
  assert.match(block, /\*,\s*\n\s*\*::before,\s*\n\s*\*::after\s*\{[^}]*animation-duration/);
  assert.match(block, /transition-duration/);
  const outside = css.slice(0, start) + css.slice(start + block.length);
  const animatedRules = [...outside.matchAll(/(^|\n)\s*([^{}\n]+)\{[^}]*\banimation\s*:\s*(?!none)[^;]+;/g)].map((m) => m[2].trim());
  for (const selector of animatedRules) {
    const key = selector.split(/\s+/).pop();
    assert.ok(block.includes(key), `${selector} keeps animating under prefers-reduced-motion`);
  }
});

test("globals.css: motion uses the single easing curve", () => {
  const eases = [...css.matchAll(/cubic-bezier\([^)]*\)/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(eases)], ["cubic-bezier(0.2, 0.7, 0.2, 1)"]);
  const named = cssHits(/\b(ease-in-out|ease-in|ease-out)\b/g);
  assert.deepEqual(named, [], `named easings:\n${named.join("\n")}`);
});

test("web/src has no emoji (icons come from lucide)", () => {
  const all = walk(SRC, [".tsx", ".ts", ".css"]).map((p) => ({ path: rel(p), text: readFileSync(p, "utf8") }));
  const hits = [];
  for (const f of all) for (const m of f.text.matchAll(/\p{Extended_Pictographic}/gu)) hits.push(`${f.path}:${lineOf(f.text, m.index)}  ${m[0]}`);
  assert.deepEqual(hits, [], `emoji:\n${hits.join("\n")}`);
});

test("globals.css: outline is only removed where the field wrapper draws the ring", () => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const bad = [...bare.matchAll(/([^{}]+)\{[^}]*outline:\s*(none|0)\b[^}]*\}/g)]
    .map((m) => m[1].trim())
    .filter((sel) => !sel.split(",").every((s) => s.trim().startsWith(".field ")));
  assert.deepEqual(bad, [], `focus ring removed on:\n${bad.join("\n")}`);
});
