const GROUP_ID = 34784746;
const validId = id => Number.isSafeInteger(id) && id > 0;
const amount = value => Number.isSafeInteger(value) && value >= 0 && value <= 1e15;
const failure = status => Object.assign(new Error("Public Roblox group data unavailable."), { status });
function publicImage(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && /(^|\.)rbxcdn\.com$/.test(url.hostname)) return url.href;
  } catch { /* Invalid or unavailable artwork uses a local placeholder. */ }
  return "";
}

export function createGroupService(fetcher = fetch, now = Date.now) {
  // shortcut: bounded cache/backoff is per worker; add shared rate limiting before a large public launch.
  const cache = new Map(), pending = new Map();
  let backoffUntil = 0;
  async function json(url, options = {}) {
    const response = await fetcher(url, { ...options, redirect: "error", signal: AbortSignal.timeout(10000) });
    if (response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"));
      backoffUntil = now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 120) * 1000;
    }
    if (!response.ok) throw failure(response.status === 429 ? 429 : 502);
    return response.json();
  }
  async function cached(key, ttl, load) {
    if (cache.get(key)?.until > now()) return cache.get(key).data;
    if (backoffUntil > now()) throw failure(429);
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 10) throw failure(429);
    const operation = load().then(data => {
      if (cache.size >= 100) cache.delete(cache.keys().next().value);
      cache.set(key, { data, until: now() + ttl });
      return data;
    });
    pending.set(key, operation);
    try { return await operation; } finally { pending.delete(key); }
  }
  return {
    async info() {
      return cached("info", 120000, async () => {
        const group = await json(`https://groups.roblox.com/v1/groups/${GROUP_ID}`);
        if (group.id !== GROUP_ID || typeof group.name !== "string" || !group.name || group.name.length > 100 ||
          typeof group.description !== "string" || group.description.length > 5000 || !amount(group.memberCount)) throw failure(502);
        let image = "";
        try {
          const thumbs = await json(`https://thumbnails.roblox.com/v1/groups/icons?groupIds=${GROUP_ID}&size=150x150&format=Png&isCircular=false`);
          const thumb = thumbs.data?.find(row => row.targetId === GROUP_ID && row.state === "Completed");
          image = publicImage(thumb?.imageUrl);
        } catch { /* Public group details remain usable when its icon is pending. */ }
        return { groupId: GROUP_ID, name: group.name, description: group.description,
          memberCount: group.memberCount, image, fetchedAt: new Date(now()).toISOString() };
      });
    },
    async membership(username) {
      if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,20}$/.test(username)) throw failure(400);
      return cached(`member:${username.toLowerCase()}`, 60000, async () => {
        const users = await json("https://users.roblox.com/v1/usernames/users", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }),
        });
        if (!Array.isArray(users.data)) throw failure(502);
        const user = users.data[0];
        if (!user) throw failure(404);
        if (!validId(user.id) || typeof user.name !== "string" ||
          user.name.toLowerCase() !== username.toLowerCase()) throw failure(502);
        const groups = await json(`https://groups.roblox.com/v2/users/${user.id}/groups/roles?includeLocked=false&includeNotificationPreferences=false&discoveryType=0`);
        if (!Array.isArray(groups.data) || groups.data.length > 1000) throw failure(502);
        const membership = groups.data.find(row => row?.group?.id === GROUP_ID);
        if (membership && (!Number.isInteger(membership.role?.rank) || membership.role.rank < 1 || membership.role.rank > 255)) throw failure(502);
        return { groupId: GROUP_ID, userId: user.id, username: user.name,
          member: Boolean(membership), checkedAt: new Date(now()).toISOString() };
      });
    },
    async store(cursor = "") {
      if (typeof cursor !== "string" || cursor.length > 2048) throw failure(400);
      return cached(`store:${cursor}`, 120000, async () => {
        const url = new URL("https://catalog.roblox.com/v2/search/items/details");
        url.search = new URLSearchParams({ CreatorType: "2", CreatorTargetId: String(GROUP_ID),
          SortType: "3", limit: "30", IncludeNotForSale: "true", ...(cursor ? { cursor } : {}) });
        const page = await json(url.href);
        if (!Array.isArray(page.data) || page.data.length > 120 ||
          (page.nextPageCursor != null && (typeof page.nextPageCursor !== "string" || page.nextPageCursor.length > 2048))) throw failure(502);
        const seen = new Set();
        const items = page.data.filter(row => row?.creatorType === "Group" && row.creatorTargetId === GROUP_ID).map(row => {
          if (!validId(row.id) || typeof row.name !== "string" || !row.name || row.name.length > 180 ||
            !["Asset", "Bundle"].includes(row.itemType) || (row.price != null && !amount(row.price))) throw failure(502);
          const key = `${row.itemType}:${row.id}`;
          if (seen.has(key)) throw failure(502);
          seen.add(key);
          const limited = (row.itemRestrictions ?? []).some(tag => ["Limited", "LimitedUnique"].includes(tag)) ||
            (amount(row.totalQuantity) && row.totalQuantity > 0);
          return { id: row.id, name: row.name, itemType: row.itemType, price: row.price ?? null, limited,
            remaining: limited && amount(row.unitsAvailableForConsumption) ? row.unitsAvailableForConsumption : null,
            total: limited && amount(row.totalQuantity) && row.totalQuantity > 0 ? row.totalQuantity : null, image: "" };
        });
        for (const type of ["Asset", "Bundle"]) {
          const selected = items.filter(item => item.itemType === type);
          if (!selected.length) continue;
          try {
            const ids = selected.map(item => item.id).join(",");
            const endpoint = type === "Asset" ? `assets?assetIds=${ids}` : `bundles/thumbnails?bundleIds=${ids}`;
            const thumbnails = await json(`https://thumbnails.roblox.com/v1/${endpoint}&size=150x150&format=Png&isCircular=false`);
            for (const item of selected) {
              const thumb = thumbnails.data?.find(row => row.targetId === item.id && row.state === "Completed");
              if (!thumb) continue;
              item.image = publicImage(thumb.imageUrl);
            }
          } catch { /* A thumbnail failure must not hide real product data. */ }
        }
        return { groupId: GROUP_ID, items, nextCursor: page.nextPageCursor ?? null, fetchedAt: new Date(now()).toISOString() };
      });
    },
  };
}

