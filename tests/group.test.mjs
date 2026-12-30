import test from "node:test";
import assert from "node:assert/strict";
import { createGroupService, createGroupHandler } from "../supabase/functions/_shared/group.mjs";

const groupId = 34784746, username = "test_collector";
const item = { id: 18923295986, name: "Otis - Character", itemType: "Asset",
  creatorType: "Group", creatorTargetId: groupId, price: 90, itemRestrictions: [],
  totalQuantity: 0, unitsAvailableForConsumption: 0 };
const image = "https://tr.rbxcdn.com/test/150/150/Hat/Png";
const upstream = (calls, members = [{ group: { id: groupId }, role: { rank: 1 } }]) => async (url, options) => {
  calls.push({ url: String(url), options });
  if (String(url).includes("users.roblox.com")) return Response.json({ data: [{ id: 1234567, name: username }] });
  if (String(url).includes("groups.roblox.com")) return Response.json({ data: members });
  if (String(url).includes("catalog.roblox.com")) return Response.json({ data: [item,
    { ...item, id: 123, creatorTargetId: 999 }, { ...item, id: 124, creatorType: "User" }],
    nextPageCursor: "next+/=" });
  return Response.json({ data: [{ targetId: item.id, state: "Completed", imageUrl: image }] });
};

test("group membership resolves the username server-side, caches briefly and revokes on the next check", async () => {
  const calls = [], members = [{ group: { id: groupId }, role: { rank: 1 } }]; let now = 100000;
  const service = createGroupService(upstream(calls, members), () => now);
  const result = await service.membership(username);
  assert.deepEqual(result, { groupId, userId: 1234567, username, member: true, checkedAt: new Date(now).toISOString() });
  await service.membership(username.toUpperCase());
  assert.equal(calls.length, 2);
  members.length = 0; now += 60001;
  assert.equal((await service.membership(username)).member, false);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(call => !call.options.headers?.Cookie && !call.options.headers?.Authorization));
});

test("invalid usernames and cursors never reach Roblox", async () => {
  const service = createGroupService(() => { throw Error("must not fetch"); });
  await assert.rejects(service.membership("../admin"), error => error.status === 400);
  await assert.rejects(service.store("x".repeat(2049)), error => error.status === 400);
});

test("unknown, malformed and private memberships never imply membership", async () => {
  const missing = createGroupService(async () => Response.json({ data: [] }));
  await assert.rejects(missing.membership(username), error => error.status === 404);
  for (const reply of [Response.json({}), Response.json({ data: [{ group: { id: groupId } }] }),
    new Response("", { status: 403 })]) {
    const base = upstream([]);
    const service = createGroupService((url, options) => String(url).includes("groups.roblox.com") ? reply : base(url, options));
    await assert.rejects(service.membership(username), error => error.status === 502);
  }
});

test("UGC store filters both creator type and group ID, preserves real prices and does not invent stock", async () => {
  const calls = [], service = createGroupService(upstream(calls), () => 100000);
  const result = await service.store();
  assert.equal(result.groupId, groupId);
  assert.equal(result.items.length, 1);
  assert.deepEqual(result.items[0], { id: item.id, name: item.name, itemType: "Asset", price: 90,
    limited: false, remaining: null, total: null, image });
  assert.equal(result.nextCursor, "next+/=");
  const query = new URL(calls[0].url).searchParams;
  assert.equal(query.get("CreatorType"), "2");
  assert.equal(query.get("CreatorTargetId"), String(groupId));
  await service.store("next+/=");
  assert.equal(new URL(calls[2].url).searchParams.get("cursor"), "next+/=");
});

