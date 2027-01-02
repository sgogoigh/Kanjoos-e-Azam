// (g) Emoji and type gates across web and mobile (plan section 9, step 3).
//   Zero \p{Extended_Pictographic} in web/src, mobile/App.tsx and mobile/src.
//   Mobile: no fontWeight above 500, no fontSize below 12, no hex colour outside theme/tokens.ts,
//   no letterSpacing, textTransform uppercase or italic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SRC, WEB_ROOT, lineOf, walk } from "./helpers.mjs";

const MOBILE = join(WEB_ROOT, "..", "mobile");
// Retired and unreferenced (listed in docs/ANTI_SLOP_RETIRE.md); it holds the old palette.
const RETIRED = new Set(["src/theme/colors.ts"]);

const relTo = (root, p) => p.slice(root.length + 1).replaceAll("\\", "/");
const load = (root, paths) => paths.map((p) => ({ path: relTo(root, p), text: readFileSync(p, "utf8") }));

const webFiles = load(WEB_ROOT, walk(SRC, [".tsx", ".ts", ".css"]));
const mobileFiles = load(MOBILE, [join(MOBILE, "App.tsx"), ...walk(join(MOBILE, "src"), [".tsx", ".ts"])]).filter(
  (f) => !RETIRED.has(f.path)
);

function scan(files, re, filter = () => true) {
  const hits = [];
  for (const f of files) for (const m of f.text.matchAll(re)) if (filter(m, f)) hits.push(`${f.path}:${lineOf(f.text, m.index)}  ${m[0]}`);
  return hits;
}

test("mobile tree is present and scanned", () => {
  assert.ok(existsSync(join(MOBILE, "App.tsx")));
  assert.ok(mobileFiles.length >= 20, `only ${mobileFiles.length} mobile files`);
});

test("no emoji in web/src", () => {
  const hits = scan(webFiles, /\p{Extended_Pictographic}/gu);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("no emoji in mobile/App.tsx or mobile/src", () => {
  const hits = scan(mobileFiles, /\p{Extended_Pictographic}/gu);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("mobile: no fontWeight above 500", () => {
  const hits = scan(mobileFiles, /fontWeight\s*:\s*["']?(\d00|bold)["']?/g, (m) => m[1] === "bold" || Number(m[1]) > 500);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("mobile: no fontSize below 12", () => {
  const hits = scan(mobileFiles, /fontSize\s*:\s*(\d+(?:\.\d+)?)/g, (m) => Number(m[1]) < 12);
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("mobile: hex colours only in theme/tokens.ts", () => {
  const hits = scan(
    mobileFiles.filter((f) => f.path !== "src/theme/tokens.ts"),
    /["'`]#[0-9a-fA-F]{3,8}["'`]/g
  );
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("mobile: no letterSpacing, uppercase, italic, gradients or shadows", () => {
  const hits = [
    ...scan(mobileFiles, /letterSpacing\s*:\s*(?!0\b)/g),
    ...scan(mobileFiles, /textTransform\s*:\s*["']uppercase/g),
    ...scan(mobileFiles, /fontStyle\s*:\s*["']italic/g),
    ...scan(mobileFiles, /LinearGradient|shadowOpacity\s*:\s*(?!0\b)|elevation\s*:\s*[1-9]/g),
  ];
  assert.deepEqual(hits, [], hits.join("\n"));
});
