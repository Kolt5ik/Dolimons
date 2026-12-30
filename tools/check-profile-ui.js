// Run in the console of the isolated localhost:4175 site. No profile is saved.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw new Error("Use test port 4175.");
  const { chartView } = await import("/js/chart.mjs");
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const history = [3, 2, 1].map((days, index) => ({
    at: new Date(today - days * 86400000 + 43200000).toISOString(),
    value: (index + 1) * 100, rap: (index + 1) * 70, count: index + 1,
  }));
  const original = JSON.stringify(history);
  const root = chartView(history);
  document.body.append(root);
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const points = () => Number(root.querySelector(".chart-svg").dataset.points);
  try {
    check(points() === 3, "Initial year range must show all three recorded points.");
    check(root.querySelector(".chart-vertical-grid"), "Calendar grid is missing.");
    check(root.querySelector(".chart-info-button use").getAttribute("href").endsWith("#chart-info"), "Chart information icon is wrong.");
    check(root.querySelector(".chart-navigator > svg").getAttribute("viewBox").endsWith(" 40"), "Navigator artwork is vertically compressed.");
    root.querySelector('[data-days="7"]').click();
    check(points() === 3, "Week range lost points.");
    const from = root.querySelector('[aria-label="Chart start date"]');
    const to = root.querySelector('[aria-label="Chart end date"]');
    from.value = history[1].at.slice(0, 10); to.value = from.value;
    to.dispatchEvent(new Event("change"));
    check(points() === 1, "Custom date filter must select exactly one point.");
    check(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(root.querySelector(".chart-date-field > span").textContent), "Display dates must use English month names.");
    from.value = new Date(today).toISOString().slice(0, 10);
    from.dispatchEvent(new Event("change"));
    check(Boolean(root.querySelector(".chart-range-error").textContent), "Reversed dates must be rejected.");
    root.querySelector('[data-days="0"]').click();
    const value = root.querySelector('[data-series="value"]');
    value.click();
    check(value.getAttribute("aria-pressed") === "false" && !root.querySelector(".chart-line.value"), "Value toggle failed.");
    root.querySelector('[data-series="collectibles"]').click();
    check(Boolean(root.querySelector(".chart-line.count")), "Collectibles series did not render.");
    const start = root.querySelector('[aria-label="Navigator start"]');
    start.value = Date.parse(history[1].at); start.dispatchEvent(new Event("input"));
    check(points() === 2, "Navigator start must filter the main chart.");
    check(JSON.stringify(history) === original, "UI controls modified the recorded history.");
    return "PASS: year/week, dates, reversed-date error, series toggles and navigator; history unchanged.";
  } finally { root.remove(); }
})();
