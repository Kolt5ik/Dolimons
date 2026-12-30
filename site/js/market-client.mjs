import { validateCatalog } from "./domain.mjs";

export function createLocalMarketClient(fetcher = fetch, pageUrl = globalThis.location?.href) {
  const page = new URL(pageUrl);
  const available = ["localhost", "127.0.0.1"].includes(page.hostname);
  const endpoint = new URL("./api/market", page).href;
  return {
    available,
    async loadCatalog() {
      if (!available) return null;
      const response = await fetcher(endpoint, { signal: AbortSignal.timeout(30000), cache: "no-store" });
      if (!response.ok) throw Error("Источник котировок временно недоступен. Используются последние данные.");
      const data = await response.json(), catalog = validateCatalog(data);
      if (!catalog.live || catalog.source !== "https://www.rolimons.com/catalog" || catalog.items.length < 100 ||
        Date.parse(catalog.fetchedAt) > Date.now() + 60000) throw Error("Получены некорректные котировки; последние данные сохранены.");
      return { catalog, stale: data.stale === true, warning: data.warning === "SOURCE_UNAVAILABLE"
        ? "Источник котировок недоступен; показана последняя удачная версия."
        : data.warning === "CACHE_NOT_SAVED" ? "Не удалось записать серверный кэш котировок на диск." : "" };
    },
  };
}
