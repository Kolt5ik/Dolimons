import test from "node:test";
import assert from "node:assert/strict";
import { createLocalMarketClient } from "../site/js/market-client.mjs";

function snapshot() {
  const item = { id: "1:1", name: "Item", type: "Hat", value: 70000000, rap: 1000000,
    price: 100, available: 10, premium: 3, image: "" };
  return { source: "https://www.rolimons.com/catalog", fetchedAt: new Date().toISOString(), live: true,
    stale: false, items: Array.from({ length: 100 }, (_, i) => ({ ...item, id: `1:${i + 1}` })) };
}

test("local market client uses the server under a Pages-style subpath, not a direct cross-origin fetch", async () => {
  let target;
  const client = createLocalMarketClient(async url => { target = url; return Response.json(snapshot()); },
    "http://127.0.0.1:4175/preview/?build=live#/catalog");
  assert.equal(client.available, true);
  const result = await client.loadCatalog();
  assert.equal(target, "http://127.0.0.1:4175/preview/api/market");
  assert.equal(result.catalog.items.length, 100);
  assert.equal(result.stale, false);
});

test("stale responses retain their real timestamp and show the source failure", async () => {
  const data = { ...snapshot(), stale: true, warning: "SOURCE_UNAVAILABLE", fetchedAt: "2026-01-01T00:00:00Z" };
  const client = createLocalMarketClient(async () => Response.json(data), "http://localhost:4173/");
  const result = await client.loadCatalog();
  assert.equal(result.catalog.fetchedAt, data.fetchedAt);
  assert.equal(result.stale, true);
  assert.match(result.warning, /источник/i);
});

test("invalid quotes, incomplete data and future timestamps never count as a successful live update", async () => {
  for (const modify of [data => { data.items[0].value = -1; }, data => { data.items = []; },
    data => { data.fetchedAt = "2099-01-01T00:00:00Z"; }, data => { data.live = false; }]) {
    const data = snapshot(); modify(data);
    const client = createLocalMarketClient(async () => Response.json(data), "http://localhost:4173/");
    await assert.rejects(client.loadCatalog());
  }
});

test("static hosting without a server stays in snapshot mode and never makes an unauthorized direct source request", async () => {
  const client = createLocalMarketClient(() => { throw Error("must not fetch"); }, "https://owner.github.io/site/");
  assert.equal(client.available, false);
  assert.equal(await client.loadCatalog(), null);
});
