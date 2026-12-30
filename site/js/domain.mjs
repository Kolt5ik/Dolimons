import { validateBadges } from "./badge-data.mjs";

export const MAX_AMOUNT = 1_000_000_000_000_000;
const ID = /^[12]:[1-9]\d{0,15}$/;
const numberFormat = new Intl.NumberFormat("en-US");

export function formatNumber(value) {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : numberFormat.format(value);
}

export function compactNumber(value) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function effectiveValue(item) {
  return item.value ?? item.rap;
}

export function validateCatalog(data) {
  if (!data || !Number.isFinite(Date.parse(data.fetchedAt)) || !Array.isArray(data.items) ||
    data.items.length < 1 || data.items.length > 10000) throw new Error("Некорректный ответ каталога. Последний снимок сохранён.");
  const seen = new Set();
  const items = data.items.map(item => {
    if (!item || !ID.test(item.id) || seen.has(item.id) || typeof item.name !== "string" ||
      !item.name || item.name.length > 180 || typeof item.type !== "string" ||
      !["value", "rap", "price", "available", "premium"].every(key => item[key] === null || validAmount(item[key]))) {
      throw new Error("Источник вернул некорректную котировку. Последний снимок сохранён.");
    }
    seen.add(item.id);
    let image = "";
    try {
      const url = new URL(item.image);
      if (url.protocol === "https:" && /(^|\.)rbxcdn\.com$/.test(url.hostname)) image = url.href;
    } catch { /* Missing thumbnails use the local fallback. */ }
    return { ...item, image, acronym: typeof item.acronym === "string" ? item.acronym : "" };
  });
  return { items, fetchedAt: data.fetchedAt, live: data.live === true, source: data.source };
}

export function filterCatalog(items, filters = {}) {
  const search = (filters.search ?? "").trim().toLowerCase();
  const [field = "value", order = "desc"] = (filters.sort ?? "value-desc").split("-");
  const metric = item => field === "value" ? effectiveValue(item) : (item[field] ?? -1);
  return items.filter(item => {
    const value = effectiveValue(item);
    return (!search || `${item.name} ${item.acronym ?? ""} ${item.assetId ?? ""}`.toLowerCase().includes(search))
      && (!filters.type || item.type === filters.type)
      && (filters.demand === undefined || filters.demand === "" || item.demand === Number(filters.demand))
      && (filters.trend === undefined || filters.trend === "" || item.trend === Number(filters.trend))
      && (!filters.category || (filters.category === "rare" ? item.rare : item.projected))
      && (filters.min === undefined || filters.min === "" || (value !== null && value >= Number(filters.min)))
      && (filters.max === undefined || filters.max === "" || (value !== null && value <= Number(filters.max)));
  }).sort((a, b) => {
    const delta = field === "name" ? a.name.localeCompare(b.name) : metric(a) - metric(b);
    return (order === "asc" ? delta : -delta) || a.name.localeCompare(b.name);
  });
}

export function portfolioTotals(holdings, items) {
  const catalog = new Map(items.map(item => [item.id, item]));
  let value = 0, rap = 0, count = 0;
  for (const holding of holdings) {
    const item = catalog.get(holding.id);
    const itemValue = item ? effectiveValue(item) : null;
    const itemRap = item?.rap ?? null;
    count += holding.quantity;
    value = value === null || itemValue === null ? null : value + itemValue * holding.quantity;
    rap = rap === null || itemRap === null ? null : rap + itemRap * holding.quantity;
  }
  return {
    value: Number.isSafeInteger(value) ? value : null,
    rap: Number.isSafeInteger(rap) ? rap : null,
    count,
  };
}

export function setQuantity(holdings, id, quantity) {
  if (!ID.test(id) || !Number.isInteger(quantity) || quantity < 0 || quantity > 999) {
    throw new Error("Количество должно быть целым числом от 0 до 999.");
  }
  const next = holdings.filter(item => item.id !== id).map(item => ({ ...item }));
  if (quantity > 0) next.push({ id, quantity });
  if (next.length > 100) throw new Error("В одном профиле допускается до 100 разных предметов.");
  return next;
}

