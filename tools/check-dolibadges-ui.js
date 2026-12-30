// Run in the isolated localhost:4175 browser console; this never saves a profile.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw new Error("Use test port 4175.");
  const { profileView } = await import("/js/profile-view.mjs");
  const { badgesView } = await import("/js/badges-view.mjs");
  const { editorView } = await import("/js/editor-view.mjs");
  const item = { id: "1:31101391", name: "Dominus Infernus", type: "Hat", value: 40000000, rap: 1000000 };
  const profile = { username: "test_collector", displayName: "Collector", avatar: 0, robloxId: "",
    holdings: [{ id: item.id, quantity: 1 }], chartMode: "auto", manualPoints: [], badges: ["verified"], tradeAdsCreated: 0 };
  const record = { id: "me", own: true, profile, history: [] };
  const actions = { details() {}, share() {} }, root = document.createElement("div");
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  document.body.append(root);
  try {
    root.append(profileView(record, [item], actions));
    check(root.querySelector('.strip-badge[data-badge-id="value-20m"]'), "40M did not earn 20M+.");
    root.replaceChildren(profileView({ ...record, profile: { ...profile, holdings: [] } }, [item], actions));
    check(!root.querySelector('.strip-badge[data-badge-id="value-20m"]'), "Selling did not revoke 20M+.");
    let saved;
    root.replaceChildren(editorView(profile, [item], { save: value => { saved = value; } }, { demo: true }));
    const count = root.querySelector('[name="tradeAdsCreated"]');
    count.value = "1000"; count.dispatchEvent(new Event("input", { bubbles: true }));
    root.querySelector("form").requestSubmit();
    await Promise.resolve();
    check(saved?.tradeAdsCreated === 1000, "Editable trade count was not submitted.");
    check(JSON.stringify(saved.holdings) === JSON.stringify(profile.holdings), "Settings modified inventory.");
    root.replaceChildren(badgesView({ ...record, profile: saved }, [item], {}, { edit: true }));
    check(root.querySelector('[data-badge-id="active-trader"]').classList.contains("is-earned"), "1000 ads did not earn Active Trader.");
    check(root.querySelector('[data-badge-id="value-20m"]').getAttribute("aria-pressed") === null, "Automatic badge is manually toggleable.");
    check(!/rolimon|rolibadges/i.test(root.innerText), "Old branding remains in badge UI.");
    return "PASS: 40M grant, selling revocation, editable trade count, automatic trade badge and Dolimons copy.";
  } finally { root.remove(); }
})();
