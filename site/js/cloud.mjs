import { validateProfile } from "./domain.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function publicKey(key) {
  if (typeof key !== "string") return false;
  if (key.startsWith("sb_publishable_")) return true;
  try { return JSON.parse(atob(key.split(".")[1])).role === "anon"; } catch { return false; }
}

export function createCloud(config = {}, fetcher = fetch) {
  const base = String(config.supabaseUrl ?? "").replace(/\/$/, "");
  const key = config.publishableKey ?? "";
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) && publicKey(key);
  let session = null, refreshing = null;
  function setSession(data) {
    if (!data.access_token || !data.refresh_token || !UUID.test(data.user?.id)) throw new Error("Сервис вернул некорректную сессию.");
    session = { access: data.access_token, refresh: data.refresh_token, user: { id: data.user.id },
      expires: Date.now() + Number(data.expires_in ?? 3600) * 1000 };
  }
  async function request(path, { method = "GET", body, auth = false, headers = {} } = {}) {
    if (!configured) throw new Error("Supabase ещё не настроен.");
    if (auth && !session) throw new Error("Войдите в аккаунт, чтобы сохранить профиль.");
    if (auth && session.expires < Date.now() + 60000 && !path.includes("/token")) {
      if (!refreshing) refreshing = request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST", body: { refresh_token: session.refresh },
      }).then(setSession).catch(() => { session = null; throw new Error("Сессия истекла. Войдите ещё раз."); }).finally(() => { refreshing = null; });
      await refreshing;
    }
    let response;
    try {
      response = await fetcher(`${base}${path}`, {
        method, signal: AbortSignal.timeout(20000),
        headers: { apikey: key, "Content-Type": "application/json",
          ...(auth ? { Authorization: `Bearer ${session.access}` } : {}), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch { throw new Error("Нет соединения с Supabase. Ввод не потерян; результат сохранения не подтверждён."); }
    if (!response.ok) {
      if (response.status === 409) throw new Error("Этот ник уже занят. Выберите другой.");
      if (response.status === 429) throw new Error("Слишком много запросов. Подождите перед повтором.");
      if (response.status >= 500) throw new Error("Сервис временно недоступен. Попробуйте позже.");
      if (response.status === 401 || response.status === 403) throw new Error("Нет доступа. Проверьте вход и настройки проекта.");
      throw new Error("Запрос отклонён. Проверьте данные, подтверждение почты и настройки базы.");
    }
    if (response.status === 204) return null;
    return response.json();
  }
  const api = {
    configured,
    currentUser: () => session?.user ?? null,
    async signIn(email, password) {
      setSession(await request("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } }));
    },
    async signUp(email, password) {
      const data = await request("/auth/v1/signup", { method: "POST", body: { email, password } });
      if (data.access_token) { setSession(data); return true; }
      return false;
    },
    async signOut() {
      try { if (session) await request("/auth/v1/logout?scope=local", { method: "POST", auth: true }); }
      finally { session = null; }
    },
    async loadCatalog() {
      const rows = await request("/rest/v1/market_cache?select=items,as_of,source&singleton=eq.true");
      const row = rows[0];
      if (!row?.as_of || !Array.isArray(row.items) || !row.items.length) return null;
      return { items: row.items, fetchedAt: row.as_of, source: row.source, live: true };
    },
    async creatorId() {
      const rows = await request("/rest/v1/site_creator?select=user_id&singleton=eq.true");
      return rows[0]?.user_id ?? null;
    },
    async getProfile(id) {
      if (!UUID.test(id)) throw new Error("Некорректная ссылка профиля.");
      const [rows, history, creator] = await Promise.all([
        request(`/rest/v1/profiles?select=user_id,data,updated_at&user_id=eq.${id}`),
        request(`/rest/v1/portfolio_history?select=at,value,rap,count&user_id=eq.${id}&order=at.desc&limit=1000`),
        api.creatorId(),
      ]);
      if (!rows.length) return null;
      return { id, profile: validateProfile(rows[0].data), history: history.reverse(),
        creator: creator === id, own: session?.user.id === id, demo: false };
    },
    async saveProfile(profile) {
      if (!session) throw new Error("Войдите в аккаунт, чтобы сохранить профиль.");
      const data = validateProfile(profile);
      const rows = await request("/rest/v1/profiles?on_conflict=user_id", {
        method: "POST", auth: true, headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: { user_id: session.user.id, data },
      });
      return validateProfile(rows[0].data);
    },
    async listProfiles(search = "", offset = 0) {
      const query = search.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20);
      const [rows, creator] = await Promise.all([
        request(`/rest/v1/profiles?select=user_id,data&order=updated_at.desc&limit=60&offset=${Math.max(0, offset)}${query ? `&username=ilike.*${encodeURIComponent(query)}*` : ""}`),
        api.creatorId(),
      ]);
      return rows.map(row => ({ id: row.user_id, profile: validateProfile(row.data), creator: creator === row.user_id }));
    },
    async team() {
      const [creator, staff] = await Promise.all([api.creatorId(), request("/rest/v1/site_staff?select=user_id,role")]);
      const ids = [...new Set([creator, ...staff.map(row => row.user_id)].filter(id => UUID.test(id)))];
      if (!ids.length) return [];
      const rows = await request(`/rest/v1/profiles?select=user_id,data&user_id=in.(${ids.join(",")})`);
      return rows.map(row => ({ id: row.user_id, profile: validateProfile(row.data), creator: row.user_id === creator,
        role: row.user_id === creator ? "Creator" : staff.find(s => s.user_id === row.user_id)?.role }))
        .sort((a, b) => Number(b.creator) - Number(a.creator));
    },
  };
  return api;
}
