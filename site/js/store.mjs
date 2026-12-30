import { validateProfile, portfolioTotals, makeSnapshot } from "./domain.mjs";

const KEY = "limited-studio.draft.v1";

export function createDemo(items, now = new Date().toISOString()) {
  const names = ["Dominus Infernus", "Valkyrie Helm", "Blackvalk", "Super Super Happy Face", "Sparkle Time Fedora", "Clockwork's Shades"];
  const holdings = names.map(name => items.find(item => item.name === name))
    .filter(Boolean).map(item => ({ id: item.id, quantity: 1 }));
  const totals = portfolioTotals(holdings, items);
  const value = totals.value ?? 70000000, rap = totals.rap ?? 2000000;
  const levels = [0.36, 0.37, 0.40, 0.42, 0.40, 0.48, 0.53, 0.55, 0.52, 0.59, 0.65, 0.68,
    0.64, 0.71, 0.75, 0.82, 0.79, 0.85, 0.88, 0.86, 0.91, 0.94, 0.98, 1];
  const manualPoints = levels.map((level, index) => ({
    at: new Date(Date.parse(now) - (levels.length - index - 1) * 7 * 86400000).toISOString().slice(0, 10),
    value: Math.round(value * level), rap: Math.round(rap * (level * 0.8 + 0.2)),
  }));
  return {
    profile: { username: "demo_collector", displayName: "Local Preview", avatar: 0,
      robloxId: "", holdings, chartMode: "manual", manualPoints },
    history: makeSnapshot([], totals, now), warning: "",
  };
}

export function loadDraft(storage, items) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return createDemo(items);
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.history) || data.history.length > 10000) throw new Error("Invalid draft.");
    const profile = validateProfile(data.profile);
    const history = data.history.map(point => {
      if (!Number.isFinite(Date.parse(point.at)) ||
        ![point.value, point.rap, point.count].every(value => Number.isSafeInteger(value) && value >= 0)) {
        throw new Error("Invalid history.");
      }
      return { at: point.at, value: point.value, rap: point.rap, count: point.count };
    });
    return { profile, history, warning: "" };
  } catch {
    return { ...createDemo(items), warning: "Локальный черновик не прочитан. Исходные данные не удалены; пока открыт пример." };
  }
}

export function loadPreviewDraft(storage, items, pageUrl) {
  const page = new URL(pageUrl);
  if (!["http:", "https:"].includes(page.protocol) || !["127.0.0.1", "localhost"].includes(page.hostname)) return null;
  return loadDraft(storage, items);
}

export function saveDraft(storage, draft, expectedProfile = null) {
  const profile = validateProfile(draft.profile);
  if (expectedProfile) {
    let current;
    try { current = validateProfile(JSON.parse(storage.getItem(KEY)).profile); } catch { /* Explicit saves retain the existing recovery path. */ }
    if (current && JSON.stringify(current) !== JSON.stringify(validateProfile(expectedProfile))) {
      throw new Error("Профиль изменён в другой вкладке. Обновите его перед сохранением; ваш ввод не удалён.");
    }
  }
  try {
    const raw = storage.getItem?.(KEY);
    if (raw) {
      try { JSON.parse(raw); } catch { storage.setItem(`${KEY}.recovery`, raw); }
    }
    storage.setItem(KEY, JSON.stringify({ version: 1, profile, history: draft.history }));
  } catch {
    throw new Error("Не удалось сохранить черновик в браузере. Данные на экране остаются доступны.");
  }
}

export function withDraftLock(operation) {
  return globalThis.navigator?.locks?.request
    ? globalThis.navigator.locks.request(KEY, operation) : Promise.resolve().then(operation);
}

export function recordMarketHistory(storage, current, items, at = new Date().toISOString()) {
  return withDraftLock(() => {
    let latest = current;
    try {
      if (storage.getItem(KEY)) {
        latest = loadDraft(storage, items);
        if (latest.warning) return { draft: current, warning: "История цен не записана: исходный черновик повреждён и не изменён." };
      }
    } catch { return { draft: current, warning: "История цен не сохранена: хранилище браузера недоступно." }; }
    if (!Number.isFinite(Date.parse(at)) || Date.parse(at) <= Date.parse(latest.history.at(-1)?.at)) {
      return { draft: latest, warning: "" };
    }
    const history = makeSnapshot(latest.history, portfolioTotals(latest.profile.holdings, items), at);
    if (history.length === latest.history.length) return { draft: latest, warning: "" };
    // shortcut: keep all 10,000 saved points; move history to a database before this limit is reached.
    if (history.length > 10000) return { draft: latest, warning: "История достигла 10 000 точек. Новая оценка не сохранена; старые точки оставлены." };
    const next = { ...latest, history };
    try { saveDraft(storage, next, latest.profile); return { draft: next, warning: "" }; }
    catch (error) { return { draft: next, warning: error.message }; }
  });
}
