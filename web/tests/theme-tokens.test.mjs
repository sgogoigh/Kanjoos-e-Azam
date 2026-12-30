// (b) Dark mode works through tokens alone: no !important override block, both themes define every token.
// (e) WCAG contrast for the main token pairs in both themes (body text ≥ 4.5:1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, cssBlock, over, parseColor, read, resolve, tokens } from "./helpers.mjs";

const css = read("src/app/globals.css");
const light = tokens(cssBlock(css, ":root,"));
const dark = tokens(cssBlock(css, 'html[data-theme="dark"] {'));

const REQUIRED = [
  "night", "violet", "rose", "saffron", "brass", "jade", "vermilion", "indigo",
  "parch", "sheet", "sheet-solid", "well", "field", "ink", "ink-2", "ink-3", "line", "line-strong", "on-accent",
  "jade-soft", "brass-soft", "verm-soft", "indigo-soft", "rose-soft", "saffron-soft",
  "jade-ink", "brass-ink", "verm-ink", "indigo-ink", "rose-ink", "focus",
];

// Values from the approved plan table (§3 Colour). --ink-3 light is the AA-corrected #6E665A.
const PLAN = {
  light: { night: "#151638", violet: "#3b2a5e", rose: "#c85a76", saffron: "#f2a541", brass: "#d9a55b", jade: "#1f9e7a", vermilion: "#d9502f", indigo: "#4b47a8", parch: "#f7f0e4", sheet: "rgba(255, 252, 246, 0.78)", ink: "#1e1b17", "ink-2": "#514a40", "ink-3": "#6e665a" },
  dark: { night: "#0e0c1e", violet: "#2a2148", rose: "#e07a93", saffron: "#ffc98a", brass: "#e5af56", jade: "#34c79b", vermilion: "#ef6746", indigo: "#8d8ff7", parch: "#100e1c", sheet: "rgba(255, 255, 255, 0.05)", ink: "#fff4e2", "ink-2": "rgba(255, 244, 226, 0.78)", "ink-3": "rgba(255, 244, 226, 0.6)" },
};

function color(map, name) {
  const v = resolve(map, name, light);
  const c = v && parseColor(v);
  assert.ok(c, `token --${name} is not a parseable colour: ${v}`);
  return c;
}

/** Text colour composited over a surface that is itself composited over the canvas. */
function ratio(map, fgName, bgName) {
  const canvas = color(map, "parch");
  const bg = bgName === "parch" ? canvas : over(color(map, bgName), canvas);
  const fg = over(color(map, fgName), bg);
  return contrast(fg, bg);
}

test("globals.css has no !important and no legacy dark-override block", () => {
  assert.equal(css.includes("!important"), false, "found !important in globals.css");
  assert.doesNotMatch(css, /html\[data-theme="dark"\]\s+\.(bg|text|border|divide)-/, "legacy class remap remains");
  assert.doesNotMatch(css, /Dark-Mode Harmonization for Legacy/);
});

test("both themes define every required token with a valid colour", () => {
  for (const name of REQUIRED) {
    assert.ok(light[name], `light theme missing --${name}`);
    assert.ok(dark[name], `dark theme missing --${name}`);
    color(light, name);
    color(dark, name);
  }
});

test("token values match the approved plan in both themes", () => {
  for (const [theme, expected] of Object.entries(PLAN)) {
    const map = theme === "light" ? light : dark;
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(map[name]?.toLowerCase(), value, `${theme} --${name}`);
    }
  }
});

test("Tailwind token utilities are registered for the token names components use", () => {
  const theme = cssBlock(css, "@theme inline");
  for (const name of ["ink", "ink-2", "ink-3", "sheet", "line", "jade-soft", "jade-ink", "verm-ink", "brass-ink", "hero-ink"]) {
    assert.match(theme, new RegExp(`--color-${name}:`), `--color-${name} not registered`);
  }
});

const BODY_PAIRS = [
  ["ink", "parch"], ["ink-2", "parch"], ["ink-3", "parch"],
  ["ink", "sheet"], ["ink-2", "sheet"], ["ink-3", "sheet"],
  ["ink", "well"], ["ink-2", "well"], ["ink-3", "well"],
  ["ink", "field"], ["ink-3", "field"],
  ["jade-ink", "parch"], ["brass-ink", "parch"], ["verm-ink", "parch"], ["indigo-ink", "parch"], ["rose-ink", "parch"],
  ["jade-ink", "jade-soft"], ["brass-ink", "brass-soft"], ["verm-ink", "verm-soft"], ["indigo-ink", "indigo-soft"],
  ["jade-ink", "sheet"], ["verm-ink", "sheet"],
  ["on-accent", "jade-ink"], ["on-accent", "verm-ink"],
  ["parch", "ink"],
];

