// Four destinations; every old tab id and mobile notification target lands on its new home (plan section 5).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { WEB_ROOT } from "./helpers.mjs";

const url = pathToFileURL(join(WEB_ROOT, "src", "lib", "routes.ts")).href;
const CASES = {
  "": "ledger", "#overview": "ledger", "transactions": "buckets", "#goals": "tools/cooloff", "toolkit": "tools/cooloff",
  "splits": "tools/splits", "statements": "tools/statements", "subscriptions": "tools/subscriptions", "dining": "tools/dining",
  "#commute": "tools/commute", "coach": "tools/coach", "preferences": "settings", "settings": "settings",
  "#tools/commute": "tools/commute", "tab=buckets": "buckets", "#nonsense": "ledger", "tools/bogus": "tools",
};

test("old tab ids and deep links resolve to the four destinations", () => {
  const script = `import(${JSON.stringify(url)}).then((m) => { const out = {}; for (const k of ${JSON.stringify(Object.keys(CASES))}) { const r = m.resolveRoute(k); out[k] = r.tool ? r.dest + "/" + r.tool : r.dest; } console.log(JSON.stringify(out)); });`;
  const out = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script], { encoding: "utf8" }));
  assert.deepEqual(out, CASES);
});
