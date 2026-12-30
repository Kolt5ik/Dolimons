import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "../site/js/cloud.mjs";

const config = { supabaseUrl: "https://example.supabase.co", publishableKey: "sb_publishable_test" };
const userId = "11111111-1111-4111-8111-111111111111";
const profile = { username: "collector", displayName: "Collector", avatar: 0, robloxId: "",
  holdings: [], chartMode: "auto", manualPoints: [] };

test("cloud stays disabled without config and rejects secret keys", () => {
  assert.equal(createCloud({}).configured, false);
  assert.equal(createCloud({ ...config, publishableKey: "sb_secret_do_not_expose" }).configured, false);
  assert.equal(createCloud({ ...config, supabaseUrl: "http://untrusted.test" }).configured, false);
});

test("anonymous visitors cannot publish and no browser storage is needed for login", async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url.includes("/token")) return Response.json({ access_token: "access", refresh_token: "refresh",
      expires_in: 3600, user: { id: userId } });
    return Response.json([{ user_id: userId, data: profile }]);
  };
  const cloud = createCloud(config, fetcher);
  await assert.rejects(cloud.saveProfile(profile), /Войдите/);
  assert.equal(calls.length, 0);
  await cloud.signIn("owner@example.com", "long-test-password");
  await cloud.saveProfile(profile);
  const write = calls.find(call => call.url.includes("/profiles"));
  assert.equal(write.options.headers.Authorization, "Bearer access");
  assert.equal(JSON.parse(write.options.body).user_id, userId);
  assert.equal(cloud.currentUser().id, userId);
});

test("cloud errors are sanitized and signout clears the in-memory session", async () => {
  let mode = "login";
  const cloud = createCloud(config, async url => {
    if (mode === "login") return Response.json({ access_token: "access", refresh_token: "refresh",
      expires_in: 3600, user: { id: userId } });
    if (mode === "error") return Response.json({ detail: "private database stacktrace" }, { status: 500 });
    return new Response(null, { status: 204 });
  });
  await cloud.signIn("owner@example.com", "long-test-password");
  mode = "error";
  await assert.rejects(cloud.saveProfile(profile), error => !error.message.includes("stacktrace") && /недоступ/i.test(error.message));
  mode = "logout";
  await cloud.signOut();
  assert.equal(cloud.currentUser(), null);
});

test("public profile fetch rejects invalid ids before sending a request", async () => {
  const cloud = createCloud(config, () => { throw new Error("must not fetch"); });
  await assert.rejects(cloud.getProfile("not-a-uuid"), /профил/i);
});