for (const [themeName, map] of [["light", light], ["dark", dark]]) {
  test(`${themeName}: body-text token pairs reach WCAG AA (≥ 4.5:1)`, () => {
    const failures = [];
    for (const [fg, bg] of BODY_PAIRS) {
      const r = ratio(map, fg, bg);
      if (r < 4.5) failures.push(`--${fg} on --${bg}: ${r.toFixed(2)}`);
    }
    assert.deepEqual(failures, []);
  });
}

test("light --ink-3 is the AA-corrected value (≥ 4.5 on parchment) and the old #857C6E would fail", () => {
  const parch = parseColor("#F7F0E4");
  assert.ok(contrast(parseColor(light["ink-3"]), parch) >= 4.5);
  assert.ok(contrast(parseColor("#857C6E"), parch) < 4.5);
});

test("dusk hero: cream text stays ≥ 4.5:1 over the brightest sky under the night scrim", () => {
  const heroInk = parseColor(light["hero-ink"]);
  // Brightest stop of jharokha-dusk.svg is #F4B65A; the scrim's weakest point under the amount is rgba(21,22,56,.62).
  const brightest = parseColor("#F4B65A");
  const scrimmed = over(parseColor("rgba(21, 22, 56, 0.62)"), brightest);
  assert.ok(contrast(heroInk, scrimmed) >= 4.5, `hero amount contrast ${contrast(heroInk, scrimmed).toFixed(2)}`);
  // Sky mid-tone at the amount's height (#B4506E) with the same scrim.
  const mid = over(parseColor("rgba(21, 22, 56, 0.62)"), parseColor("#B4506E"));
  assert.ok(contrast(heroInk, mid) >= 4.5);
  // Masthead scrim in CSS actually uses that opacity at its left edge.
  assert.match(css, /linear-gradient\(90deg, rgba\(21, 22, 56, 0\.62\)/);
});

test("voice CTA gradient keeps white label text ≥ 4.5:1 at both ends", () => {
  const white = parseColor("#ffffff");
  for (const stop of ["cta-a", "cta-b"]) {
    const r = contrast(white, parseColor(light[stop]));
    assert.ok(r >= 4.5, `--${stop}: ${r.toFixed(2)}`);
  }
});

test("btn-cream (voice sheet) and hero glass text are readable", () => {
  const cream = parseColor(light["hero-ink"]);
  assert.ok(contrast(parseColor("#1e1b17"), cream) >= 4.5);
  const glassOverNight = over(parseColor(light["hero-glass"]), parseColor("#151638"));
  assert.ok(contrast(over(parseColor(light["hero-ink-3"]), glassOverNight), glassOverNight) >= 4.5);
});

test("Expo tokens mirror the web palette and theme tokens", () => {
  const src = read("../mobile/src/theme/tokens.ts");
  const block = (name) => {
    const m = new RegExp(`export const ${name}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\}`).exec(src);
    assert.ok(m, `${name} missing from mobile/src/theme/tokens.ts`);
    return Object.fromEntries([...m[1].matchAll(/(\w+):\s*"([^"]+)"/g)].map((x) => [x[1], x[2].toLowerCase()]));
  };
  const norm = (v) => String(v).toLowerCase().replace(/\s+/g, "");
  const palette = block("PALETTE");
  for (const k of ["night", "violet", "rose", "saffron", "brass", "jade", "vermilion", "indigo"]) {
    assert.equal(norm(palette[k]), norm(light[k]), `PALETTE.${k}`);
  }
  const map = { parch: "parch", sheet: "sheet-solid", ink: "ink", ink2: "ink-2", ink3: "ink-3", line: "line", jadeInk: "jade-ink", vermInk: "verm-ink", brassInk: "brass-ink", roseInk: "rose-ink", onAccent: "on-accent" };
  for (const [theme, name] of [[light, "LIGHT_TOKENS"], [dark, "DARK_TOKENS"]]) {
    const t = block(name);
    for (const [mk, ck] of Object.entries(map)) assert.equal(norm(t[mk]), norm(theme[ck]), `${name}.${mk} vs --${ck}`);
  }
  const hero = block("HERO");
  assert.equal(norm(hero.ink), norm(light["hero-ink"]));
  assert.equal(norm(hero.accent), norm(light["hero-accent"]));
  // Mobile type: weights stay ≤ 500 like the web.
  for (const m of src.matchAll(/fontWeight:\s*"(\d+)"/g)) assert.ok(Number(m[1]) <= 500, `fontWeight ${m[1]}`);
});