test("Limited stock and free prices retain zero; incomplete thumbnails use no untrusted URL", async () => {
  const limited = { ...item, price: 0, itemRestrictions: ["Limited"], totalQuantity: 100, unitsAvailableForConsumption: 0 };
  const service = createGroupService(async url => String(url).includes("catalog.roblox.com")
    ? Response.json({ data: [limited], nextPageCursor: null })
    : Response.json({ data: [{ targetId: item.id, state: "Completed", imageUrl: "https://evil.test/image" }] }));
  const result = await service.store();
  assert.equal(result.items[0].limited, true);
  assert.equal(result.items[0].price, 0);
  assert.equal(result.items[0].remaining, 0);
  assert.equal(result.items[0].total, 100);
  assert.equal(result.items[0].image, "");
});

test("rate limits back off without repeating upstream calls; errors never return a partial store", async () => {
  let calls = 0, now = 100000;
  const service = createGroupService(async () => { calls++; return new Response("", { status: 429, headers: { "Retry-After": "120" } }); }, () => now);
  await assert.rejects(service.store(), error => error.status === 429);
  await assert.rejects(service.store(), error => error.status === 429);
  assert.equal(calls, 1);
  now += 120001;
  await assert.rejects(service.store(), error => error.status === 429);
  assert.equal(calls, 2);
  const malformed = createGroupService(async () => Response.json({ data: [{ ...item, price: -1 }] }));
  await assert.rejects(malformed.store(), error => error.status === 502);
});

test("group handler enforces the configured origin, read-only methods and fixed group", async () => {
  const handler = createGroupHandler({ service: createGroupService(upstream([])), siteOrigin: "https://owner.github.io" });
  assert.equal((await handler(new Request("https://local/group?action=store", { headers: { Origin: "https://other.test" } }))).status, 403);
  assert.equal((await handler(new Request("https://local/group?action=store", { method: "POST" }))).status, 405);
  assert.equal((await handler(new Request("https://local/group?action=store&groupId=999"))).status, 400);
  const response = await handler(new Request(`https://local/group?action=membership&username=${username}`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://owner.github.io");
  assert.equal((await response.json()).member, true);
  const broken = createGroupHandler({ service: { store: () => { throw Error("private stack"); } } });
  const failed = await broken(new Request("https://local/group?action=store"));
  assert.equal(failed.status, 502);
  assert.ok(!(await failed.text()).includes("stack"));
});

test("group directory info exposes only the fixed group's public name, members and safe icon", async () => {
  const calls = []; let now = 100000;
  const service = createGroupService(async url => {
    calls.push(String(url));
    return String(url).includes("groups.roblox.com")
      ? Response.json({ id: groupId, name: "UGC Dev", description: "Public group", memberCount: 54, owner: { userId: 123 } })
      : Response.json({ data: [{ targetId: groupId, state: "Completed", imageUrl: image }] });
  }, () => now);
  assert.deepEqual(await service.info(), { groupId, name: "UGC Dev", description: "Public group",
    memberCount: 54, image, fetchedAt: new Date(now).toISOString() });
  await service.info();
  assert.equal(calls.length, 2);
  now += 120001; await service.info();
  assert.equal(calls.length, 4);
  assert.match(calls[1], /groups\/icons\?groupIds=34784746/);
  const response = await createGroupHandler({ service })(new Request("https://local/group?action=info"));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).memberCount, 54);
});

test("directory info rejects a foreign group or malformed count; bad artwork never hides valid metadata", async () => {
  for (const override of [{ id: 999 }, { memberCount: -1 }, { name: "" }]) {
    const service = createGroupService(async () => Response.json({ id: groupId, name: "UGC Dev", description: "", memberCount: 54, ...override }));
    await assert.rejects(service.info(), error => error.status === 502);
  }
  const service = createGroupService(async url => String(url).includes("groups.roblox.com")
    ? Response.json({ id: groupId, name: "UGC Dev", description: "<script>not HTML</script>", memberCount: 0 })
    : Response.json({ data: [{ targetId: groupId, state: "Completed", imageUrl: "https://evil.test/icon" }] }));
  const data = await service.info();
  assert.equal(data.image, "");
  assert.equal(data.memberCount, 0);
});
