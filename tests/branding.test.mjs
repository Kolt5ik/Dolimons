import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Dolimons uses its own logo without renaming the existing draft storage key", async () => {
  const html = await readFile(new URL("../site/index.html", import.meta.url), "utf8");
  const logo = await readFile(new URL("../site/assets/favicon.svg", import.meta.url), "utf8");
  const store = await readFile(new URL("../site/js/store.mjs", import.meta.url), "utf8");
  assert.match(html, /<title>[^<]*Dolimons<\/title>/);
  assert.match(html, /aria-label="Dolimons home"/);
  assert.ok(!html.includes("reference-logo.svg"));
  assert.match(html, /src="\.\/assets\/dolimons-logo\.svg"/);
  assert.match(logo, /<title>Dolimons<\/title>/);
  assert.match(store, /const KEY = "limited-studio\.draft\.v1"/);
});
