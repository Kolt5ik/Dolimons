// Run on isolated localhost:4175. No account, profile or Roblox data is changed.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw new Error("Use test port 4175.");
  const { badgesView } = await import("/js/badges-view.mjs");
  const { ugcView } = await import("/js/ugc-view.mjs");
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const root = document.createElement("div"); document.body.append(root);
  const profile = { username: "test_collector", displayName: "Check", holdings: [], badges: ["roligang"], tradeAdsCreated: 0 };
  const record = { id: "test", own: true, profile, groupMembership: { groupId: 34784746,
    userId: 1234567, username: profile.username, member: true, checkedAt: new Date().toISOString() } };
  let selected;
  try {
    root.append(badgesView(record, [], { change: ids => { selected = ids; } }, { edit: true }));
    const badge = root.querySelector('[data-badge-id="roligang"]');
    check(badge.classList.contains("is-earned"), "Public group member must earn Dolimons.");
    check(badge.getAttribute("aria-pressed") === null, "Group badge must not be manually toggleable.");
    check(badge.querySelector("img").src.endsWith("/assets/dolimons-group-badge.svg"), "Old group artwork remains.");
    badge.click();
    check(selected === undefined && document.querySelector("dialog"), "Group badge click must show details, not issue it.");
    document.querySelector("dialog .close-button").click();
    [...root.querySelectorAll("button")].find(button => button.textContent === "Select all manual").click();
    check(!selected.includes("roligang"), "Select all manual must exclude the group badge.");
    root.replaceChildren(badgesView({ ...record, groupMembership: null }, [], {}, { edit: true }));
    check(!root.querySelector('[data-badge-id="roligang"]').classList.contains("is-earned"), "Saved manual ID bypassed group verification.");
    const item = { id: 1, name: "Test UGC", itemType: "Asset", image: "", price: 55, limited: false, remaining: null, total: null };
    const page = { groupId: 34784746, items: [item], nextCursor: "next", fetchedAt: new Date().toISOString() };
    root.replaceChildren(ugcView(page, { loadMore: async () => ({ ...page, items: [item, { ...item, id: 2, name: "Next UGC" }], nextCursor: null }) }));
    check(root.querySelectorAll(".ugc-card").length === 1 && root.textContent.includes("Not limited"), "Ordinary group UGC must not have invented stock.");
    [...root.querySelectorAll("button")].find(button => button.textContent === "Load more").click();
    await new Promise(requestAnimationFrame);
    check(root.querySelectorAll(".ugc-card").length === 2, "Pagination must add new items without duplicates.");
    const search = root.querySelector('input[type="search"]');
    search.value = "Next"; search.dispatchEvent(new Event("input"));
    check(root.querySelectorAll(".ugc-card").length === 1, "UGC search did not filter loaded items.");
    root.replaceChildren(ugcView(page, {}, { limited: true }));
    check(root.querySelectorAll(".ugc-card").length === 0 && root.textContent.includes("No UGC Limiteds found"), "Ordinary UGC was mislabeled Limited.");
    return "PASS: group artwork, verified-only award, no manual bypass, UGC stock, pagination, search and Limited empty state.";
  } finally { root.remove(); }
})();
