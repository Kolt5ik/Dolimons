import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createMarketHandler } from "../tools/market-feed.mjs";

const request = query => new Request(`http://localhost/api/market${query ?? ""}`);
function html(value = 70000000, count = 100) {
  const row = ["Item", "asset:8", 1, 0, 0, 100, 0, 0, 1973087, 10, 4, 0, 0, 0, 0, "", value, 2, 2,
    null, null, null, value, "https://tr.rbxcdn.com/example/150/150/Hat/Webp/noFilter", 1, 1];
  return `var item_details = ${JSON.stringify(Object.fromEntries(Array.from({ length: count }, (_, i) => [`1:${i + 1}`, row])))}; var categories = {};`;
}

test("live market fetches only the fixed public source, shares concurrent requests and refreshes after five minutes", async () => {
  let now = 100000, value = 70000000;
  const calls = [];
  const handler = createMarketHandler({ cacheFile: null, now: () => now, fetcher: async (url, options) => {
    calls.push({ url, options }); return new Response(html(value));
  } });
  const responses = await Promise.all([handler(request()), handler(request()), handler(request())]);
  const first = await responses[0].json();
  assert.equal(first.live, true);
  assert.equal(first.stale, false);
  assert.equal(first.items[0].value, 70000000);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://www.rolimons.com/catalog");
  assert.equal(calls[0].options.headers?.Cookie, undefined);
  assert.equal(calls[0].options.headers?.Origin, undefined);
  assert.equal(calls[0].options.redirect, "error");
  await handler(request()); assert.equal(calls.length, 1);
  now += 300001; value = 65000000;
  const next = await (await handler(request())).json();
  assert.equal(next.items[0].value, 65000000);
  assert.notEqual(next.fetchedAt, first.fetchedAt);
  assert.equal(first.items[0].value, 70000000);
  assert.equal(calls.length, 2);
});

test("429 honors Retry-After and returns the last successful snapshot without changing its timestamp", async () => {
  let now = 100000, limited = false, calls = 0;
  const handler = createMarketHandler({ cacheFile: null, now: () => now, fetcher: async () => {
    calls++;
    return limited ? new Response("", { status: 429, headers: { "Retry-After": "900" } }) : new Response(html());
  } });
  const first = await (await handler(request())).json();
  now += 300001; limited = true;
  const stale = await (await handler(request())).json();
  assert.equal(stale.stale, true);
  assert.equal(stale.warning, "SOURCE_UNAVAILABLE");
  assert.equal(stale.fetchedAt, first.fetchedAt);
  assert.deepEqual(stale.items, first.items);
  now += 60000; await handler(request());
  assert.equal(calls, 2);
});

test("forbidden, incomplete, malformed and oversized upstream responses never replace good prices", async () => {
  for (const response of [() => new Response("", { status: 403 }), () => new Response("<html>Changed markup</html>"),
    () => new Response(html(1, 5)), () => new Response("x".repeat(5 * 1024 * 1024 + 1))]) {
    let now = 100000, good = true, calls = 0;
    const handler = createMarketHandler({ cacheFile: null, now: () => now, fetcher: async () => {
      calls++; return good ? new Response(html()) : response();
    } });
    const first = await (await handler(request())).json();
    good = false; now += 300001;
    const stale = await (await handler(request())).json();
    assert.equal(stale.stale, true);
    assert.equal(stale.fetchedAt, first.fetchedAt);
    assert.equal(stale.items[0].value, first.items[0].value);
    now += 60000; await handler(request());
    assert.equal(calls, 2);
  }
});

test("without a previous cache an outage is a safe 503; caller-supplied URLs and mutations are rejected", async () => {
  let calls = 0;
  const handler = createMarketHandler({ cacheFile: null, fetcher: async () => { calls++; throw Error("private stack"); } });
  assert.equal((await handler(request("?url=https://other.test"))).status, 400);
  assert.equal((await handler(new Request("http://localhost/api/market", { method: "POST" }))).status, 405);
  assert.equal(calls, 0);
  const response = await handler(request());
  assert.equal(response.status, 503);
  assert.ok(!(await response.text()).includes("stack"));
  await handler(request());
  assert.equal(calls, 1);
});

test("a last-good disk cache survives a server restart and an upstream outage", async t => {
  const root = await mkdtemp(join(tmpdir(), "dolimons-market-test-"));
  t.after(() => rm(root, { recursive: true }));
  const cacheFile = join(root, "market.json");
  let now = 100000;
  const first = createMarketHandler({ cacheFile, now: () => now, fetcher: async () => new Response(html()) });
  const live = await (await first(request())).json();
  const stored = JSON.parse(await readFile(cacheFile, "utf8"));
  assert.equal(stored.items.length, 100);
  now += 300001;
  const restarted = createMarketHandler({ cacheFile, now: () => now, fetcher: async () => new Response("", { status: 503 }) });
  const stale = await (await restarted(request())).json();
  assert.equal(stale.stale, true);
  assert.equal(stale.fetchedAt, live.fetchedAt);
  assert.deepEqual(JSON.parse(await readFile(cacheFile, "utf8")), stored);
});
