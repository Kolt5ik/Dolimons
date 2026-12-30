import test from "node:test";
import assert from "node:assert/strict";
import {
  filterCatalog, portfolioTotals, setQuantity, validateProfile,
  makeSnapshot, chartGeometry, parseManualPoints, formatNumber, validateCatalog, inventoryPage,
} from "../site/js/domain.mjs";

const items = [
  { id: "1:31101391", name: "Dominus Infernus", acronym: "Inf", value: 70000000, rap: 1973087, type: "Hat", demand: 0, rare: true },
  { id: "1:1", name: "Valkyrie Helm", acronym: "Valk", value: 200000, rap: 180000, type: "Hat", demand: 4 },
  { id: "1:2", name: "Happy Face", value: null, rap: 5000, type: "Face", demand: 2 },
];

test("search, type, demand, range and sort work together", () => {
  assert.deepEqual(filterCatalog(items, { search: "valk", type: "Hat", demand: "4", min: 100000, sort: "value-desc" }).map(i => i.id), ["1:1"]);
  assert.deepEqual(filterCatalog(items, { type: "Face", sort: "value-asc" }).map(i => i.id), ["1:2"]);
});

test("one Infernus price fall reduces profile value by five million", () => {
  const holdings = [{ id: "1:31101391", quantity: 1 }, { id: "1:1", quantity: 2 }];
  const before = portfolioTotals(holdings, items);
  const after = portfolioTotals(holdings, items.map(i => i.id === "1:31101391" ? { ...i, value: 65000000 } : i));
  assert.equal(before.value - after.value, 5000000);
  assert.equal(after.rap, before.rap);
  assert.equal(after.count, 3);
});

test("multiple copies multiply the change and missing quotes never erase value", () => {
  const holdings = [{ id: "1:31101391", quantity: 2 }];
  assert.equal(portfolioTotals(holdings, items).value, 140000000);
  assert.equal(portfolioTotals([{ id: "1:missing", quantity: 1 }], items).value, null);
  assert.equal(portfolioTotals([{ id: "1:2", quantity: 1 }], items).value, 5000);
});

test("setting quantities adds, replaces and removes without mutating original", () => {
  const original = [{ id: "1:1", quantity: 1 }];
  const changed = setQuantity(original, "1:1", 3);
  assert.equal(changed[0].quantity, 3);
  assert.equal(original[0].quantity, 1);
  assert.deepEqual(setQuantity(changed, "1:1", 0), []);
  assert.throws(() => setQuantity(original, "1:1", -1));
  assert.throws(() => setQuantity(original, "1:1", 1.5));
});

function profile(overrides = {}) {
  return { username: "test_collector", displayName: "Test Collector", avatar: 0,
    holdings: [{ id: "1:31101391", quantity: 1 }], chartMode: "auto", manualPoints: [], robloxId: "", ...overrides };
}

test("profile input rejects invalid identifiers, duplicate holdings and oversized input", () => {
  assert.equal(validateProfile(profile()).username, "test_collector");
  assert.throws(() => validateProfile(profile({ username: "<script>" })));
  assert.throws(() => validateProfile(profile({ holdings: [{ id: "1:1", quantity: 1 }, { id: "1:1", quantity: 2 }] })));
  assert.throws(() => validateProfile(profile({ manualPoints: Array(241).fill({ at: "2026-01-01", value: 1, rap: 1 }) })));
  assert.throws(() => validateProfile(profile({ avatar: -1 })));
});

test("snapshot appends changed totals and never rewrites historical values", () => {
  const old = [{ at: "2026-12-01T00:00:00.000Z", value: 70000000, rap: 1000000, count: 1 }];
  const next = makeSnapshot(old, { value: 65000000, rap: 1000000, count: 1 }, "2026-12-02T00:00:00.000Z");
  assert.equal(next.length, 2);
  assert.equal(next[0].value, 70000000);
  assert.equal(old.length, 1);
  assert.equal(makeSnapshot(next, next[1], "2026-12-03T00:00:00.000Z").length, 2);
  assert.equal(makeSnapshot(next, { value: null, rap: null, count: 1 }).length, 2);
});

test("chart handles empty, one-point and flat histories without NaN", () => {
  for (const points of [[], [{ at: "2026-01-01", value: 1, rap: 0 }], [{ at: "2026-01-01", value: 0, rap: 0 }, { at: "2026-01-02", value: 0, rap: 0 }]]) {
    const geometry = chartGeometry(points, 800, 300);
    assert.ok(!JSON.stringify(geometry).includes("NaN"));
    assert.ok(geometry.maximum > geometry.minimum);
  }
});

test("chart time ticks are evenly spaced even when recent events are clustered", () => {
  const geometry = chartGeometry([
    { at: "2026-12-28T12:00:00Z", value: 1, rap: 1 },
    { at: "2026-12-28T12:59:59Z", value: 2, rap: 2 },
    { at: "2026-12-28T13:00:00Z", value: 3, rap: 3 },
  ]);
  assert.equal(geometry.ticks.length, 3);
  assert.equal(geometry.ticks[1].x - geometry.ticks[0].x, geometry.ticks[2].x - geometry.ticks[1].x);
});

test("manual history parses dates and numbers and rejects malformed series", () => {
  const points = parseManualPoints("2026-01-01, 100000, 50000\n2026-02-01, 200000, 75000");
  assert.equal(points[1].value, 200000);
  assert.throws(() => parseManualPoints("2026-01-01, -1, 1"));
  assert.throws(() => parseManualPoints("bad date, 10, 20"));
  assert.throws(() => parseManualPoints("2026-02-01, 10, 20\n2026-01-01, 30, 40"));
});

test("number formatter distinguishes unavailable values from zero", () => {
  assert.equal(formatNumber(null), "—");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(70000000), "70,000,000");
});

test("remote catalog validation rejects broken quotes and strips unsafe image URLs", () => {
  const data = { fetchedAt: "2026-12-28T12:00:00Z", live: true, items: items.map(item => ({
    ...item, price: null, available: null, premium: null, image: "javascript:alert(1)",
  })) };
  assert.equal(validateCatalog(data).items[0].image, "");
  assert.throws(() => validateCatalog({ ...data, items: [{ ...data.items[0], value: -1 }] }));
  assert.throws(() => validateCatalog({ ...data, fetchedAt: "invalid" }));
});

test("inventory filters RAP independently from Value and paginates unstacked copies", () => {
  const holdings = [{ id: "1:31101391", quantity: 999 }, { id: "1:1", quantity: 2 }];
  const byRap = inventoryPage(items, holdings, { metric: "rap", min: 100000, max: 200000, stack: true });
  assert.deepEqual(byRap.entries.map(row => row.item.id), ["1:1"]);
  const unstacked = inventoryPage(items, holdings, { stack: false }, 2);
  assert.equal(unstacked.total, 1001);
  assert.equal(unstacked.entries.length, 30);
  assert.equal(unstacked.entries[0].quantity, 1);
  const stacked = inventoryPage(items, holdings, { stack: true }, 999);
  assert.equal(stacked.page, 1);
  assert.equal(stacked.entries[0].quantity, 999);
});
