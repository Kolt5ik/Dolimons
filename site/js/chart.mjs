import { el, svg, button, icon, openDialog } from "./dom.mjs";
import { chartGeometry, formatNumber } from "./domain.mjs";
import { chartRange, chartDateLabel, chartTimeTicks, chartNavigatorTicks, chartAxisLabel } from "./chart-data.mjs";

export function chartView(history, { manual = false } = {}) {
  let days = 365, showValue = true, showRap = true, showCount = false;
  let selected = chartRange(history, { days });
  const chartArea = el("div", { class: "chart-area" });
  const rangeButtons = el("div", { class: "range-buttons", "aria-label": "Chart time range" });
  const date = timestamp => new Date(timestamp).toISOString().slice(0, 10);
  const fromDate = el("input", { type: "date", "aria-label": "Chart start date" });
  const toDate = el("input", { type: "date", "aria-label": "Chart end date" });
  const fromLabel = el("span", { "aria-hidden": "true" }), toLabel = el("span", { "aria-hidden": "true" });
  const dateField = (input, label) => el("div", { class: "chart-date-field" }, label, input);
  const error = el("span", { class: "chart-range-error", role: "alert" });
  const navigator = el("div", { class: "chart-navigator", role: "group", "aria-label": "Chart navigator" });
  const legend = el("div", { class: "chart-legend" });
  const readout = el("div", { class: "chart-readout", role: "status", hidden: true });
  const info = button(icon("chart-info"), () => openDialog("Portfolio history",
    el("div", {}, el("p", {}, manual ? "Manual simulator chart: points were entered by the profile owner."
      : "Recorded simulator valuations. Changing the displayed dates does not change saved history."))), "chart-info-button");
  info.setAttribute("aria-label", "About this chart");
  const menu = button(icon("menu"), () => {
    const rows = selected.points.map(point => el("tr", {}, el("td", {}, new Date(point.at).toLocaleString()),
      ...[point.value, point.rap, point.count].map(value => el("td", {}, formatNumber(value)))));
    openDialog("Recorded chart data", el("div", { class: "table-scroll" }, el("table", {},
      el("thead", {}, el("tr", {}, ...["Date", "Value", "RAP", "Collectibles"].map(label => el("th", { scope: "col" }, label)))),
      el("tbody", {}, rows))));
  }, "chart-menu-button");
  menu.setAttribute("aria-label", "Chart menu and data table");
  const root = el("div", { class: "chart-panel panel" },
    el("h2", { class: "sr-only" }, "Portfolio History"),
    el("div", { class: "chart-toolbar" }, info, rangeButtons,
      el("div", { class: "chart-dates" }, dateField(fromDate, fromLabel),
        el("span", { "aria-hidden": "true" }, "→"), dateField(toDate, toLabel)), menu),
    error, chartArea, navigator, legend, readout);
  for (const [label, count] of [["1w", 7], ["1m", 30], ["3m", 90], ["6m", 180], ["1y", 365], ["All", 0]]) {
    rangeButtons.append(button(label, () => {
      days = count; selected = chartRange(history, { days }); draw();
    }, ""));
    rangeButtons.lastChild.dataset.days = count;
  }
  for (const control of [fromDate, toDate]) control.addEventListener("change", () => {
    try {
      const from = Date.parse(`${fromDate.value}T00:00:00Z`);
      const to = Date.parse(`${toDate.value}T23:59:59.999Z`);
      selected = chartRange(history, { from, to }); days = null; draw();
    } catch { error.textContent = "Enter valid dates: start must not exceed end."; }
  });
  let graphWidth = 722;
  const plotPadding = { left: 74, right: 38, top: 0, bottom: 29 };
  let overview = chartGeometry(history, 610, 40, null, { left: 0, right: 0, top: 0, bottom: 0 });
  const navLine = svg("polyline", { class: "navigator-line" });
  const navArea = svg("polygon", { class: "navigator-area" });
  const navTicks = svg("g");
  const selection = svg("rect", { y: 0, height: 40, class: "navigator-selection" });
  const navGraph = svg("svg", { viewBox: "0 0 610 40", preserveAspectRatio: "none", "aria-hidden": "true" },
    selection, navArea, navLine, navTicks);
  const slider = label => el("input", { type: "range", min: overview.first, max: overview.last,
    step: Math.max(1, (overview.last - overview.first) / 1000), "aria-label": label,
    disabled: history.length < 2 || overview.first === overview.last });
  const startSlider = slider("Navigator start"), endSlider = slider("Navigator end");
  startSlider.addEventListener("input", () => {
    selected = chartRange(history, { from: Math.min(Number(startSlider.value), selected.to), to: selected.to });
    days = null; draw();
  });
  endSlider.addEventListener("input", () => {
    selected = chartRange(history, { from: selected.from, to: Math.max(Number(endSlider.value), selected.from) });
    days = null; draw();
  });
  const scrollThumb = el("span", { class: "navigator-scroll-thumb" }, "Ⅲ");
  navigator.append(navGraph, startSlider, endSlider,
    el("div", { class: "navigator-scrollbar", "aria-hidden": "true" },
      el("span", { class: "navigator-arrow" }, "◂"), el("div", { class: "navigator-scroll-rail" }, scrollThumb),
      el("span", { class: "navigator-arrow" }, "▸")));
  for (const [name, className, toggle] of [
    ["Value", "", () => { showValue = !showValue; }],
    ["RAP", "rap", () => { showRap = !showRap; }],
    ["Collectibles", "count", () => { showCount = !showCount; }],
  ]) {
    const control = button([el("span", { class: `line-key ${className}` }), name], () => { toggle(); draw(); }, "");
    control.dataset.series = name.toLowerCase();
    if (name === "Collectibles") {
      control.disabled = !history.some(point => Number.isFinite(point.count));
      control.title = control.disabled ? "No collectible counts recorded for this chart." : "Show collectible count on its own axis";
    }
    legend.append(control);
  }
  function draw() {
    error.textContent = ""; readout.hidden = true;
    overview = chartGeometry(history, Math.max(1, graphWidth - 112), 40, null, { left: 0, right: 0, top: 0, bottom: 0 });
    for (const slider of [startSlider, endSlider]) {
      slider.min = overview.first; slider.max = overview.last;
      slider.step = Math.max(1, (overview.last - overview.first) / 1000);
      slider.disabled = history.length < 2 || overview.first === overview.last;
    }
    navGraph.setAttribute("viewBox", `0 0 ${overview.plotWidth} 40`);
    navLine.setAttribute("points", overview.value.map(point => `${point.x},${point.y}`).join(" "));
    navArea.setAttribute("points", overview.value.length
      ? `${overview.value[0].x},40 ${overview.value.map(point => `${point.x},${point.y}`).join(" ")} ${overview.value.at(-1).x},40` : "");
    fromDate.value = date(selected.from); toDate.value = date(selected.to);
    fromLabel.textContent = chartDateLabel(selected.from); toLabel.textContent = chartDateLabel(selected.to);
    for (const control of rangeButtons.children) control.setAttribute("aria-pressed", String(days !== null && Number(control.dataset.days) === days));
    const visible = { value: showValue, rap: showRap, collectibles: showCount };
    for (const control of legend.children) control.setAttribute("aria-pressed", String(visible[control.dataset.series]));
    startSlider.value = Math.max(overview.first, selected.from);
    endSlider.value = Math.min(overview.last, selected.to);
    startSlider.setAttribute("aria-valuetext", fromDate.value); endSlider.setAttribute("aria-valuetext", toDate.value);
    const position = timestamp => overview.left + Math.max(0, Math.min(1,
      (timestamp - overview.first) / (overview.last - overview.first || 1))) * overview.plotWidth;
    selection.setAttribute("x", position(selected.from));
    selection.setAttribute("width", Math.max(1, position(selected.to) - position(selected.from)));
    scrollThumb.style.left = `${position(selected.from) / overview.plotWidth * 100}%`;
    scrollThumb.style.width = `${Math.max(0, position(selected.to) - position(selected.from)) / overview.plotWidth * 100}%`;
    navTicks.replaceChildren();
    if (history.length) for (const tick of chartNavigatorTicks(overview.first, overview.last)) {
      const x = position(tick.at);
      navTicks.append(svg("line", { x1: x, x2: x, y1: 0, y2: 40, class: "navigator-grid" }),
        svg("text", { x: Math.min(overview.plotWidth - 30, x + 4), y: 36, class: "navigator-axis-text" }, document.createTextNode(tick.label)));
    }
    const points = selected.points;
    const data = points.map(point => ({ ...point, value: showValue ? point.value : null, rap: showRap ? point.rap : null }));
    const geo = chartGeometry(data, graphWidth, 293, selected, plotPadding);
    const titleId = `chart-${crypto.randomUUID()}`;
    const graph = svg("svg", { class: "chart-svg", viewBox: `0 0 ${graphWidth} 293`, preserveAspectRatio: "none", role: "img", "aria-labelledby": titleId },
      svg("title", { id: titleId }, document.createTextNode(`Portfolio Value and RAP. ${points.length} recorded points.`)));
    graph.dataset.points = points.length;
    graph.append(svg("text", { x: 26, y: 132, transform: "rotate(-90 26 132)", "text-anchor": "middle", class: "chart-axis-label" }, document.createTextNode("R$")),
      svg("text", { x: graphWidth - 26, y: 132, transform: `rotate(90 ${graphWidth - 26} 132)`, "text-anchor": "middle", class: "chart-axis-label" }, document.createTextNode("Collectibles")));
    const gridSteps = Math.round(geo.maximum / geo.tickStep);
    for (let index = 0; index <= gridSteps; index++) {
      const y = geo.top + geo.plotHeight * index / gridSteps;
      graph.append(svg("line", { x1: geo.left, x2: geo.left + geo.plotWidth, y1: y, y2: y,
        class: index === gridSteps ? "chart-baseline" : "chart-grid" }));
      if (index > 0) graph.append(svg("text", { x: geo.left - 15, y: y - 2, "text-anchor": "end", class: "chart-axis-text" },
        document.createTextNode(chartAxisLabel(geo.maximum - index * geo.tickStep))));
    }
    for (const tick of chartTimeTicks(geo.first, geo.last)) {
      const x = geo.left + (geo.last === geo.first ? .5 : (tick.at - geo.first) / (geo.last - geo.first)) * geo.plotWidth;
      graph.append(svg("line", { x1: x, x2: x, y1: geo.top, y2: geo.top + geo.plotHeight, class: "chart-vertical-grid" }),
        svg("text", { x, y: 283, "text-anchor": "middle", class: "chart-axis-text chart-date-text" }, document.createTextNode(tick.label)));
    }
    for (const name of ["value", "rap"]) {
      const series = geo[name];
      if (!series.length) continue;
      graph.append(svg("polyline", { points: series.map(p => `${p.x},${p.y}`).join(" "), class: `chart-line ${name}` }));
      const last = series.at(-1);
      graph.append(svg("circle", { cx: last.x, cy: last.y, r: series.length === 1 ? 3 : 1.5, class: `chart-dot ${name}` }));
    }
    if (showCount) {
      const counts = chartGeometry(points.map(point => ({ ...point, value: point.count, rap: null })), graphWidth, 293, selected, plotPadding);
      graph.append(svg("polyline", { points: counts.value.map(point => `${point.x},${point.y}`).join(" "), class: "chart-line count" }));
      for (let index = 0; index < 3; index++) graph.append(svg("text", {
        x: graphWidth - 22, y: geo.top + geo.plotHeight * index / 2 + 4, class: "chart-count-text",
      }, document.createTextNode(chartAxisLabel(counts.maximum * (1 - index / 2)))));
    }
    if (!points.length) {
      graph.append(svg("text", { x: geo.left + geo.plotWidth / 2, y: 132, "text-anchor": "middle", class: "chart-axis-text" },
        document.createTextNode("No history in this date range")));
    }
    const crosshair = svg("line", { x1: 0, x2: 0, y1: geo.top, y2: geo.top + geo.plotHeight, class: "chart-crosshair", visibility: "hidden" });
    graph.append(crosshair);
    graph.addEventListener("pointermove", event => {
      if (!points.length) return;
      const x = (event.clientX - graph.getBoundingClientRect().left) / graph.getBoundingClientRect().width * graphWidth;
      const time = geo.first + Math.max(0, Math.min(1, (x - geo.left) / geo.plotWidth)) * (geo.last - geo.first);
      const nearest = points.reduce((best, p) => Math.abs(Date.parse(p.at) - time) < Math.abs(Date.parse(best.at) - time) ? p : best);
      const pointX = geo.left + (geo.last === geo.first ? .5 : (Date.parse(nearest.at) - geo.first) / (geo.last - geo.first)) * geo.plotWidth;
      crosshair.setAttribute("x1", pointX); crosshair.setAttribute("x2", pointX); crosshair.setAttribute("visibility", "visible");
      readout.hidden = false;
      readout.textContent = `${new Date(nearest.at).toLocaleDateString("en-US")} · Value ${formatNumber(nearest.value)} · RAP ${formatNumber(nearest.rap)}`;
    });
    graph.addEventListener("pointerleave", () => { crosshair.setAttribute("visibility", "hidden"); readout.hidden = true; });
    chartArea.replaceChildren(graph);
  }
  const observer = new ResizeObserver(() => {
    if (!root.isConnected) { observer.disconnect(); return; }
    const width = Math.round(chartArea.clientWidth);
    if (width > 0 && width !== graphWidth) { graphWidth = width; draw(); }
  });
  observer.observe(chartArea);
  root.updateHistory = next => {
    history = next;
    selected = days === null ? chartRange(history, { from: selected.from, to: selected.to }) : chartRange(history, { days });
    legend.querySelector('[data-series="collectibles"]').disabled = !history.some(point => Number.isFinite(point.count));
    draw();
  };
  draw();
  return root;
}
