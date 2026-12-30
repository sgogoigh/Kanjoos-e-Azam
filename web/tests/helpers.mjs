// Shared helpers for the web design tests (Node built-in test runner, no dependencies).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const WEB_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SRC = join(WEB_ROOT, "src");

export function read(rel) {
  return readFileSync(join(WEB_ROOT, rel), "utf8");
}

export function walk(dir, exts = [".tsx", ".ts"]) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}

export function rel(p) {
  return relative(WEB_ROOT, p).replaceAll("\\", "/");
}

/** 1-based line number of a character offset. */
export function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/** The string literal (same line) that contains offset `index`: used for context-aware class rules. */
export function enclosingString(text, index) {
  const lineStart = text.lastIndexOf("\n", index) + 1;
  const lineEnd = text.indexOf("\n", index) === -1 ? text.length : text.indexOf("\n", index);
  const line = text.slice(lineStart, lineEnd);
  const at = index - lineStart;
  let start = -1;
  for (let i = at; i >= 0; i--) if (line[i] === '"' || line[i] === "`" || line[i] === "'") { start = i; break; }
  if (start < 0) return line;
  const q = line[start];
  const end = line.indexOf(q, at);
  return end < 0 ? line.slice(start + 1) : line.slice(start + 1, end);
}

/** Parse the custom properties declared in the first CSS block whose selector matches. */
export function cssBlock(css, selectorStartsWith) {
  const idx = css.indexOf(selectorStartsWith);
  if (idx < 0) return null;
  const open = css.indexOf("{", idx);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

export function tokens(block) {
  const map = {};
  for (const m of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) map[m[1]] = m[2].trim();
  return map;
}

// ── Colour maths (WCAG 2.x) ──
export function parseColor(value) {
  const v = value.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16), a: 1 };
  m = /^#([0-9a-f]{6})$/.exec(v);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: 1 };
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  return null;
}

/** Resolve var(--x) chains against a token map (light block used as fallback for dark). */
export function resolve(map, name, fallback = {}) {
  let value = map[name] ?? fallback[name];
  for (let i = 0; i < 8 && value && value.startsWith("var("); i++) {
    const inner = /^var\(--([a-z0-9-]+)\)$/.exec(value);
    if (!inner) break;
    value = map[inner[1]] ?? fallback[inner[1]];
  }
  return value;
}

export function over(fg, bg) {
  const a = fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

function channel(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(c) {
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
