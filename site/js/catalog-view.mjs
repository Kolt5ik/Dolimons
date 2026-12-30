import { el, icon, button, itemImage, field, openDialog, emptyState } from "./dom.mjs";
import { filterCatalog, formatNumber, effectiveValue } from "./domain.mjs";

export function itemCard(item, actions, quantity = 0) {
  const stats = [["Price", item.price], ["RAP", item.rap], ["Value", effectiveValue(item)],
    ["Available", item.available], ["Premium", item.premium]];
  const imageButton = el("button", { class: "item-thumbnail", type: "button",
    "aria-label": `View ${item.name}`, onClick: () => actions.details(item) }, itemImage(item));
  if (item.rare) imageButton.append(el("span", { class: "item-tags", title: "Rare item" }, icon("diamond")));
  if (quantity) imageButton.append(el("span", { class: "quantity-tag" }, actions.wishMode ? "Wishlist" : `×${quantity}`));
  const actionLabel = count => actions.wishMode ? (count ? "Remove from Wishlist" : "Add to Wishlist") : count ? "Add another" : "Add to inventory";
  const add = actions.add ? button([icon("plus"), actionLabel(quantity)], async event => {
    const control = event.currentTarget; control.disabled = true;
    try {
      const count = await actions.add(item);
      if (Number.isInteger(count)) {
        let tag = imageButton.querySelector(".quantity-tag");
        if (count && !tag) { tag = el("span", { class: "quantity-tag" }); imageButton.append(tag); }
        if (count) tag.textContent = actions.wishMode ? "Wishlist" : `×${count}`;
        else tag?.remove();
        control.replaceChildren(icon("plus"), document.createTextNode(actionLabel(count)));
      }
    } catch (error) { actions.error?.(error); }
    finally { control.disabled = false; }
  }, "item-add") : null;
  return el("article", { class: "item-card" },
    el("h2", {}, button(item.name, () => actions.details(item), "item-title")),
    imageButton,
    el("div", { class: "item-stats" }, el("dl", {}, stats.map(([label, value]) =>
      el("div", { class: "item-stat" }, el("dt", {}, label),
        el("dd", { class: label === "Value" ? "value-text" : "" }, formatNumber(value)))))),
    add);
}

function selectFilter(name, label, choices, value, onChange) {
  const id = `filter-${name}`;
  const select = el("select", { id, "aria-label": label, onChange: event => onChange(event.target.value) },
    choices.map(([key, title]) => el("option", { value: key }, title)));
  select.value = value ?? "";
  return el("div", { class: "filter-select" }, el("label", { for: id, class: "sr-only" }, label), select);
}

