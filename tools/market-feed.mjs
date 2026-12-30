import { readFile, writeFile, mkdir, rename, unlink, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { parseCatalogPage, readLimitedText, retryDelay } from "../supabase/functions/_shared/market.mjs";
import { validateCatalog } from "../site/js/domain.mjs";

const SOURCE = "https://www.rolimons.com/catalog", INTERVAL = 300000;
const CACHE_FILE = fileURLToPath(new URL("../.cache/market.json", import.meta.url));

export function createMarketHandler({ fetcher = fetch, now = Date.now, cacheFile = CACHE_FILE } = {}) {
  // shortcut: request coalescing/backoff is per process; use a shared limiter for multiple public workers.
  let cached = null, loaded = false, pending = null, retryAt = 0, sourceFailed = false, cacheFailed = false;
  function validate(data) {
    const catalog = validateCatalog(data);
    if (catalog.items.length < 100 || !catalog.live || catalog.source !== SOURCE ||
      Date.parse(catalog.fetchedAt) > now() + 60000) throw Error("Invalid market snapshot.");
    return catalog;
  }
  async function update() {
    if (!loaded) {
      loaded = true;
      if (cacheFile) try {
        if ((await stat(cacheFile)).size > 5 * 1024 * 1024) throw Error("Cache too large.");
        cached = validate(JSON.parse(await readFile(cacheFile, "utf8")));
        retryAt = Date.parse(cached.fetchedAt) + INTERVAL;
      } catch { /* An absent or invalid private cache never replaces the bundled snapshot. */ }
    }
    if (now() < retryAt) return;
    retryAt = now() + INTERVAL;
    try {
      const response = await fetcher(SOURCE, { signal: AbortSignal.timeout(25000), redirect: "error" });
      if (!response.ok) {
        const delay = response.status === 429 ? retryDelay(response.headers.get("Retry-After"), now())
          : response.status === 403 ? 3600 : 300;
        retryAt = now() + Math.max(300, delay) * 1000;
        sourceFailed = true;
        return;
      }
      const next = validate({ source: SOURCE, fetchedAt: new Date(now()).toISOString(), live: true,
        items: parseCatalogPage(await readLimitedText(response)) });
      cached = next; sourceFailed = false;
      if (cacheFile) {
        const temporary = `${cacheFile}.${randomUUID()}.tmp`;
        try {
          await mkdir(dirname(cacheFile), { recursive: true });
          await writeFile(temporary, JSON.stringify(next), { flag: "wx" });
          await rename(temporary, cacheFile);
          cacheFailed = false;
        } catch (error) {
          cacheFailed = true;
          if (error.code !== "EEXIST") await unlink(temporary).catch(() => {});
        }
      }
    } catch {
      sourceFailed = true;
      retryAt = now() + 900000;
    }
  }
  return async request => {
    const headers = { "Cache-Control": "no-store" };
    if (!["GET", "HEAD"].includes(request.method)) {
      return Response.json({ error: "METHOD_NOT_ALLOWED" }, { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
    }
    if (new URL(request.url).search) return Response.json({ error: "INVALID_MARKET_REQUEST" }, { status: 400, headers });
    if (!pending) pending = update().finally(() => { pending = null; });
    await pending;
    const seconds = Number.isFinite(retryAt) ? Math.max(1, Math.ceil((retryAt - now()) / 1000)) : 86400;
    headers["Retry-After"] = String(seconds);
    if (!cached) return Response.json({ error: "MARKET_UNAVAILABLE" }, { status: 503, headers });
    return Response.json({ ...cached, stale: sourceFailed || now() - Date.parse(cached.fetchedAt) >= INTERVAL,
      warning: sourceFailed ? "SOURCE_UNAVAILABLE" : cacheFailed ? "CACHE_NOT_SAVED" : null }, { headers });
  };
}
