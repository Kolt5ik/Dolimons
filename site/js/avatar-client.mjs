export function createAvatarUpdater({ supabaseUrl = "", publishableKey = "", connected = false } = {}) {
  const endpoint = connected
    ? `${supabaseUrl.replace(/\/$/, "")}/functions/v1/avatar`
    : ["127.0.0.1", "localhost"].includes(location.hostname) ? new URL("./api/avatar", location.href.split("#")[0]).href : "";
  const cache = new Map(), pending = new Map();
  const message = status => status === 404 ? "Roblox username не найден"
    : status === 429 ? "Roblox ограничил запросы; повторим позже"
      : "Аватар Roblox временно недоступен";
  async function resolve(username) {
    const key = username.toLowerCase();
    if (cache.get(key)?.until > Date.now()) return cache.get(key).data;
    if (pending.has(key)) return pending.get(key);
    const operation = (async () => {
      const response = await fetch(`${endpoint}?username=${encodeURIComponent(username)}`, {
        headers: connected ? { apikey: publishableKey } : {}, signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(message(response.status));
      const data = await response.json();
      const image = new URL(data.imageUrl);
      if (image.protocol !== "https:" || !/(^|\.)rbxcdn\.com$/.test(image.hostname) ||
        !Number.isSafeInteger(data.userId) || !Number.isFinite(Date.parse(data.fetchedAt))) {
        throw new Error("Roblox вернул некорректный аватар");
      }
      cache.set(key, { data, until: Date.now() + 60000 });
      return data;
    })();
    pending.set(key, operation);
    try { return await operation; } finally { pending.delete(key); }
  }
  return async () => {
    const images = [...document.querySelectorAll("img[data-avatar-username]")];
    const usernames = [...new Set(images.map(image => image.dataset.avatarUsername).filter(Boolean))];
    await Promise.allSettled(usernames.map(async username => {
      let data, error;
      try {
        if (!endpoint) throw new Error("Для живого аватара подключите функцию Supabase avatar");
        data = await resolve(username);
      } catch (cause) { error = cause.message; }
      for (const image of document.querySelectorAll("img[data-avatar-username]")) {
        if (image.dataset.avatarUsername !== username) continue;
        const status = image.closest(".avatar-stage")?.querySelector(".avatar-status");
        if (data) {
          image.src = data.imageUrl;
          image.title = `Roblox: ${data.username} · ${new Date(data.fetchedAt).toLocaleTimeString()}`;
          image.dataset.robloxId = data.userId;
          if (status) { status.textContent = `Roblox · @${data.username}`; status.dataset.state = "loaded"; }
          for (const link of document.querySelectorAll("a[data-avatar-link]")) {
            if (link.dataset.avatarLink === username) {
              link.href = `https://www.roblox.com/users/${data.userId}/profile`;
              link.removeAttribute("aria-disabled");
            }
          }
        } else {
          image.title = error;
          if (status) { status.textContent = error; status.dataset.state = "error"; }
        }
      }
    }));
  };
}
