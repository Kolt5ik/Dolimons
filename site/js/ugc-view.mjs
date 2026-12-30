import { el, button, itemImage, emptyState } from "./dom.mjs";
import { formatNumber } from "./domain.mjs";

export function ugcView(page, actions, { limited = false } = {}) {
  let items = [...page.items], cursor = page.nextCursor;
  const search = el("input", { type: "search", placeholder: "Search UGC Dev items", "aria-label": "Search UGC Dev items" });
  const grid = el("div", { class: "catalog-grid ugc-grid" });
  const count = el("p", { class: "muted small", role: "status" });
  const error = el("p", { class: "form-error", role: "alert" });
  const more = button("Load more", async () => {
    more.disabled = true; error.textContent = "";
    try {
      const next = await actions.loadMore(cursor);
      const known = new Set(items.map(item => `${item.itemType}:${item.id}`));
      items.push(...next.items.filter(item => !known.has(`${item.itemType}:${item.id}`)));
      cursor = next.nextCursor; draw();
    } catch (cause) { error.textContent = cause.message; }
    finally { more.disabled = false; }
  }, "button primary");
  const root = el("section", { class: "ugc-page" },
    el("div", { class: "page-heading" }, el("div", {}, el("h1", {}, limited ? "New UGC Limiteds" : "New UGC Items"),
      el("p", {}, "Only by UGC Dev · Roblox community 34784746")),
      el("a", { href: "https://www.roblox.com/communities/34784746/UGC-Dev#!/store",
        class: "button primary", target: "_blank", rel: "noopener noreferrer" }, "Group Store")),
    el("div", { class: "ugc-filters button-group" },
      el("a", { href: "#/ugc", class: `button pill ${limited ? "" : "primary"}`, "aria-current": !limited ? "page" : null }, "All UGC"),
      el("a", { href: "#/ugc?limited=1", class: `button pill ${limited ? "primary" : ""}`, "aria-current": limited ? "page" : null }, "UGC Limiteds")),
    el("label", { class: "search-wrap" }, search), count, grid, error,
    el("div", { class: "catalog-bottom" }, more),
    el("p", { class: "muted small ugc-source" }, `Roblox catalog checked ${new Date(page.fetchedAt).toLocaleString("en-GB")}. Prices are in Robux; ordinary UGC items have no limited stock.`));
  search.addEventListener("input", draw);
  function draw() {
    const query = search.value.trim().toLowerCase();
    const matched = items.filter(item => (!limited || item.limited) && item.name.toLowerCase().includes(query));
    count.textContent = `${matched.length} shown · ${items.length} loaded${cursor ? " · more available" : ""}`;
    grid.replaceChildren(...matched.map(item => {
      const href = `https://www.roblox.com/${item.itemType === "Bundle" ? "bundles" : "catalog"}/${item.id}`;
      return el("article", { class: "item-card ugc-card" },
        el("h2", {}, el("a", { href, class: "item-title", title: item.name, target: "_blank", rel: "noopener noreferrer" }, item.name)),
        el("a", { href, class: "item-thumbnail", target: "_blank", rel: "noopener noreferrer" }, itemImage(item),
          item.limited ? el("span", { class: "ugc-limited-label" }, "LIMITED") : null),
        el("div", { class: "item-stats" }, el("dl", {},
          ...[["Price", item.price === 0 ? "Free" : formatNumber(item.price)],
            ["Remaining", item.limited ? formatNumber(item.remaining) : "Not limited"],
            ["Total", item.limited ? formatNumber(item.total) : "—"]].map(([label, value]) =>
            el("div", { class: "item-stat" }, el("dt", {}, label), el("dd", {}, value)))),
          el("p", { class: "ugc-creator" }, "By UGC Dev")));
    }));
    if (!matched.length) grid.append(emptyState(limited ? "No UGC Limiteds found" : "No UGC items found",
      limited ? "This group's loaded products are ordinary UGC. Select All UGC to see them." : "Try another search or open the group store."));
    more.hidden = !cursor;
  }
  draw();
  return root;
}
