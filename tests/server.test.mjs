import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStaticServer } from "../tools/serve.mjs";

test("static server supports a Pages subpath and never serves outside site root", async t => {
  const root = await mkdtemp(join(tmpdir(), "limited-studio-test-"));
  await mkdir(join(root, "site"));
  await writeFile(join(root, "site", "index.html"), "<h1>Catalog</h1>");
  await writeFile(join(root, "secret.txt"), "private");
  await writeFile(join(root, "site", ".env"), "private");
  await writeFile(join(root, "site", "banner.jpg"), new Uint8Array([255, 216, 255, 217]));
  const server = createStaticServer({ root: join(root, "site"), base: "/preview/" });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true });
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${origin}/preview/`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Catalog/);
  assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal((await fetch(`${origin}/preview/%2e%2e/secret.txt`)).status, 404);
  assert.equal((await fetch(`${origin}/preview/.env`)).status, 404);
  assert.equal((await fetch(`${origin}/preview/banner.jpg`)).headers.get("content-type"), "image/jpeg");
  assert.equal((await fetch(`${origin}/preview/`, { method: "POST" })).status, 405);
});

test("local market route preserves JSON, no-store, security headers and works under a subpath", async t => {
  const requests = [];
  const server = createStaticServer({ base: "/preview/", marketHandler: async request => {
    requests.push(request);
    return Response.json({ live: true, items: [] }, { headers: { "Cache-Control": "no-store" } });
  } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/preview/api/market`;
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { live: true, items: [] });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.status, 200); assert.equal(await head.text(), "");
  assert.equal(requests[1].method, "HEAD");
  assert.equal((await fetch(url, { method: "POST" })).status, 405);
  assert.equal(requests.length, 2);
});
