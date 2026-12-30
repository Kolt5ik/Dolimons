import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { BADGES } from "../site/js/badge-data.mjs";

test("database badge allowlist stays identical to the browser catalog", async () => {
  const sql = await readFile(new URL("../supabase/migrations/202612280003_badges_and_wishlist.sql", import.meta.url), "utf8");
  const list = sql.match(/allowed_badges constant text\[\] := array\[([\s\S]*?)\]/)?.[1];
  assert.ok(list, "SQL must contain an explicit badge allowlist");
  const ids = [...list.matchAll(/'([^']+)'/g)].map(match => match[1]);
  assert.deepEqual(ids.sort(), BADGES.map(badge => badge.id).sort());
  assert.match(sql, /create or replace function app_private\.valid_profile/);
});
