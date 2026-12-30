import { el, icon, uiIcon, button, creatorBadge, emptyState, avatarImage, openDialog } from "./dom.mjs";
import { portfolioTotals, formatNumber } from "./domain.mjs";
import { chartView } from "./chart.mjs";
import { badgesStrip } from "./badges-view.mjs";
import { inventoryView, wishlistView } from "./inventory-view.mjs";

function profileStat(label, value, symbol, className = "") {
  return el("div", { class: `profile-stat ${symbol === "status" && value === "Online" ? "status-active" : ""}` }, uiIcon(symbol),
    el("dl", {}, el("dt", {}, label), el("dd", { class: className }, value)));
}

export function profileView(record, items, actions) {
  const { profile, history = [], creator = false, demo = false, own = false } = record;
  const totals = portfolioTotals(profile.holdings, items);
  const manual = profile.chartMode === "manual";
  const subtitle = el("p", { class: "profile-subtitle" }, "Roblox Player Profile");
  const heading = el("div", { class: "profile-heading page-heading" },
    el("div", {},
      el("div", { class: "profile-name" }, el("h1", {}, profile.displayName),
        el("a", { target: "_blank", rel: "noopener noreferrer", "data-avatar-link": profile.username,
          "aria-disabled": "true", "aria-label": "View public Roblox profile" }, uiIcon("external")),
        creator ? creatorBadge(demo) : null),
      subtitle),
      el("div", { class: "button-group profile-actions" },
        el("a", { class: "button primary pill", href: "#/blank/recent-trades" }, "Recent Trades"),
        el("a", { class: "button primary pill", href: "#/blank/trade-ads" }, uiIcon("trade-ads"), "Trade Ads"),
        button([uiIcon("history"), "History"], showHistory, "button primary pill")));
  const sidebar = el("aside", { class: "profile-sidebar panel", "aria-label": "Profile summary" },
    el("div", { class: "avatar-stage" }, avatarImage(profile.username),
      el("span", { class: "avatar-status", role: "status" }, "Loading Roblox avatar…")),
    el("div", { class: "profile-stats" },
      profileStat("Value", formatNumber(totals.value), "value", "value-text"),
      profileStat("Rank", "-", "rank"),
      profileStat("RAP", formatNumber(totals.rap), "rap", "rap-text"),
      el("div", { title: "Presence on this simulator, not Roblox account presence" },
        profileStat("Status", own ? "Online" : "—", "status")),
      profileStat("Collectibles", formatNumber(totals.count), "collectibles"),
      profileStat("Previous Names", "-", "previous-names")));
  const chart = chartView(manual ? profile.manualPoints : history, { manual });
  chart.id = "portfolio-chart";
  const root = el("section", { class: "player-page" }, heading,
    el("div", { class: "profile-layout" }, sidebar, chart),
    el("div", { class: "profile-meta-row" },
      el("div", { class: "profile-meta panel" },
        el("p", {}, "Last Seen Online", el("strong", {}, own ? "Just now" : "—")),
        el("p", {}, "Location", el("strong", {}, own
          ? [el("span", { class: "location-icon" }, uiIcon("my-profile")), "Website"] : "—"))),
      el("div", { class: "profile-meta panel" },
        el("p", { title: "Virtual trade ad count, editable in Profile Settings" }, "Trade Ads Created", el("strong", {}, formatNumber(profile.tradeAdsCreated ?? 0))),
        el("div", { class: "button-group" },
          el("a", { href: "#/blank/trade-ads", class: "button primary" }, uiIcon("trade-ads"), "Trade Ads"),
          el("a", { href: "#/blank/send-trade", class: "button primary" }, uiIcon("send-trade"), "Send Trade")))),
    badgesStrip(record, items), wishlistView(record, items, actions),
    inventoryView(record, items, { ...actions, history: showHistory }),
    el("div", { class: "profile-source-note muted small" },
      el("p", {}, demo ? "Local simulator profile. Saved in this browser only. " : "Virtual simulator profile. ",
        manual ? "This chart is manually composed. " : "Automatic history uses recorded catalog valuations. ",
        "Online / Website describe presence in this simulator, not Roblox."),
      el("div", { class: "button-group" },
        own ? el("a", { href: "#/studio", class: "button small" }, icon("settings"), "Profile Settings") : null,
        button([icon("link"), "Share Profile"], () => actions.share(record), "button small"))));
  function showHistory() {
    const rows = el("tbody", {}, (record.history ?? []).map(point => el("tr", {},
      el("td", {}, new Date(point.at).toLocaleString()), el("td", {}, formatNumber(point.value)),
      el("td", {}, formatNumber(point.rap)), el("td", {}, formatNumber(point.count)))));
    openDialog("Recorded Portfolio History", el("div", { class: "table-scroll" },
      el("table", {}, el("thead", {}, el("tr", {}, ...["Date", "Value", "RAP", "Copies"].map(label => el("th", { scope: "col" }, label)))), rows)));
  }
  root.updateMarket = (nextItems, nextRecord) => {
    if (!nextRecord || JSON.stringify(nextRecord.profile) !== JSON.stringify(profile)) return false;
    items = nextItems; record = nextRecord;
    const next = portfolioTotals(profile.holdings, items);
    sidebar.querySelector(".value-text").textContent = formatNumber(next.value);
    sidebar.querySelector(".rap-text").textContent = formatNumber(next.rap);
    root.querySelector(".profile-inventory").updateMarket(items);
    const previousWishlist = root.querySelector(".profile-wishlist");
    const scroll = previousWishlist.querySelector(".wishlist-grid").scrollLeft;
    const wishlist = wishlistView(record, items, actions);
    previousWishlist.replaceWith(wishlist); wishlist.querySelector(".wishlist-grid").scrollLeft = scroll;
    const previousBadges = root.querySelector(".profile-badges");
    const expanded = previousBadges.querySelector(".badges-strip").classList.contains("is-expanded");
    const badges = badgesStrip(record, items);
    previousBadges.replaceWith(badges);
    if (expanded) badges.querySelector(".badges-expand").click();
    if (!manual) chart.updateHistory(record.history ?? []);
    return true;
  };
  return root;
}

