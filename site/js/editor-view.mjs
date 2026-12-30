import { el, icon, button, field, itemImage } from "./dom.mjs";
import { validateProfile, parseManualPoints, portfolioTotals, formatNumber, setQuantity } from "./domain.mjs";

export function editorView(profile, items, actions, { demo = false } = {}) {
  let draft = structuredClone(profile);
  const username = el("input", { name: "username", value: draft.username, required: true, minlength: 3,
    maxlength: 20, pattern: "[A-Za-z0-9_]{3,20}", autocomplete: "username" });
  const displayName = el("input", { name: "displayName", value: draft.displayName, required: true, maxlength: 40 });
  const tradeAds = el("input", { type: "number", name: "tradeAdsCreated", value: draft.tradeAdsCreated ?? 0,
    required: true, min: 0, max: 1000000000, step: 1 });
  const mode = el("select", { name: "mode" }, el("option", { value: "auto" }, "Automatic · Market Value / RAP"),
    el("option", { value: "manual" }, "Manual · Custom chart"));
  mode.value = draft.chartMode;
  const points = el("textarea", { name: "history", spellcheck: "false",
    "aria-label": "Manual history CSV", rows: 10, maxlength: 24000 },
    draft.manualPoints.map(point => `${point.at.slice(0, 10)}, ${point.value}, ${point.rap}`).join("\n"));
  const error = el("div", { class: "form-error", role: "alert" });
  const inventory = el("div", { class: "editor-inventory" });
  const manualBox = el("div", {},
    el("p", { class: "muted small" }, "Постановочный график. Одна строка: дата YYYY-MM-DD, Value, RAP. До 240 точек. Текущие Value и RAP профиля считаются по инвентарю, а не по ручным точкам."),
    el("div", { class: "button-group" },
      ...[["Growth", "growth"], ["Decline", "decline"], ["Spike", "spike"]].map(([label, type]) =>
        button(label, () => preset(type), "button small"))),
    field("Chart points (CSV)", points));
  const pricingHelp = el("p", { class: "muted small" }, "Стоимость каждого предмета умножается на его количество. Падение Value предмета уменьшает Value профиля; RAP считается отдельно. Режим меняет только график.");
  const save = el("button", { class: "button primary", type: "submit" }, icon("check"), demo ? "Save Local Profile" : "Publish Changes");
  const summary = el("div");
  const form = el("form", {},
    el("div", { class: "editor-layout" },
      el("section", { class: "editor-panel panel" }, el("h2", {}, icon("user"), "Profile Settings"),
        el("div", { class: "field-pair" }, field("Roblox Username", username), field("Display Name", displayName)),
        field("Trade Ads Created", tradeAds, "Виртуальный счётчик объявлений. Определяет автоматические DoliBadges за 10 / 100 / 1 000 / 10 000 объявлений."),
        el("p", { class: "small muted" }, "Скин берётся из Roblox по Username и обновляется примерно раз в минуту. Display Name на выбор аватара не влияет."),
        field("Chart mode", mode), pricingHelp, manualBox),
      el("section", { class: "editor-panel panel" }, el("div", { class: "section-heading" },
        el("h2", {}, icon("box"), "Inventory")),
        el("p", { class: "muted small" }, "Для добавления: меню аккаунта → Добавить лимитки. Здесь можно изменить количество и удалить предметы."),
        inventory)),
    error,
    el("div", { class: "save-bar" }, summary, el("div", { class: "button-group" },
      el("a", { href: "#/profile/me", class: "button" }, "View Profile"), save)));
  function changed(markPending = true) {
    draft.username = username.value; draft.displayName = displayName.value;
    draft.chartMode = mode.value;
    draft.tradeAdsCreated = tradeAds.value === "" ? NaN : Number(tradeAds.value);
    try { draft.manualPoints = parseManualPoints(points.value); } catch { /* Keep valid points until the CSV is corrected. */ }
    if (markPending) actions.pending?.(structuredClone(draft));
    summary.replaceChildren(el("strong", {}, `${formatNumber(portfolioTotals(draft.holdings, items).count)} collectibles`),
      el("p", {}, demo ? "Local draft · visible only in this browser" : "Changes are published only after saving"));
    manualBox.hidden = mode.value !== "manual";
  }
  function drawInventory() {
    inventory.replaceChildren(...draft.holdings.map(holding => {
      const item = items.find(i => i.id === holding.id);
      const quantity = el("input", { type: "number", min: 1, max: 999, step: 1, required: true, value: holding.quantity,
        "aria-label": `Quantity of ${item?.name ?? holding.id}`, onInput: event => {
          const value = Number(event.target.value);
          if (event.target.validity.valid && Number.isInteger(value)) { holding.quantity = value; changed(); }
        } });
      return el("div", { class: "editor-item" }, itemImage(item ?? { name: holding.id }),
        el("div", { class: "editor-item-name" }, el("strong", {}, item?.name ?? holding.id),
          el("small", {}, `Value ${formatNumber(item?.value ?? item?.rap)}`)),
        quantity,
        el("button", { type: "button", class: "icon-button", "aria-label": `Remove ${item?.name ?? holding.id}`,
          onClick: () => { draft.holdings = setQuantity(draft.holdings, holding.id, 0); drawInventory(); changed(); } }, icon("trash")));
    }));
    if (!draft.holdings.length) inventory.append(el("p", { class: "muted small" }, "Your inventory is empty. Add items from the catalog."));
  }
  function preset(type) {
    const totals = portfolioTotals(draft.holdings, items);
    const value = totals.value ?? 1000000, rap = totals.rap ?? 500000;
    const scales = type === "decline" ? [1.8, 1.75, 1.7, 1.6, 1.45, 1.4, 1.25, 1]
      : type === "spike" ? [.4, .45, .48, .5, 1.8, .9, .95, 1] : [.3, .35, .4, .48, .6, .75, .85, 1];
    points.value = scales.map((scale, index) => `${new Date(Date.now() - (7 - index) * 7 * 86400000).toISOString().slice(0, 10)}, ${Math.round(value * scale)}, ${Math.round(rap * scale)}`).join("\n");
    changed();
  }
  form.addEventListener("input", changed);
  form.addEventListener("change", changed);
  form.addEventListener("submit", async event => {
    event.preventDefault(); error.textContent = ""; save.disabled = true;
    try {
      draft.manualPoints = parseManualPoints(points.value);
      if (mode.value === "manual" && !draft.manualPoints.length) throw new Error("Добавьте хотя бы одну точку ручного графика.");
      await actions.save(validateProfile({ ...draft, username: username.value, displayName: displayName.value,
        chartMode: mode.value, tradeAdsCreated: Number(tradeAds.value) }));
    } catch (cause) { error.textContent = cause.message; error.scrollIntoView({ block: "center" }); }
    finally { save.disabled = false; }
  });
  drawInventory();
  changed(false);
  return el("section", {},
    el("div", { class: "page-heading" }, el("div", {}, el("h1", {}, "Profile Studio"),
      el("p", {}, "Build your inventory. Shape your portfolio.")),
      el("span", { class: `tag ${demo ? "demo" : ""}` }, demo ? "Local editor" : "Your profile")),
    demo ? el("div", { class: "info-banner" }, "Локальный профиль сохраняется в этом браузере. Цены обновляет локальный сервер; для публичных ссылок нужен подключённый Supabase.") : null,
    form);
}
