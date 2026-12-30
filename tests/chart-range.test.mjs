import test from "node:test";
import assert from "node:assert/strict";
import { chartRange, chartDateLabel, chartTimeTicks, chartNavigatorTicks, chartAxisLabel } from "../site/js/chart-data.mjs";
import { chartGeometry } from "../site/js/domain.mjs";

test("profile plot preserves the measured 722px layout and English dates without changing ISO values", () => {
  const geo = chartGeometry([], 722, 293, null, { left: 74, right: 38, top: 0, bottom: 29 });
  assert.equal(geo.left, 74);
  assert.equal(geo.top, 0);
  assert.equal(geo.plotWidth, 610);
  assert.equal(geo.plotHeight, 264);
  assert.equal(chartDateLabel(Date.parse("2025-12-29T00:00:00Z")), "Dec 29, 2025");
});

test("chart axes use round readable ticks rather than fractional millions, without rewriting points", () => {
  const points = [{ at: "2026-12-01", value: 86225000, rap: 15015449 }];
  const before = structuredClone(points);
  const small = chartGeometry(points);
  assert.equal(small.maximum, 100000000);
  assert.equal(small.tickStep, 25000000);
  const large = chartGeometry([{ ...points[0], value: 1362782462 }]);
  assert.equal(large.maximum, 1500000000);
  assert.equal(large.tickStep, 500000000);
  assert.deepEqual(points, before);
});

test("year-range ticks follow real UTC calendar months, not six evenly spaced timestamps", () => {
  const ticks = chartTimeTicks(Date.parse("2025-12-29"), Date.parse("2026-12-29"));
  assert.deepEqual(ticks.map(tick => tick.label), ["Jan '26", "Mar '26", "May '26", "Jul '26", "Sep '26", "Nov '26"]);
  assert.deepEqual(ticks.map(tick => new Date(tick.at).toISOString().slice(0, 10)),
    ["2026-01-01", "2026-03-01", "2026-05-01", "2026-07-01", "2026-09-01", "2026-11-01"]);
  assert.notEqual(ticks[1].at - ticks[0].at, ticks[2].at - ticks[1].at);
  assert.equal(chartAxisLabel(30000), "30k");
  assert.equal(chartAxisLabel(1000000000), "1,000M");
  assert.equal(chartAxisLabel(0), "0");
});

test("navigator labels only real years of the provided time extent and handles short or invalid ranges", () => {
  const ticks = chartNavigatorTicks(Date.parse("2024-02-10"), Date.parse("2026-12-29"));
  assert.deepEqual(ticks.map(tick => tick.label), ["2024", "2025", "2026"]);
  const short = chartNavigatorTicks(Date.parse("2026-07-01"), Date.parse("2026-12-29"));
  assert.deepEqual(short.map(tick => tick.label), ["2026"]);
  assert.equal(short[0].at, Date.parse("2026-07-01"));
  assert.equal(chartTimeTicks(0, 0).length, 1);
  assert.ok(chartTimeTicks(Date.parse("2026-12-01"), Date.parse("2026-12-08")).length > 1);
  assert.throws(() => chartTimeTicks(1, 0), /range/i);
});

const history = [
  { at: "2025-01-01T00:00:00Z", value: 10, rap: 5, count: 1 },
  { at: "2026-12-20T12:00:00Z", value: 30, rap: 20, count: 2 },
  { at: "2026-12-28T10:00:00Z", value: 40, rap: 25, count: 3 },
];
const now = Date.parse("2026-12-28T12:00:00Z");

test("one-year and custom chart windows only select recorded points", () => {
  const before = structuredClone(history);
  const year = chartRange(history, { days: 365, now });
  assert.deepEqual(year.points, history.slice(1));
  assert.equal(year.from, now - 365 * 86400000);
  const from = Date.parse("2026-12-20T12:00:00Z");
  const custom = chartRange(history, { from, to: from });
  assert.deepEqual(custom.points, [history[1]]);
  assert.deepEqual(history, before);
});

test("empty, single-point and invalid date ranges are handled explicitly", () => {
  assert.deepEqual(chartRange([], { now }).points, []);
  assert.deepEqual(chartRange([history[1]], { now }).points, [history[1]]);
  assert.throws(() => chartRange(history, { from: now, to: now - 1 }), /range/i);
  assert.throws(() => chartRange(history, { from: NaN, to: now }), /range/i);
  assert.throws(() => chartRange(history, { days: -7, now }), /range/i);
  const epoch = [{ at: "1970-01-01T00:00:00Z", value: 1, rap: 0 }];
  assert.equal(chartRange(epoch, { now }).from, 0);
});

test("chart axes cover the selected dates instead of stretching a lone sample", () => {
  const range = chartRange(history, { days: 365, now });
  const geo = chartGeometry(range.points, 800, 350, range);
  assert.equal(geo.first, range.from);
  assert.equal(geo.last, range.to);
  assert.ok(geo.value[0].x > geo.left + geo.plotWidth * .9);
  assert.throws(() => chartGeometry([], 800, 350, { from: 2, to: 1 }), /range/i);
});
