// Fonts are self-hosted through next/font/local (docs/ANTI_SLOP_REDESIGN_PLAN.md 4.1, open decision 3):
// no network font fetch at build time, one family per script with a unicode-range, weights 400 and 500.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve as resolvePath } from "node:path";
import { SRC, WEB_ROOT, read, rel, walk } from "./helpers.mjs";

const layout = read("src/app/layout.tsx");
const fonts = read("src/app/fonts.ts");
const css = read("src/app/globals.css");
const FONT_DIR = join(WEB_ROOT, "public", "fonts");

const calls = [...fonts.matchAll(/export const (\w+) = localFont\(\{([\s\S]*?)\n\}\);/g)].map((m) => ({ name: m[1], body: m[2] }));

test("no next/font/google import and no Google Fonts CDN anywhere in the web source", () => {
  for (const f of walk(SRC, [".tsx", ".ts", ".css"])) {
    const text = readFileSync(f, "utf8");
    assert.doesNotMatch(text, /next\/font\/google/, `${rel(f)} imports next/font/google`);
    assert.doesNotMatch(text, /fonts\.(googleapis|gstatic)\.com/, `${rel(f)} references the Google Fonts CDN`);
  }
  assert.doesNotMatch(layout, /<link[^>]+stylesheet/);
});

test("fonts.ts loads every family with next/font/local", () => {
  assert.match(fonts, /import localFont from "next\/font\/local"/);
  assert.ok(calls.length >= 12, `found ${calls.length} localFont calls`);
});

const SCRIPTS = ["devanagari", "bengali", "gurmukhi", "gujarati", "oriya", "tamil", "telugu", "kannada", "malayalam"];

test("Bricolage, Noto Sans and the 9 Noto script subsets (Gurmukhi and Odia included) are present", () => {
  const files = readdirSync(FONT_DIR);
  const need = ["bricolage-grotesque-latin", "noto-sans-latin", "noto-sans-latin-ext", ...SCRIPTS.map((s) => `noto-sans-${s}-${s}`)];
  for (const base of need) {
    for (const w of ["400", "500"]) assert.ok(files.includes(`${base}-${w}.woff2`), `${base}-${w}.woff2 missing`);
  }
});

test("every font file referenced by fonts.ts exists, is woff2 and stays under 60 KB", () => {
  const paths = [...fonts.matchAll(/path:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(paths.length >= 24);
  for (const p of paths) {
    const abs = resolvePath(dirname(join(SRC, "app", "fonts.ts")), p);
    assert.ok(existsSync(abs), `${p} missing`);
    assert.ok(abs.startsWith(FONT_DIR), `${p} is outside public/fonts`);
    const head = readFileSync(abs).subarray(0, 4).toString("latin1");
    assert.equal(head, "wOF2", `${p} is not a woff2 file`);
    assert.ok(statSync(abs).size < 60 * 1024, `${p} is ${statSync(abs).size} bytes`);
  }
});

test("each family declares a unicode-range and only weights 400 and 500", () => {
  for (const c of calls) {
    assert.match(c.body, /prop:\s*"unicode-range",\s*value:\s*"U\+[0-9A-F]/i, `${c.name} has no unicode-range`);
    for (const m of c.body.matchAll(/weight:\s*"(\d+)"/g)) assert.ok(["400", "500"].includes(m[1]), `${c.name} loads weight ${m[1]}`);
    assert.doesNotMatch(c.body, /style:\s*"italic"/, `${c.name} loads an italic`);
  }
});

test("only Latin, Latin-ext and Devanagari are preloaded", () => {
  const preloaded = calls.filter((c) => /preload:\s*true/.test(c.body)).map((c) => c.name).sort();
  assert.deepEqual(preloaded, ["bricolage", "notoDevanagari", "notoLatin", "notoLatinExt"]);
});

test("OFL licence text ships beside the font files", () => {
  for (const name of ["OFL-Noto.txt", "OFL-BricolageGrotesque.txt"]) {
    const p = join(FONT_DIR, name);
    assert.ok(existsSync(p), `${name} missing`);
    assert.match(readFileSync(p, "utf8"), /SIL Open Font License, Version 1\.1/);
  }
});

test("every --font-* variable the stylesheet uses is defined in fonts.ts, and layout applies them", () => {
  const defined = new Set([...fonts.matchAll(/variable:\s*"(--font-[\w-]+)"/g)].map((m) => m[1]));
  const used = new Set([...css.matchAll(/var\((--font-[\w-]+)\)/g)].map((m) => m[1]));
  assert.ok(used.size >= 10, `stylesheet uses only ${used.size} font variables`);
  for (const v of used) assert.ok(defined.has(v), `${v} used in globals.css but not defined in fonts.ts`);
  assert.match(layout, /import \{ FONT_VARIABLES \} from "\.\/fonts"/);
  assert.match(layout, /className=\{FONT_VARIABLES\}/);
});

test("viewport allows pinch zoom", () => {
  assert.doesNotMatch(layout, /maximumScale/);
  assert.doesNotMatch(layout, /userScalable/);
});