export function createGroupHandler({ service = createGroupService(), siteOrigin = null } = {}) {
  return async request => {
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (siteOrigin !== null) {
      try { if (new URL(siteOrigin).origin !== siteOrigin) throw Error(); }
      catch { return Response.json({ error: "GROUP_NOT_CONFIGURED" }, { status: 503, headers }); }
      if (request.headers.get("Origin") && request.headers.get("Origin") !== siteOrigin) {
        return Response.json({ error: "ORIGIN_NOT_ALLOWED" }, { status: 403, headers });
      }
      Object.assign(headers, { "Access-Control-Allow-Origin": siteOrigin, "Access-Control-Allow-Headers": "apikey, content-type",
        "Access-Control-Allow-Methods": "GET, OPTIONS" });
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "GET") return Response.json({ error: "METHOD_NOT_ALLOWED" }, { status: 405, headers });
    try {
      const params = new URL(request.url).searchParams, action = params.get("action");
      if ([...params.keys()].some(key => !["action", "username", "cursor"].includes(key))) throw failure(400);
      const data = action === "membership" ? await service.membership(params.get("username"))
        : action === "store" ? await service.store(params.get("cursor") ?? "")
          : action === "info" ? await service.info() : null;
      if (!data) throw failure(400);
      return Response.json(data, { headers });
    } catch (error) {
      const status = [400, 404, 429, 503].includes(error.status) ? error.status : 502;
      return Response.json({ error: status === 400 ? "INVALID_GROUP_REQUEST" : status === 404 ? "PLAYER_NOT_FOUND" : "GROUP_UNAVAILABLE" },
        { status, headers: { ...headers, ...(status === 429 ? { "Retry-After": "120" } : {}) } });
    }
  };
}
