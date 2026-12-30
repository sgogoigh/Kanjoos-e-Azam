// (c) Fonts are self-hosted through next/font (no Google CDN link).
// (d) The custom background SVGs exist, are small, and are referenced by the stylesheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { SRC, WEB_ROOT, read, rel, walk } from "./helpers.mjs";

const layout = read("src/app/layout.tsx");
const css = read("src/app/globals.css");

test("layout.tsx loads fonts with next/font/google", () => {
  assert.match(layout, /from "next\/font\/google"/);
  for (const fn of ["Fraunces", "Plus_Jakarta_Sans", "JetBrains_Mono", "Noto_Sans_Devanagari"]) {
    assert.match(layout, new RegExp(`\\b${fn}\\(`), `${fn} not loaded`);
  }
  for (const fn of ["Noto_Sans_Tamil", "Noto_Sans_Telugu", "Noto_Sans_Bengali", "Noto_Sans_Kannada", "Noto_Sans_Malayalam", "Noto_Sans_Gujarati"]) {
    assert.match(layout, new RegExp(`\\b${fn}\\(`), `${fn} not loaded`);
  }
});

test("no Google Fonts CDN link anywhere in the web source", () => {
  for (const f of walk(SRC, [".tsx", ".ts", ".css"])) {
    const text = readFileSync(f, "utf8");
    assert.equal(/fonts\.(googleapis|gstatic)\.com/.test(text), false, `${rel(f)} still references the Google Fonts CDN`);
  }
  assert.doesNotMatch(layout, /<link[^>]+stylesheet/);
});

test("font weights stop at 500 and Fraunces carries an italic", () => {
  for (const m of layout.matchAll(/weight:\s*\[([^\]]*)\]/g)) {
    for (const w of m[1].match(/\d+/g)) assert.ok(Number(w) <= 500, `weight ${w} loaded`);
  }
  assert.match(layout, /Fraunces\(\{[^}]*style:\s*\["normal",\s*"italic"\]/s);
});

test("only Latin and Devanagari fonts are preloaded", () => {
  const calls = [...layout.matchAll(/(Noto_Sans_\w+)\(\{([^}]*)\}\)/gs)];
  assert.ok(calls.length >= 7);
  for (const [, fn, body] of calls) {
    if (fn === "Noto_Sans_Devanagari") assert.doesNotMatch(body, /preload:\s*false/);
    else assert.match(body, /preload:\s*false/, `${fn} should not be preloaded`);
  }
});

test("every --font-* variable the stylesheet uses is defined by a next/font call", () => {
  const defined = new Set([...layout.matchAll(/variable:\s*"(--font-[\w-]+)"/g)].map((m) => m[1]));
  const used = new Set([...css.matchAll(/var\((--font-[\w-]+)\)/g)].map((m) => m[1]));
  assert.ok(used.size >= 8);
  for (const v of used) assert.ok(defined.has(v), `${v} used in globals.css but not defined in layout.tsx`);
  assert.match(layout, /className=\{FONT_VARIABLES\}/);
});

const BACKGROUNDS = ["jharokha-dusk.svg", "jaali-paper.svg"];

for (const name of BACKGROUNDS) {
  test(`public/backgrounds/${name} exists, is a valid SVG and is under 10 KB`, () => {
    const p = join(WEB_ROOT, "public", "backgrounds", name);
    assert.ok(existsSync(p), `${name} missing`);
    const size = statSync(p).size;
    assert.ok(size > 200 && size < 10 * 1024, `${name} is ${size} bytes`);
    const svg = readFileSync(p, "utf8");
    assert.match(svg, /^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /<\/svg>\s*$/);
    assert.doesNotMatch(svg, /<script|href="http/i, "background SVG must be static and self-contained");
  });
}

test("stylesheet references both backgrounds with root-relative public paths", () => {
  assert.match(css, /url\("\/backgrounds\/jharokha-dusk\.svg"\)/);
  assert.match(css, /url\("\/backgrounds\/jaali-paper\.svg"\)/);
});

test("public backgrounds match the approved mockup assets", () => {
  for (const name of BACKGROUNDS) {
    const mock = join(WEB_ROOT, "..", "docs", "mockups", "assets", name);
    if (!existsSync(mock)) continue;
    assert.equal(readFileSync(join(WEB_ROOT, "public", "backgrounds", name), "utf8"), readFileSync(mock, "utf8"));
  }
});