export function catalogView(items, actions, initial = {}, holdings = []) {
  let filters = { sort: "value-desc", ...initial }, page = 1;
  const perPage = 30;
  const results = el("div");
  const counts = new Map(holdings.map(item => [item.id, item.quantity]));
  const cardActions = { ...actions, add: actions.add ? async item => {
    const count = await actions.add(item);
    if (Number.isInteger(count)) counts.set(item.id, count);
    return count;
  } : null };
  const root = el("section", { class: `catalog-page ${actions.selecting ? "selection-mode" : ""}` },
    el("div", { class: actions.selecting ? "page-heading" : "sr-only" }, el("div", {},
      el("h1", {}, actions.wishMode ? "Edit Wishlist" : actions.selecting ? "Add Limiteds" : "Roblox Limiteds Catalog"),
      el("p", {}, actions.wishMode ? "Выберите предметы для Wishlist. На стоимость инвентаря они не влияют." : actions.selecting ? "Выберите лимитку и количество — предмет появится в вашем виртуальном инвентаре." : "Browse limited items, valuations and market statistics.")),
      el("span", { class: "tag" }, `${formatNumber(items.length)} items`)));
  function update(name, value) {
    filters[name] = value;
    page = 1;
    actions.filters?.(filters);
    drawResults();
  }
  const controls = el("div", { class: "filter-grid" },
    selectFilter("sort", "Sort items", [
      ["value-desc", "Highest Value"], ["value-asc", "Lowest Value"], ["rap-desc", "Highest RAP"],
      ["rap-asc", "Lowest RAP"], ["price-asc", "Lowest Price"], ["price-desc", "Highest Price"], ["name-asc", "Name A–Z"],
    ], filters.sort, value => update("sort", value)),
    selectFilter("type", "Item Types", [["", "Item Types"], ...[...new Set(items.map(i => i.type))].sort().map(type => [type, type])],
      filters.type, value => update("type", value)),
    selectFilter("demand", "Demand", [["", "Demand"], ["4", "Amazing"], ["3", "High"], ["2", "Normal"], ["1", "Low"], ["0", "Terrible"], ["-1", "Unassigned"]],
      filters.demand, value => update("demand", value)),
    selectFilter("trend", "Trend", [["", "Trend"], ["0", "Fluctuating"], ["1", "Rising"], ["2", "Stable"], ["3", "Lowering"], ["4", "Unstable"]],
      filters.trend, value => update("trend", value)),
    selectFilter("category", "Categories", [["", "Categories"], ["rare", "Rare items"], ["projected", "Projected"]],
      filters.category, value => update("category", value)),
    button([icon("settings"), " Range Filters"], showRanges));
  const search = el("input", { type: "search", placeholder: "Search",
    "aria-label": "Search catalog", value: filters.search ?? "", onInput: event => update("search", event.target.value) });
  root.append(controls, el("label", { class: "search-wrap" }, icon("search"), search), results);
  function showRanges() {
    const min = el("input", { type: "number", min: 0, max: 1e15, step: 1, value: filters.min ?? "", placeholder: "No minimum" });
    const max = el("input", { type: "number", min: 0, max: 1e15, step: 1, value: filters.max ?? "", placeholder: "No maximum" });
    const error = el("p", { class: "form-error", role: "alert" });
    const form = el("form", {}, el("p", { class: "muted" }, "Filter by Value (or RAP for unvalued items)."),
      el("div", { class: "field-pair" }, field("Minimum Value", min), field("Maximum Value", max)), error,
      el("button", { class: "button primary", type: "submit" }, "Apply filters"));
    const dialog = openDialog("Range Filters", form);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (min.value && max.value && Number(min.value) > Number(max.value)) { error.textContent = "Minimum must not exceed maximum."; return; }
      filters.min = min.value; filters.max = max.value;
      page = 1; actions.filters?.(filters); drawResults(); dialog.close();
    });
  }
  function pagination(total) {
    const pages = Math.max(1, Math.ceil(total / perPage));
    const go = number => { page = number; drawResults(); root.scrollIntoView({ block: "start", behavior: "instant" }); };
    const nav = el("nav", { class: "pagination", "aria-label": "Catalog pages" });
    nav.append(el("button", { type: "button", "aria-label": "Previous page", disabled: page === 1, onClick: () => go(page - 1) }, "‹"));
    const visible = [...new Set([1, 2, 3, 4, 5, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    visible.forEach((number, index) => {
      if (index && number - visible[index - 1] > 1) nav.append(el("span", {}, "…"));
      nav.append(el("button", { type: "button", "aria-label": `Page ${number}`,
        "aria-current": number === page ? "page" : null, onClick: () => go(number) }, number));
    });
    nav.append(el("button", { type: "button", "aria-label": "Next page", disabled: page === pages, onClick: () => go(page + 1) }, "›"));
    return nav;
  }
  function drawResults() {
    const matched = filterCatalog(items, filters);
    page = Math.min(page, Math.max(1, Math.ceil(matched.length / perPage)));
    const grid = el("div", { class: "catalog-grid" }, matched.slice((page - 1) * perPage, page * perPage)
      .map(item => itemCard(item, cardActions, counts.get(item.id))));
    if (!matched.length) grid.append(emptyState("No items found", "Try a different search or clear the filters."));
    results.replaceChildren(...[
      el("div", { class: "results-bar" }, pagination(matched.length),
        el("span", { class: "result-count", role: "status" }, `${formatNumber(matched.length)} items · Page ${page}`)),
      Object.values(filters).some(v => v !== "" && v !== "value-desc" && v !== undefined)
        ? el("div", { class: "active-filters" }, "Filters active", button("Clear all", () => {
          filters = { sort: "value-desc" }; actions.filters?.(filters);
           root.replaceWith(catalogView(items, actions, filters,
             [...counts].map(([id, quantity]) => ({ id, quantity }))));
        }, "text-button")) : null,
    grid, el("div", { class: "catalog-bottom" }, pagination(matched.length)),
    ].filter(Boolean));
  }
  root.updateMarket = next => { items = next; drawResults(); };
  drawResults();
  return root;
}
