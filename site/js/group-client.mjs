export function createGroupClient({ supabaseUrl = "", publishableKey = "", connected = false } = {},
  fetcher = fetch, pageUrl = globalThis.location?.href) {
  const page = new URL(pageUrl);
  const endpoint = connected ? `${supabaseUrl.replace(/\/$/, "")}/functions/v1/group`
    : ["localhost", "127.0.0.1"].includes(page.hostname) ? new URL("./api/group", page).href : "";
  const invalid = () => new Error("Roblox вернул некорректные данные группы.");
  function publicImage(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && /(^|\.)rbxcdn\.com$/.test(url.hostname)) return url.href;
    } catch { /* Missing thumbnails retain the local placeholder. */ }
    return "";
  }
  async function request(params) {
    if (!endpoint) throw Error("Для проверки группы и UGC подключите функцию Supabase group.");
    const response = await fetcher(`${endpoint}?${new URLSearchParams(params)}`, {
      headers: connected ? { apikey: publishableKey } : {}, signal: AbortSignal.timeout(22000),
    });
    if (!response.ok) throw Error(response.status === 404 && params.action === "membership" ? "Roblox username не найден."
      : response.status === 429 ? "Roblox ограничил запросы. Повторите проверку позже."
        : params.action === "membership" ? "Публичное членство UGC Dev временно не удалось проверить."
          : "Данные UGC Dev временно недоступны.");
    const data = await response.json();
    if (data.groupId !== 34784746) throw invalid();
    return data;
  }
  return {
    async info() {
      const data = await request({ action: "info" });
      if (typeof data.name !== "string" || !data.name || data.name.length > 100 ||
        typeof data.description !== "string" || data.description.length > 5000 ||
        !Number.isSafeInteger(data.memberCount) || data.memberCount < 0 || data.memberCount > 1e15 ||
        !Number.isFinite(Date.parse(data.fetchedAt))) throw invalid();
      return { ...data, image: publicImage(data.image) };
    },
    async membership(username) {
      const data = await request({ action: "membership", username });
      if (typeof data.member !== "boolean" || typeof data.username !== "string" ||
        data.username.toLowerCase() !== username.toLowerCase() ||
        !Number.isSafeInteger(data.userId) || data.userId <= 0 || !Number.isFinite(Date.parse(data.checkedAt))) throw invalid();
      return data;
    },
    async store(cursor = "") {
      const data = await request({ action: "store", ...(cursor ? { cursor } : {}) });
      if (!Array.isArray(data.items) || data.items.length > 120 || !Number.isFinite(Date.parse(data.fetchedAt)) ||
        (data.nextCursor !== null && (typeof data.nextCursor !== "string" || data.nextCursor.length > 2048))) throw invalid();
      const amount = value => value === null || (Number.isSafeInteger(value) && value >= 0 && value <= 1e15);
      data.items = data.items.map(item => {
        if (!Number.isSafeInteger(item.id) || item.id <= 0 || typeof item.name !== "string" || !item.name || item.name.length > 180 ||
          !["Asset", "Bundle"].includes(item.itemType) || typeof item.limited !== "boolean" ||
          ![item.price, item.remaining, item.total].every(amount)) throw invalid();
        return { ...item, image: publicImage(item.image) };
      });
      return data;
    },
  };
}
