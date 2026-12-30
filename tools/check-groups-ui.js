// Run on isolated localhost:4175. No profile or Roblox data is modified.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw Error("Use test port 4175.");
  const { groupsView } = await import("/js/groups-view.mjs");
  const root = document.createElement("div"); document.body.append(root);
  const check = (condition, message) => { if (!condition) throw Error(message); };
  try {
    root.append(groupsView({ groupId: 34784746, name: "UGC Dev", memberCount: 57,
      description: "", image: "", fetchedAt: new Date().toISOString() }));
    check(root.querySelectorAll(".group-card").length === 1, "Directory must list only the requested group.");
    check(root.querySelector(".group-member-row strong").textContent === "57", "Member count was changed.");
    check(root.querySelector(".group-card a").href.includes("/communities/34784746/"), "Group link targets the wrong community.");
    check(root.querySelector(".groups-banner a").getAttribute("href") === "#/ugc", "Banner must open the group-only UGC store.");
    const search = root.querySelector('input[type="search"]');
    search.value = "34784746"; search.dispatchEvent(new Event("input"));
    check(root.querySelectorAll(".group-card").length === 1, "Search by group ID failed.");
    search.value = "Not this group"; search.dispatchEvent(new Event("input"));
    check(!root.querySelector(".group-card") && root.textContent.includes("No groups found"), "Non-matching search must show an empty state.");
    root.querySelector(".groups-clear").click();
    check(search.value === "" && root.querySelectorAll(".group-card").length === 1, "Clear search did not restore the group.");
    return "PASS: fixed group, real member count, links, name/ID search, empty state and clear.";
  } finally { root.remove(); }
})();
