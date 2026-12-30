import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PLACEHOLDER_PAGES } from "../site/js/navigation-data.mjs";

test("UGC has group-only catalog destinations; unimplemented menus retain deliberate blank pages", async () => {
  const html = await readFile(new URL("../site/index.html", import.meta.url), "utf8");
  const links = [...html.matchAll(/href="#\/blank\/([^"]+)"/g)].map(match => match[1]);
  for (const page of ["game-catalog", "game-table", "create-trade-ad", "my-trade-ads", "trade-settings"]) {
    assert.ok(links.includes(page), `Missing menu entry: ${page}`);
  }
  for (const page of links) assert.equal(typeof PLACEHOLDER_PAGES[page], "string", page);
  assert.ok(html.includes('href="#/ugc"'));
  assert.ok(html.includes('href="#/ugc?limited=1"'));
  assert.ok(html.includes('href="#/groups"'));
  assert.ok(html.includes('href="#/staff"'));
  assert.ok(html.includes('href="#/add-limiteds"'));
  assert.ok(html.includes('href="#/badges/me?edit=1"'));
});
