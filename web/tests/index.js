// Entry point so `node --test tests/` works on Node 22: a directory argument resolves to this
// index, which loads every *.test.mjs file. `node --test "tests/*.test.mjs"` also works.
const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

for (const name of readdirSync(__dirname).filter((n) => n.endsWith(".test.mjs")).sort()) {
  import(pathToFileURL(join(__dirname, name)).href);
}
