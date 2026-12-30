import test from "node:test";
import assert from "node:assert/strict";
import { createAvatarResolver, createAvatarHandler } from "../supabase/functions/_shared/avatar.mjs";

const image = "https://tr.rbxcdn.com/30DAY-Avatar-Test/420/420/Avatar/Png/noFilter";
function fetcher(calls, state = "Completed", imageUrl = image) {
  return async (url, options) => {
    calls.push({ url, options });
    return url.includes("users.roblox.com")
      ? Response.json({ data: [{ id: 1234567, name: "test_collector", requestedUsername: "test_collector" }] })
      : Response.json({ data: [{ targetId: 1234567, state, imageUrl }] });
  };
}

test("avatar resolves a public username and refreshes the real full-body thumbnail after a minute", async () => {
  const calls = []; let now = 100000;
  const resolve = createAvatarResolver(fetcher(calls), () => now);
  const first = await resolve("test_collector");
  assert.equal(first.userId, 1234567);
  assert.equal(first.imageUrl, image);
  assert.match(calls[1].url, /users\/avatar\?userIds=1234567/);
  assert.match(calls[1].url, /420x420/);
  await resolve("TEST_COLLECTOR");
  assert.equal(calls.length, 2);
  now += 60001;
  await resolve("test_collector");
  assert.equal(calls.length, 4);
  assert.equal(calls[0].options.headers.Cookie, undefined);
});

test("invalid username causes no external request", async () => {
  const resolve = createAvatarResolver(() => { throw new Error("must not fetch"); });
  await assert.rejects(resolve("../admin?url=http://localhost"), error => error.status === 400);
});

test("unknown users and pending thumbnails are not replaced with somebody else's avatar", async () => {
  const missing = createAvatarResolver(async () => Response.json({ data: [] }));
  await assert.rejects(missing("missing_user"), error => error.status === 404);
  const pending = createAvatarResolver(fetcher([], "Pending"));
  await assert.rejects(pending("test_collector"), error => error.status === 503);
});

test("avatar resolver rejects non-Roblox image origins", async () => {
  const resolve = createAvatarResolver(fetcher([], "Completed", "https://attacker.example/avatar.png"));
  await assert.rejects(resolve("test_collector"), error => error.status === 502);
});

test("avatar handler supports only the configured browser origin and sanitizes errors", async () => {
  const handler = createAvatarHandler({ siteOrigin: "https://owner.github.io",
    resolve: async () => { throw new Error("internal server stack"); } });
  const blocked = await handler(new Request("https://example.test/avatar?username=test_collector", {
    headers: { Origin: "https://other.example" },
  }));
  assert.equal(blocked.status, 403);
  const response = await handler(new Request("https://example.test/avatar?username=test_collector", {
    headers: { Origin: "https://owner.github.io" },
  }));
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://owner.github.io");
  assert.equal(response.status, 502);
  assert.ok(!(await response.text()).includes("stack"));
});
