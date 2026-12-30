import { el, button, itemImage, emptyState } from "./dom.mjs";
import { formatNumber } from "./domain.mjs";

export function groupsView(group) {
  const search = el("input", { type: "search", placeholder: "Search groups", "aria-label": "Search groups" });
  const grid = el("div", { class: "groups-grid" });
  const clear = button("×", () => { search.value = ""; draw(); search.focus(); }, "groups-clear");
  clear.setAttribute("aria-label", "Clear group search");
  const root = el("section", { class: "groups-page" },
    el("div", { class: "groups-banner panel" },
      el("div", { class: "groups-banner-copy" },
        el("h1", {}, "See membership stats and creations from UGC Dev on Roblox!"),
        el("div", { class: "groups-banner-secondary" },
          el("a", { href: "#/ugc", class: "button primary pill" }, "UGC Store"),
          el("p", {}, "Explore our Roblox community, discover its latest UGC items and see the current public member count."))),
      el("div", { class: "groups-banner-art", role: "img", "aria-label": "Roblox community characters" })),
    el("div", { class: "groups-search" }, search, clear),
    el("section", { class: "groups-section" }, el("h2", {}, "Most Members"), grid),
    el("p", { class: "groups-source muted small" },
      `1 group listed · Public Roblox data checked ${new Date(group.fetchedAt).toLocaleString("en-GB")}.`));
  search.addEventListener("input", draw);
  function draw() {
    const query = search.value.trim().toLowerCase();
    grid.replaceChildren();
    if (!`${group.name} ${group.groupId}`.toLowerCase().includes(query)) {
      grid.append(emptyState("No groups found", "Try UGC Dev or 34784746."));
      return;
    }
    const href = `https://www.roblox.com/communities/${group.groupId}/UGC-Dev`;
    const attributes = { href, target: "_blank", rel: "noopener noreferrer" };
    grid.append(el("article", { class: "group-card panel" },
      el("a", { ...attributes, class: "group-image-link" }, itemImage(group)),
      el("h3", {}, el("a", { ...attributes, title: group.name }, group.name)),
      el("a", { ...attributes, class: "group-member-row", "aria-label": `${group.name}: ${formatNumber(group.memberCount)} members` },
        el("span", {}, "Members"), el("strong", {}, formatNumber(group.memberCount)))));
  }
  draw();
  return root;
}
