function failure(status) {
  const error = new Error("Avatar is temporarily unavailable.");
  error.status = status;
  return error;
}

export function createAvatarResolver(fetcher = fetch, now = Date.now) {
  // shortcut: cache is per warm worker; use a shared/batched cache for a large public directory.
  const cache = new Map(), pending = new Map();
  let backoffUntil = 0;
  async function json(url, options = {}) {
    const response = await fetcher(url, { ...options, signal: AbortSignal.timeout(10000) });
    if (response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"));
      backoffUntil = now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 300) * 1000;
    }
    if (!response.ok) throw failure(response.status === 429 ? 429 : 502);
    return response.json();
  }
  return async username => {
    if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,20}$/.test(username)) throw failure(400);
    const key = username.toLowerCase();
    if (cache.get(key)?.until > now()) return cache.get(key).data;
    if (backoffUntil > now()) throw failure(429);
    if (pending.has(key)) return pending.get(key);
    const operation = (async () => {
      const users = await json("https://users.roblox.com/v1/usernames/users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
      });
      const user = users.data?.[0];
      if (!user) throw failure(404);
      if (!Number.isSafeInteger(user.id) || user.id <= 0 ||
        !/^[A-Za-z0-9_]{1,20}$/.test(user.name)) throw failure(502);
      const thumbnails = await json(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${user.id}&size=420x420&format=Png&isCircular=false`);
      const image = thumbnails.data?.find(item => item.targetId === user.id);
      if (!image || image.state !== "Completed") throw failure(503);
      let url;
      try { url = new URL(image.imageUrl); } catch { throw failure(502); }
      if (url.protocol !== "https:" || !/(^|\.)rbxcdn\.com$/.test(url.hostname)) throw failure(502);
      const data = { userId: user.id, username: user.name, imageUrl: url.href, fetchedAt: new Date(now()).toISOString() };
      if (cache.size >= 100) cache.delete(cache.keys().next().value);
      cache.set(key, { data, until: now() + 60000 });
      return data;
    })();
    pending.set(key, operation);
    try { return await operation; } finally { pending.delete(key); }
  };
}

export function createAvatarHandler({ resolve = createAvatarResolver(), siteOrigin = null } = {}) {
  return async request => {
    const origin = request.headers.get("Origin");
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (siteOrigin !== null) {
      try {
        if (new URL(siteOrigin).origin !== siteOrigin) throw new Error();
      } catch { return Response.json({ error: "AVATAR_NOT_CONFIGURED" }, { status: 503 }); }
      if (origin && origin !== siteOrigin) return Response.json({ error: "ORIGIN_NOT_ALLOWED" }, { status: 403 });
      headers["Access-Control-Allow-Origin"] = siteOrigin;
      headers["Access-Control-Allow-Headers"] = "apikey, content-type";
      headers["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "GET") return Response.json({ error: "METHOD_NOT_ALLOWED" }, { status: 405, headers });
    try {
      const data = await resolve(new URL(request.url).searchParams.get("username"));
      return Response.json(data, { headers });
    } catch (error) {
      const status = [400, 404, 429, 503].includes(error.status) ? error.status : 502;
      return Response.json({ error: status === 404 ? "PLAYER_NOT_FOUND" : status === 400 ? "INVALID_USERNAME" : "AVATAR_UNAVAILABLE" },
        { status, headers: { ...headers, ...(status === 429 ? { "Retry-After": "60" } : {}) } });
    }
  };
}
