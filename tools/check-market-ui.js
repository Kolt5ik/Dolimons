// Run on the isolated 4175 profile after its initial live update. Restores test-origin data.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw Error("Use isolated test port 4175.");
  const { portfolioTotals, formatNumber } = await import("/js/domain.mjs");
  const { loadDraft } = await import("/js/store.mjs");
  const { chartView } = await import("/js/chart.mjs");
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const waitFor = async predicate => {
    const deadline = Date.now() + 5000;
    while (!predicate()) {
      if (Date.now() > deadline) throw Error("Timed out waiting for live UI update.");
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  };
  check(location.hash === "#/profile/me", "Open the test profile first.");
  const originalJson = Response.prototype.json, key = "limited-studio.draft.v1";
  const originalRaw = localStorage.getItem(key), initial = loadDraft(localStorage, []);
  let payload = await (await fetch("/api/market")).json();
  check(payload.live && !payload.stale && payload.items?.length >= 100, "Live source is required for this check.");
  const item = payload.items.find(item => initial.profile.holdings.some(holding => holding.id === item.id));
  check(item, "Test profile needs an owned quoted item.");
  let failure = false;
  Response.prototype.json = async function () {
    if (new URL(this.url, location.href).pathname !== "/api/market") return originalJson.call(this);
    if (failure) throw Error("Источник котировок временно недоступен.");
    return structuredClone(payload);
  };
  const tick = () => window.dispatchEvent(new Event("online"));
  const bump = () => {
    payload = { ...payload, fetchedAt: new Date(Math.max(Date.now(), Date.parse(payload.fetchedAt)) + 1000).toISOString(),
      items: payload.items.map(quote => quote.id === item.id ? { ...quote, value: (quote.value ?? quote.rap) + 1000 } : quote) };
  };
  try {
    const profile = document.querySelector(".player-page");
    const search = profile.querySelector('[aria-label="Search inventory"]');
    search.value = item.name; search.dispatchEvent(new Event("input"));
    const graph = profile.querySelector(".chart-svg"), manual = initial.profile.chartMode === "manual";
    bump(); tick();
    await waitFor(() => profile.querySelector(".profile-sidebar .value-text").textContent ===
      formatNumber(portfolioTotals(initial.profile.holdings, payload.items).value));
    check(document.querySelector(".player-page") === profile, "Background prices replaced the profile.");
    check(search.isConnected && search.value === item.name, "Inventory search was reset.");
    if (manual) check(profile.querySelector(".chart-svg") === graph, "Manual chart was rewritten.");
    const saved = loadDraft(localStorage, payload.items);
    check(JSON.stringify(saved.profile) === JSON.stringify(initial.profile), "Prices changed profile settings.");
    check(JSON.stringify(saved.history.slice(0, initial.history.length)) === JSON.stringify(initial.history), "Old history was rewritten.");
    check(saved.history.at(-1).value === portfolioTotals(initial.profile.holdings, payload.items).value, "Changed prices were not recorded.");

    profile.querySelector(".inventory-card .item-title").click();
    const dialog = document.querySelector("dialog[open]");
    check(dialog, "Item dialog did not open.");
    const beforeDialog = profile.querySelector(".profile-sidebar .value-text").textContent;
    bump(); tick();
    await waitFor(() => document.querySelector("#environment-text").title.includes(payload.fetchedAt));
    check(document.querySelector("dialog[open]") === dialog, "Price update replaced the open dialog.");
    check(profile.querySelector(".profile-sidebar .value-text").textContent === beforeDialog, "Dialog's underlying page changed.");
    dialog.close(); tick();
    await waitFor(() => profile.querySelector(".profile-sidebar .value-text").textContent ===
      formatNumber(portfolioTotals(initial.profile.holdings, payload.items).value));
    const lastValue = profile.querySelector(".profile-sidebar .value-text").textContent;
    const lastDate = payload.fetchedAt;
    failure = true; tick();
    await waitFor(() => document.querySelector("#environment-text").textContent.includes("Market data stale"));
    check(profile.querySelector(".profile-sidebar .value-text").textContent === lastValue, "Outage erased last-good prices.");
    check(document.querySelector("#environment-text").title.includes(lastDate), "Outage fabricated a new timestamp.");

    const history = [{ at: "2026-12-28T12:00:00Z", value: 100, rap: 70, count: 1 }];
    const chart = chartView(history);
    document.body.append(chart);
    chart.querySelector('[data-series="value"]').click();
    chart.updateHistory([...history, { at: "2026-12-29T12:00:00Z", value: 90, rap: 65, count: 1 }]);
    check(chart.querySelector('[data-series="value"]').getAttribute("aria-pressed") === "false", "History update reset series visibility.");
    check(chart.querySelector(".chart-svg").dataset.points === "2", "Automatic chart did not gain its new point.");
    check(Number(chart.querySelector('[aria-label="Navigator end"]').max) === Date.parse("2026-12-29T12:00:00Z"), "Navigator bounds stayed stale.");
    chart.remove();

    location.hash = "#/studio";
    await waitFor(() => document.querySelector('input[name="displayName"]'));
    const input = document.querySelector('input[name="displayName"]');
    input.value = "Unsaved test input"; input.dispatchEvent(new Event("input", { bubbles: true }));
    const beforeEditor = localStorage.getItem(key);
    failure = false; bump(); tick();
    await waitFor(() => document.querySelector("#environment-text").title.includes(payload.fetchedAt));
    check(input.isConnected && input.value === "Unsaved test input", "Market polling reset an editor input.");
    check(localStorage.getItem(key) === beforeEditor, "Background prices saved an unsaved editor.");
    input.value = initial.profile.displayName; input.dispatchEvent(new Event("input", { bubbles: true }));
    input.form.requestSubmit();
    await waitFor(() => document.querySelector(".player-page"));
    return "PASS: live totals, old history/manual chart preserved, filters, dialog deferral, outage timestamp, navigator and unsaved editor.";
  } finally {
    Response.prototype.json = originalJson;
    if (originalRaw === null) localStorage.removeItem(key); else localStorage.setItem(key, originalRaw);
    // Reload after the check to discard the in-memory test quotes as well.
  }
})();
