import { el, icon, uiIcon, button, field, itemImage, emptyState } from "./dom.mjs";
import { inventoryPage, formatNumber } from "./domain.mjs";

function rareMarker(item) {
  return item.rare ? el("span", { class: "rare-marker", title: "Rare", "aria-label": "Rare" }, icon("diamond")) : null;
}

export function wishlistView(record, items, actions) {
  const selected = record.profile.wishlist ?? [];
  const grid = el("div", { class: "wishlist-grid", tabindex: 0, "aria-label": "Wishlist items" });
  for (const id of selected) {
    const item = items.find(item => item.id === id);
    if (!item) continue;
    grid.append(el("article", { class: "item-card wishlist-card" },
      el("h3", {}, button(item.name, () => actions.details(item), "item-title")),
      el("button", { class: "item-thumbnail", type: "button", "aria-label": `View ${item.name}`,
        onClick: () => actions.details(item) }, itemImage(item), rareMarker(item)),
      el("div", { class: "item-stats" }, el("dl", {},
        ...[["RAP", item.rap], ["Value", item.value]].map(([label, value]) =>
          el("div", { class: "item-stat" }, el("dt", {}, label),
            el("dd", { class: label === "Value" ? "rap-text" : "" }, formatNumber(value))))))));
  }
  if (!selected.length) grid.append(el("p", { class: "muted small wishlist-empty" }, "Your Wishlist is empty."));
  return el("section", { class: "profile-wishlist" },
    el("div", { class: "section-heading" }, el("h2", {}, "Wishlist")), grid);
}

function inventoryCard(item, quantity, actions) {
  return el("article", { class: "item-card inventory-card" },
    el("h3", {}, button(item.name, () => actions.details(item), "item-title")),
    el("button", { class: "item-thumbnail", type: "button", "aria-label": `View ${item.name}`,
      onClick: () => actions.details(item) }, itemImage(item), rareMarker(item),
      quantity > 1 ? el("span", { class: "quantity-tag" }, `×${quantity}`) : null),
    el("div", { class: "item-stats" },
      el("dl", {}, ...[["RAP", item.rap], ["Value", item.value], ["UAID", null]].map(([label, value]) =>
        el("div", { class: "item-stat", title: label === "UAID" ? "Virtual copies do not have real Roblox UAIDs." : null },
          el("dt", {}, label), el("dd", {}, formatNumber(value))))),
      el("div", { class: "inventory-owner-since muted" }, "Owner Since", el("span", {}, "—")),
      button("Item Page", () => actions.details(item), "button primary inventory-item-page")));
}

export function inventoryView(record, items, actions) {
  let page = 1;
  const filters = { search: "", sort: "value-desc", metric: "value", min: "", max: "", stack: true };
  const results = el("div");
  const search = el("input", { type: "search", placeholder: "Search inventory", "aria-label": "Search inventory" });
  const sort = el("select", { "aria-label": "Sort inventory" },
    ...[["value-desc", "Highest Value"], ["value-asc", "Lowest Value"], ["rap-desc", "Highest RAP"], ["name-asc", "Name A–Z"]]
      .map(([value, text]) => el("option", { value }, text)));
  const metric = el("select", { "aria-label": "Inventory filter" },
    el("option", { value: "value" }, "Value"), el("option", { value: "rap" }, "RAP"));
  const min = el("input", { type: "number", min: 0, step: 1, "aria-label": "Minimum inventory value" });
  const max = el("input", { type: "number", min: 0, step: 1, "aria-label": "Maximum inventory value" });
  const stacked = el("input", { type: "checkbox", checked: true, "aria-label": "Stack Hoards" });
  const root = el("section", { class: "profile-inventory" },
    el("div", { class: "section-heading" }, el("h2", {}, "Inventory")),
    el("div", { class: "inventory-tabs" }, el("span", {}, "Limiteds"),
      button([uiIcon("history"), "Inventory History"], actions.history, "button primary pill")),
    el("label", { class: "stack-control" }, "Stack Hoards ", stacked),
    el("div", { class: "inventory-filter-grid" },
      field("Sort By", sort), field("Filter", metric), field("Min", min), field("Max", max), field("Search", search)), results);
  function update() {
    Object.assign(filters, { search: search.value, sort: sort.value, metric: metric.value,
      min: min.value, max: max.value, stack: stacked.checked });
    page = 1; draw();
  }
  for (const control of [search, min, max]) control.addEventListener("input", update);
  for (const control of [sort, metric, stacked]) control.addEventListener("change", update);
  function pagination(data) {
    const nav = el("nav", { class: "pagination", "aria-label": "Inventory pages" });
    const go = target => { page = target; draw(); };
    nav.append(el("button", { type: "button", disabled: data.page === 1, "aria-label": "Previous inventory page",
      onClick: () => go(data.page - 1) }, "◀"));
    const numbers = [...new Set([1, 2, 3, 4, 5, data.page - 1, data.page, data.page + 1, data.pages])]
      .filter(number => number > 0 && number <= data.pages).sort((a, b) => a - b);
    numbers.forEach((number, index) => {
      if (index && number - numbers[index - 1] > 1) nav.append(el("span", {}, "…"));
      nav.append(el("button", { type: "button", "aria-label": `Inventory page ${number}`,
        "aria-current": number === data.page ? "page" : null, onClick: () => go(number) }, number));
    });
    nav.append(el("button", { type: "button", disabled: data.page === data.pages, "aria-label": "Next inventory page",
      onClick: () => go(data.page + 1) }, "▶"));
    return nav;
  }
  function draw() {
    const data = inventoryPage(items, record.profile.holdings, filters, page);
    const grid = el("div", { class: "catalog-grid inventory-grid" },
      data.entries.map(row => inventoryCard(row.item, row.quantity, actions)));
    if (!data.total) grid.append(emptyState("No collectibles found", filters.search
      ? "Try another search or filter." : "Open your account menu → Добавить лимитки."));
    results.replaceChildren(...(data.pages > 1 ? [pagination(data), grid] : [grid]));
    const missing = record.profile.holdings.filter(holding => !items.some(item => item.id === holding.id));
    if (missing.length) results.prepend(el("p", { class: "error-banner" }, `${missing.length} item(s) have no quote. Their value is not counted as zero.`));
  }
  root.updateMarket = next => { items = next; draw(); };
  draw();
  return root;
}