export function setWishlist(wishlist, id, enabled) {
  if (!ID.test(id)) throw new Error("Некорректный предмет Wishlist.");
  const next = wishlist.filter(value => value !== id);
  if (enabled) next.push(id);
  if (next.length > 60) throw new Error("В Wishlist допускается до 60 предметов.");
  return next;
}

export function inventoryPage(items, holdings, filters = {}, page = 1) {
  const quantities = new Map(holdings.map(item => [item.id, item.quantity]));
  const metric = item => filters.metric === "rap" ? item.rap : effectiveValue(item);
  const matches = filterCatalog(items.filter(item => quantities.has(item.id)), {
    search: filters.search, sort: filters.sort ?? "value-desc",
  }).filter(item => (!filters.min || (metric(item) !== null && metric(item) >= Number(filters.min)))
    && (!filters.max || (metric(item) !== null && metric(item) <= Number(filters.max))));
  const stacked = filters.stack !== false;
  const total = matches.reduce((sum, item) => sum + (stacked ? 1 : quantities.get(item.id)), 0);
  const pages = Math.max(1, Math.ceil(total / 30));
  const current = Math.min(pages, Math.max(1, Number.isInteger(page) ? page : 1));
  let skip = (current - 1) * 30;
  const entries = [];
  for (const item of matches) {
    const copies = stacked ? 1 : quantities.get(item.id);
    if (skip >= copies) { skip -= copies; continue; }
    const take = Math.min(copies - skip, 30 - entries.length);
    for (let index = 0; index < take; index++) entries.push({ item, quantity: stacked ? quantities.get(item.id) : 1 });
    skip = 0;
    if (entries.length === 30) break;
  }
  return { entries, total, pages, page: current };
}

function validAmount(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_AMOUNT;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(T.*Z)?$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.slice(0, 10);
}

export function validateProfile(input) {
  if (!input || typeof input !== "object") throw new Error("Некорректный профиль.");
  const username = String(input.username ?? "").trim();
  const displayName = String(input.displayName ?? "").trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new Error("Ник: 3–20 латинских букв, цифр или _.");
  if (!displayName || displayName.length > 40) throw new Error("Отображаемое имя: от 1 до 40 символов.");
  if (!Number.isInteger(input.avatar) || input.avatar < 0 || input.avatar > 5) throw new Error("Выберите аватар.");
  if (!["auto", "manual"].includes(input.chartMode)) throw new Error("Некорректный режим графика.");
  const robloxId = String(input.robloxId ?? "").trim();
  if (robloxId && (!/^[1-9]\d{0,14}$/.test(robloxId) || !Number.isSafeInteger(Number(robloxId)))) {
    throw new Error("Roblox ID должен быть положительным числом.");
  }
  if (!Array.isArray(input.holdings) || input.holdings.length > 100) throw new Error("Слишком большой инвентарь.");
  const seen = new Set();
  for (const holding of input.holdings) {
    if (!ID.test(holding.id) || !Number.isInteger(holding.quantity) ||
      holding.quantity < 1 || holding.quantity > 999 || seen.has(holding.id)) {
      throw new Error("Некорректный предмет или количество.");
    }
    seen.add(holding.id);
  }
  if (!Array.isArray(input.manualPoints) || input.manualPoints.length > 240) throw new Error("В графике допускается до 240 точек.");
  let previous = -Infinity;
  for (const point of input.manualPoints) {
    if (!validDate(point.at) || !validAmount(point.value) || !validAmount(point.rap) || Date.parse(point.at) <= previous) {
      throw new Error("Точки графика должны идти по времени и содержать неотрицательные целые значения.");
    }
    previous = Date.parse(point.at);
  }
  const badges = validateBadges(input.badges === undefined ? [] : input.badges);
  const tradeAdsCreated = input.tradeAdsCreated === undefined ? 0 : input.tradeAdsCreated;
  if (!Number.isSafeInteger(tradeAdsCreated) || tradeAdsCreated < 0 || tradeAdsCreated > 1000000000) {
    throw new Error("Trade Ads Created: целое число от 0 до 1 000 000 000.");
  }
  const wishlist = input.wishlist === undefined ? [] : input.wishlist;
  if (!Array.isArray(wishlist) || wishlist.length > 60 || wishlist.some(id => !ID.test(id)) ||
    new Set(wishlist).size !== wishlist.length) throw new Error("Некорректный список Wishlist.");
  return { username, displayName, avatar: input.avatar, robloxId, chartMode: input.chartMode,
    holdings: input.holdings.map(({ id, quantity }) => ({ id, quantity })),
    manualPoints: input.manualPoints.map(({ at, value, rap }) => ({ at, value, rap })), badges, wishlist: [...wishlist], tradeAdsCreated };
}

