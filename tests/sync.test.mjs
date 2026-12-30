import test from "node:test";
import assert from "node:assert/strict";
import { createSyncHandler, retryDelay } from "../supabase/functions/_shared/sync-handler.mjs";

const options = { url: "https://example.supabase.co", key: "sb_secret_test_server_only",
  secret: "test-only-sync-secret-not-for-production-12345", now: () => Date.parse("2026-12-28T12:00:00Z") };
const request = () => new Request("https://example.supabase.co/functions/v1/sync-prices", {
  method: "POST", headers: { "x-sync-secret": options.secret },
});
function html() {
  const row = ["Item", "asset:8", 1, 0, 0, 100, 0, 0, 80, 10, 4, 0, 0, 0, 0, "", 100, 2, 2,
    null, null, null, 100, "https://tr.rbxcdn.com/example/150/150/Hat/Webp/noFilter", 1, 1];
  return `var item_details = ${JSON.stringify(Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`1:${i + 1}`, row])))}; var categories = {};`;
}

test("sync rejects unauthenticated callers before any network access", async () => {
  const handler = createSyncHandler({ ...options, fetcher: () => { throw new Error("must not call"); } });
  assert.equal((await handler(new Request("https://example.test", { method: "POST" }))).status, 401);
  assert.equal((await handler(new Request("https://example.test"))).status, 405);
});

test("scheduled sync applies one validated snapshot via a service-only RPC", async () => {
  const calls = [];
  const handler = createSyncHandler({ ...options, fetcher: async (url, init = {}) => {
    calls.push({ url, init });
    if (url.includes("/sync_state")) return Response.json([]);
    if (url === "https://www.rolimons.com/catalog") return new Response(html());
    if (url.includes("/rpc/apply_catalog")) return Response.json(3);
    throw new Error("Unexpected request");
  } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const apply = calls.find(call => call.url.includes("/rpc/apply_catalog"));
  assert.equal(JSON.parse(apply.init.body).p_items.length, 100);
  assert.equal(apply.init.headers.apikey, options.key);
  const source = calls.find(call => call.url === "https://www.rolimons.com/catalog");
  assert.equal(source.init.headers?.Origin, undefined);
  assert.equal(source.init.headers?.apikey, undefined);
});

test("upstream 429 records Retry-After without changing catalog or history", async () => {
  const writes = [];
  const handler = createSyncHandler({ ...options, fetcher: async (url, init = {}) => {
    if (url.includes("/sync_state") && init.method !== "PATCH") return Response.json([]);
    if (url.includes("/sync_state")) { writes.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); }
    if (url === "https://www.rolimons.com/catalog") return new Response("", { status: 429, headers: { "Retry-After": "900" } });
    throw new Error("Catalog must not be updated");
  } });
  const response = await handler(request());
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "900");
  assert.equal(writes[0].next_attempt_at, "2026-12-28T12:15:00.000Z");
});

test("stored backoff prevents another source request", async () => {
  let count = 0;
  const handler = createSyncHandler({ ...options, fetcher: async url => {
    count++;
    assert.ok(url.includes("/sync_state"));
    return Response.json([{ next_attempt_at: "2026-12-28T12:10:00Z" }]);
  } });
  assert.equal((await handler(request())).status, 429);
  assert.equal(count, 1);
});

test("changed upstream format preserves previous quotes and returns a safe error", async () => {
  const handler = createSyncHandler({ ...options, fetcher: async (url, init = {}) => {
    assert.ok(!url.includes("/rpc/apply_catalog"));
    if (url.includes("/sync_state")) return init.method === "PATCH" ? new Response(null, { status: 204 }) : Response.json([]);
    return new Response("<html>Changed markup</html>");
  } });
  const response = await handler(request());
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error, "SYNC_FAILED");
});

test("Retry-After accepts seconds or an HTTP date", () => {
  assert.equal(retryDelay("900", options.now()), 900);
  assert.equal(retryDelay("Mon, 28 Dec 2026 12:05:00 GMT", options.now()), 300);
  assert.equal(retryDelay("invalid", options.now()), 300);
});
