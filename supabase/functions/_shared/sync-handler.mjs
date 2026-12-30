import { timingSafeEqual } from "node:crypto";
import { parseCatalogPage, readLimitedText, retryDelay } from "./market.mjs";
export { retryDelay } from "./market.mjs";

const SOURCE = "https://www.rolimons.com/catalog";

export function createSyncHandler({ url, key, secret, fetcher = fetch, now = Date.now }) {
  const base = String(url ?? "").replace(/\/$/, "");
  async function db(path, method = "GET", body) {
    const response = await fetcher(`${base}/rest/v1/${path}`, {
      method, signal: AbortSignal.timeout(25000),
      headers: { apikey: key, "Content-Type": "application/json",
        ...(key.startsWith("ey") ? { Authorization: `Bearer ${key}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error("Database request failed.");
    return response.status === 204 ? null : response.json();
  }
  async function backoff(seconds, code) {
    await db("sync_state?singleton=eq.true", "PATCH", {
      next_attempt_at: new Date(now() + seconds * 1000).toISOString(), last_error_code: code,
    });
  }
  return async request => {
    const json = (body, status = 200, headers = {}) => Response.json(body, {
      status, headers: { "Cache-Control": "no-store", ...headers },
    });
    if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405, { Allow: "POST" });
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) || !key || !secret || secret.length < 32) {
      return json({ error: "SERVER_NOT_CONFIGURED" }, 503);
    }
    const encoder = new TextEncoder(), given = encoder.encode(request.headers.get("x-sync-secret") ?? ""), expected = encoder.encode(secret);
    if (given.byteLength !== expected.byteLength || !timingSafeEqual(given, expected)) return json({ error: "UNAUTHORIZED" }, 401);
    try {
      const state = await db("sync_state?select=next_attempt_at&singleton=eq.true");
      const until = Date.parse(state[0]?.next_attempt_at);
      if (Number.isFinite(until) && until > now()) return json({ error: "BACKOFF" }, 429, { "Retry-After": String(Math.ceil((until - now()) / 1000)) });
      const response = await fetcher(SOURCE, { signal: AbortSignal.timeout(25000) });
      if (!response.ok) {
        const delay = response.status === 429 ? retryDelay(response.headers.get("Retry-After"), now()) : response.status === 403 ? 3600 : 300;
        await backoff(delay, `SOURCE_HTTP_${response.status}`);
        return json({ error: "SOURCE_UNAVAILABLE" }, response.status === 429 ? 429 : 502, { "Retry-After": String(delay) });
      }
      const items = parseCatalogPage(await readLimitedText(response));
      if (items.length < 100 || items.length > 10000) throw new Error("Incomplete source response.");
      const snapshots = await db("rpc/apply_catalog", "POST", {
        p_items: items, p_as_of: new Date(now()).toISOString(), p_source: SOURCE,
      });
      return json({ items: items.length, portfolioSnapshots: snapshots });
    } catch {
      try { await backoff(900, "SYNC_FAILED"); } catch { /* A database outage must not erase the previous cache. */ }
      return json({ error: "SYNC_FAILED" }, 502);
    }
  };
}