export function makeSnapshot(history, totals, at = new Date().toISOString()) {
  if (totals.value === null || totals.rap === null) return [...history];
  const last = history.at(-1);
  if (last && last.value === totals.value && last.rap === totals.rap && last.count === totals.count) return [...history];
  return [...history, { at, value: totals.value, rap: totals.rap, count: totals.count }];
}

export function parseManualPoints(text) {
  if (!text.trim()) return [];
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > 240) throw new Error("Максимум 240 точек графика.");
  const points = lines.map((line, index) => {
    const parts = line.split(",").map(part => part.trim());
    if (parts.length !== 3 || !/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2])) {
      throw new Error(`Строка ${index + 1}: нужен формат YYYY-MM-DD, Value, RAP.`);
    }
    return { at: parts[0], value: Number(parts[1]), rap: Number(parts[2]) };
  });
  validateProfile({ username: "check", displayName: "Check", avatar: 0, holdings: [],
    robloxId: "", chartMode: "manual", manualPoints: points });
  return points;
}

export function chartGeometry(points, width = 800, height = 300, range = null,
  { left = 62, right = 20, top = 20, bottom = 35 } = {}) {
  if (range && (!Number.isFinite(range.from) || !Number.isFinite(range.to) || range.from > range.to)) {
    throw new Error("Invalid chart range.");
  }
  const plotWidth = Math.max(1, width - left - right), plotHeight = Math.max(1, height - top - bottom);
  const values = points.flatMap(point => [point.value, point.rap]).filter(Number.isFinite);
  const peak = Math.max(1, ...values) * 1.05, roughStep = peak / 3;
  const magnitude = Math.max(1, 10 ** Math.floor(Math.log10(roughStep)));
  const tickStep = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude)
    .reduce((best, step) => Math.abs(step - roughStep) < Math.abs(best - roughStep) ? step : best);
  const minimum = 0, maximum = Math.ceil(peak / tickStep) * tickStep;
  const times = points.map(point => Date.parse(point.at));
  const first = range?.from ?? times[0] ?? 0, last = range?.to ?? times.at(-1) ?? 0;
  const series = field => points.filter(point => Number.isFinite(point[field])).map(point => ({
    x: left + (last === first ? 0.5 : (Date.parse(point.at) - first) / (last - first)) * plotWidth,
    y: top + (1 - point[field] / maximum) * plotHeight,
    value: point[field], at: point.at,
  }));
  const ticks = !points.length ? [] : (first === last ? [first] : [first, first + (last - first) / 2, last])
    .map(at => ({ at, x: left + (last === first ? .5 : (at - first) / (last - first)) * plotWidth }));
  return { width, height, left, top, plotWidth, plotHeight, minimum, maximum, tickStep,
    value: series("value"), rap: series("rap"), first, last, ticks };
}