export function directoryView(records, { demo = false, searchAction } = {}) {
  const input = el("input", { type: "search", placeholder: "Search username…", "aria-label": "Search players" });
  const grid = el("div", { class: "players-grid" });
  const root = el("section", {},
    el("div", { class: "page-heading" }, el("div", {}, el("h1", {}, "Player Lookup"),
      el("p", {}, "Discover virtual collections in the community.")),
      demo ? el("span", { class: "tag demo" }, "Local demo") : null),
    demo ? el("div", { class: "info-banner" }, "Сейчас показан локальный пример. Публичные профили появятся после подключения Supabase.") : null,
    el("label", { class: "search-wrap" }, icon("search"), input),
    grid);
  function draw() {
    const query = input.value.toLowerCase();
    const matched = records.filter(record => `${record.profile.username} ${record.profile.displayName}`.toLowerCase().includes(query));
    grid.replaceChildren(...matched.map(record => {
      const href = record.demo ? "#/profile/demo" : `#/profile/${record.id}`;
      const name = el("h2", {}, el("a", { href }, record.profile.displayName), record.creator ? creatorBadge(record.demo) : null);
      const image = avatarImage(record.profile.username, 140);
      return el("article", { class: "player-card panel" }, image,
          el("div", {}, name, el("p", {}, `@${record.profile.username}`),
            el("p", {}, `${record.profile.holdings.reduce((sum, h) => sum + h.quantity, 0)} collectibles`)));
    }));
    if (!matched.length) grid.append(emptyState("No profiles found", "Try another username."));
  }
  input.addEventListener("input", draw);
  if (searchAction) input.addEventListener("search", () => searchAction(input.value));
  draw();
  return root;
}
