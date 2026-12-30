import test from "node:test";
import assert from "node:assert/strict";
import { createGroupClient } from "../site/js/group-client.mjs";

test("group client works under a local subpath and never treats another group's response as valid", async () => {
  let target;
  const api = createGroupClient({}, async url => {
    target = new URL(url);
    return Response.json({ groupId: 999, items: [], nextCursor: null, fetchedAt: new Date().toISOString() });
  }, "http://127.0.0.1:4175/preview/?build=test#/ugc");
  await assert.rejects(api.store(), /некоррект/i);
  assert.equal(target.pathname, "/preview/api/group");
  assert.equal(target.searchParams.get("action"), "store");
});

test("membership response is bound to the requested username, not editable robloxId or cached profile data", async () => {
  const membership = { groupId: 34784746, username: "someone_else", member: true,
    userId: 12, checkedAt: new Date().toISOString() };
  const api = createGroupClient({}, async () => Response.json(membership), "http://localhost:4175/");
  await assert.rejects(api.membership("test_collector"), /некоррект/i);
  membership.username = "test_collector";
  assert.equal((await api.membership("TEST_COLLECTOR")).member, true);
});

test("static hosting without a group function shows a useful error without fetching or issuing a badge", async () => {
  const api = createGroupClient({}, () => { throw Error("must not fetch"); }, "https://example.github.io/dolimons/");
  await assert.rejects(api.membership("test_collector"), /Supabase group/);
});

test("cloud group reads use only the public key; untrusted artwork is removed", async () => {
  let request;
  const api = createGroupClient({ connected: true, supabaseUrl: "https://test.supabase.co", publishableKey: "public" },
    async (url, options) => {
      request = { url, options };
      return Response.json({ groupId: 34784746, items: [{ id: 1, name: "<script>", itemType: "Asset",
        price: 0, limited: false, remaining: null, total: null, image: "https://evil.test/image" }],
        nextCursor: null, fetchedAt: new Date().toISOString() });
    }, "https://example.test/");
  const page = await api.store();
  assert.equal(page.items[0].image, "");
  assert.equal(page.items[0].price, 0);
  assert.equal(request.options.headers.apikey, "public");
  assert.equal(request.options.headers.Authorization, undefined);
  assert.match(request.url, /^https:\/\/test.supabase.co\/functions\/v1\/group\?/);
});

test("directory info validates names and member counts before rendering, and keeps zero members", async () => {
  const data = { groupId: 34784746, name: "UGC Dev", description: "Public group",
    memberCount: 0, image: "https://evil.test/icon", fetchedAt: new Date().toISOString() };
  let action;
  const api = createGroupClient({}, async url => {
    action = new URL(url).searchParams.get("action");
    return Response.json(data);
  }, "http://127.0.0.1:4175/");
  assert.equal((await api.info()).memberCount, 0);
  assert.equal((await api.info()).image, "");
  assert.equal(action, "info");
  data.memberCount = -1;
  await assert.rejects(api.info(), /некоррект/i);
  data.memberCount = 54; data.name = "";
  await assert.rejects(api.info(), /некоррект/i);
});
