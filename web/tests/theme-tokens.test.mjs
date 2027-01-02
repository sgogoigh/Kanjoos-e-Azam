// Tokens from docs/ANTI_SLOP_REDESIGN_PLAN.md section 4.1: exact values in both themes, the measured
// WCAG ratios, Tailwind registration, and the Expo mirror (mobile/src/theme/tokens.ts) so the two cannot drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, cssBlock, over, parseColor, read, tokens } from "./helpers.mjs";

const css = read("src/app/globals.css");
const light = tokens(cssBlock(css, ":root,"));
const dark = tokens(cssBlock(css, 'html[data-theme="dark"] {'));

const PLAN = {
  light: {
    paper: "#f3f5f8", sheet: "#fbfcfd", raised: "#e8ebf0", deep: "#ebeef2",
    "ink-1": "#121722", "ink-2": "#444e60", "ink-3": "#5c6576", edge: "#7a8393",
    rule: "rgba(18, 23, 34, 0.10)", "rule-strong": "rgba(18, 23, 34, 0.22)",
    accent: "#0a47a8", "accent-hover": "#083b8c", "accent-ink": "#f7f9fc", "accent-wash": "#e3ebf7",
    spent: "#a3342b", saved: "#1c6e47", want: "#858e9d", focus: "#0a47a8",
  },
  dark: {
    paper: "#101318", sheet: "#161a21", raised: "#1f242d", deep: "#0b0d11",
    "ink-1": "#eceef2", "ink-2": "#a3aab6", "ink-3": "#858d9b", edge: "#6b7382",
    rule: "rgba(236, 238, 242, 0.09)", "rule-strong": "rgba(236, 238, 242, 0.20)",
    accent: "#6e9cff", "accent-hover": "#8ab0ff", "accent-ink": "#0a1224", "accent-wash": "#17233a",
    spent: "#ec8d84", saved: "#5faf88", want: "#6b7382", focus: "#8ab0ff",
  },
};
const NAMES = Object.keys(PLAN.light);

function c(map, name) {
  const v = map[name];
  const col = v && parseColor(v);
  assert.ok(col, `--${name} is not a parseable colour: ${v}`);
  return col;
}
function ratio(map, fg, bg) {
  const b = c(map, bg);
  return contrast(over(c(map, fg), b), b);
}

test("globals.css has no !important", () => {
  assert.equal(css.includes("!important"), false);
});

test("token values match the plan in both themes", () => {
  for (const [theme, expected] of Object.entries(PLAN)) {
    const map = theme === "light" ? light : dark;
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(map[name]?.toLowerCase().replace(/\s+/g, " "), value, `${theme} --${name}`);
    }
  }
});

test("every token is registered as a Tailwind colour utility", () => {
  const theme = cssBlock(css, "@theme inline");
  for (const name of NAMES) assert.match(theme, new RegExp(`--color-${name}: var\\(--${name}\\);`), `--color-${name}`);
  for (const size of ["meta", "caption", "body", "sub", "h2", "title", "figure"]) assert.match(theme, new RegExp(`--text-${size}:`));
});

// Measured ratios from the plan's table (paper, sheet, raised) for light / dark.
const MEASURED = {
  "ink-1": [[16.41, 17.45, 15.0], [16.02, 15.02, 13.41]],
  "ink-2": [[7.68, 8.16, 7.02], [7.96, 7.46, 6.66]],
  "ink-3": [[5.37, 5.71, 4.91], [5.57, 5.22, 4.66]],
  accent: [[7.75, 8.24, 7.09], [6.97, 6.53, 5.83]],
  spent: [[6.24, 6.63, 5.7], [7.72, 7.23, 6.46]],
  saved: [[5.7, 6.07, 5.21], [7.07, 6.62, 5.91]],
  edge: [[3.5, 3.72, 3.2], [3.9, 3.65, 3.26]],
};
const SURFACES = ["paper", "sheet", "raised"];

for (const [themeName, map, idx] of [["light", light, 0], ["dark", dark, 1]]) {
  test(`${themeName}: text tokens reach 4.5:1 and edge 3:1 on every surface, at the measured ratios`, () => {
    const fails = [];
    for (const [fg, rows] of Object.entries(MEASURED)) {
      SURFACES.forEach((bg, i) => {
        const r = ratio(map, fg, bg);
        const floor = fg === "edge" ? 3 : 4.5;
        if (r < floor) fails.push(`--${fg} on --${bg}: ${r.toFixed(2)} < ${floor}`);
        if (Math.abs(r - rows[idx][i]) > 0.02) fails.push(`--${fg} on --${bg}: ${r.toFixed(2)}, plan says ${rows[idx][i]}`);
      });
    }
    assert.deepEqual(fails, []);
  });

  test(`${themeName}: accent pairs and the Want series are readable`, () => {
    assert.ok(ratio(map, "accent-ink", "accent") >= 4.5, "accent-ink on accent");
    assert.ok(ratio(map, "accent", "accent-wash") >= 4.5, "accent on accent-wash (new row amount)");
    assert.ok(ratio(map, "ink-3", "accent-wash") >= 4.5, "ink-3 on accent-wash (new row meta)");
    assert.ok(ratio(map, "ink-1", "accent-wash") >= 4.5, "ink-1 on accent-wash");
    assert.ok(ratio(map, "want", "sheet") >= 3, "want series on sheet (non-text 3:1)");
    assert.ok(ratio(map, "focus", "paper") >= 3, "focus ring on paper");
  });
}

test("Expo tokens mirror the web tokens in both themes", () => {
  const src = read("../mobile/src/theme/tokens.ts");
  const block = (name) => {
    const m = new RegExp(`export const ${name}: Tokens = \\{([\\s\\S]*?)\\n\\};`).exec(src);
    assert.ok(m, `${name} missing from mobile/src/theme/tokens.ts`);
    return Object.fromEntries([...m[1].matchAll(/(\w+):\s*"([^"]+)"/g)].map((x) => [x[1], x[2]]));
  };
  const norm = (v) => String(v).toLowerCase().replace(/\s+/g, "");
  const camel = (n) => n.replace(/-(\w)/g, (_, ch) => ch.toUpperCase()).replace(/ink(\d)/, "ink$1");
  for (const [map, name] of [[light, "LIGHT"], [dark, "DARK"]]) {
    const t = block(name);
    for (const css of NAMES) {
      const key = camel(css);
      assert.ok(t[key], `${name}.${key} missing`);
      assert.equal(norm(t[key]), norm(map[css]), `${name}.${key} vs --${css}`);
    }
  }
});

test("Expo type scale: weights 400/500 only, nothing under 12px, no letter-spacing", () => {
  const src = read("../mobile/src/theme/tokens.ts");
  const size = /export const SIZE[^=]*=\s*\{([^}]*)\}/.exec(src);
  assert.ok(size, "SIZE missing");
  for (const m of size[1].matchAll(/(\w+):\s*(\d+)/g)) assert.ok(Number(m[2]) >= 12, `SIZE.${m[1]} = ${m[2]}`);
  for (const m of src.matchAll(/fontWeight:\s*"(\d+)"/g)) assert.ok(Number(m[1]) <= 500, `fontWeight ${m[1]}`);
  assert.doesNotMatch(src, /letterSpacing/);
});
