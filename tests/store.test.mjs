import test from "node:test";
import assert from "node:assert/strict";
import { createDemo, loadDraft, saveDraft, recordMarketHistory } from "../site/js/store.mjs";

const items = [{ id: "1:31101391", name: "Dominus Infernus", value: 70000000, rap: 1973087 }];
const storage = () => {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};

test("demo profile is explicitly manual and live history begins now", () => {
  const demo = createDemo(items, "2026-12-28T00:00:00.000Z");
  assert.equal(demo.profile.chartMode, "manual");
  assert.equal(demo.history.length, 1);
  assert.equal(demo.history[0].at, "2026-12-28T00:00:00.000Z");
  assert.ok(demo.profile.manualPoints.length > 2);
});

test("local draft round-trips without credentials or creator privileges", () => {
  const local = storage();
  const demo = createDemo(items);
  saveDraft(local, { ...demo, token: "must-not-persist", creator: true });
  const restored = loadDraft(local, items);
  assert.deepEqual(restored.profile.holdings, demo.profile.holdings);
  assert.equal(restored.token, undefined);
  assert.equal(restored.creator, undefined);
});

test("corrupt or unavailable browser storage produces an explicit warning", () => {
  const local = { getItem: () => "not JSON", setItem() {} };
  assert.ok(loadDraft(local, items).warning);
  assert.ok(loadDraft({ getItem() { throw new Error("blocked"); } }, items).warning);
  assert.throws(() => saveDraft({ setItem() { throw new Error("full"); } }, createDemo(items)), /сохран/i);
});

test("editable trade count round-trips without changing holdings or historical points", () => {
  const local = storage(), demo = createDemo(items);
  saveDraft(local, { ...demo, profile: { ...demo.profile, tradeAdsCreated: 146, badges: ["verified"] } });
  const restored = loadDraft(local, items);
  assert.equal(restored.profile.tradeAdsCreated, 146);
  assert.deepEqual(restored.profile.holdings, demo.profile.holdings);
  assert.deepEqual(restored.profile.manualPoints, demo.profile.manualPoints);
  assert.deepEqual(restored.history, demo.history);
  assert.deepEqual(restored.profile.badges, ["verified"]);
});

test("live prices append an automatic valuation while preserving manual points, badges, wishlist and holdings", async () => {
  const local = storage(), demo = createDemo(items, "2026-12-28T00:00:00Z");
  demo.profile = { ...demo.profile, badges: ["verified"], wishlist: ["1:31101391"], tradeAdsCreated: 146 };
  saveDraft(local, demo);
  const before = loadDraft(local, items);
  const result = await recordMarketHistory(local, before, [{ ...items[0], value: 65000000 }], "2026-12-29T00:00:00Z");
  assert.deepEqual(result.draft.profile, before.profile);
  assert.equal(result.draft.history.length, before.history.length + 1);
  assert.deepEqual(result.draft.history[0], before.history[0]);
  assert.equal(result.draft.history.at(-1).value, 65000000);
  assert.equal(result.warning, "");
  assert.deepEqual(loadDraft(local, items).history, result.draft.history);
});

test("background quote history reads the newest saved profile instead of overwriting another tab", async () => {
  const local = storage(), old = createDemo(items, "2026-12-28T00:00:00Z");
  saveDraft(local, old);
  const newer = { ...old, profile: { ...old.profile, displayName: "Another tab", holdings: [{ id: items[0].id, quantity: 3 }] } };
  saveDraft(local, newer);
  const result = await recordMarketHistory(local, old, [{ ...items[0], value: 65000000 }], "2026-12-29T00:00:00Z");
  assert.equal(result.draft.profile.displayName, "Another tab");
  assert.equal(result.draft.history.at(-1).value, 195000000);
  assert.equal(loadDraft(local, items).profile.displayName, "Another tab");
  assert.throws(() => saveDraft(local, old, old.profile), /вкладк/i);
  assert.equal(loadDraft(local, items).profile.displayName, "Another tab");
});

test("unchanged or unknown quotes do not create fake history, and corrupt drafts are not automatically replaced", async () => {
  const local = storage(), demo = createDemo(items, "2026-12-28T00:00:00Z");
  saveDraft(local, demo);
  const same = await recordMarketHistory(local, demo, items, "2026-12-29T00:00:00Z");
  assert.equal(same.draft.history.length, 1);
  const unknown = await recordMarketHistory(local, demo, [], "2026-12-29T00:00:00Z");
  assert.equal(unknown.draft.history.length, 1);
  const damaged = { getItem: () => "{broken", setItem: () => { throw Error("must not overwrite"); } };
  const result = await recordMarketHistory(damaged, demo, items);
  assert.equal(result.draft, demo);
  assert.ok(result.warning);
});

test("failed quote-history persistence keeps on-screen data and does not claim that saving succeeded", async () => {
  const demo = createDemo(items, "2026-12-28T00:00:00Z");
  const unavailable = { getItem: () => null, setItem: () => { throw Error("full"); } };
  const result = await recordMarketHistory(unavailable, demo, [{ ...items[0], value: 65000000 }], "2026-12-29T00:00:00Z");
  assert.equal(result.draft.history.at(-1).value, 65000000);
  assert.match(result.warning, /сохран/i);
  assert.deepEqual(result.draft.profile, demo.profile);
});

test("background quote updates never save a history that the next load would reject", async () => {
  const local = storage(), demo = createDemo(items, "2026-12-28T00:00:00Z");
  demo.history = Array.from({ length: 10000 }, (_, i) => ({ ...demo.history[0], at: new Date(i * 1000).toISOString() }));
  saveDraft(local, demo);
  const raw = local.getItem("limited-studio.draft.v1");
  const result = await recordMarketHistory(local, demo, [{ ...items[0], value: 65000000 }], "2026-12-29T00:00:00Z");
  assert.ok(local.getItem("limited-studio.draft.v1") === raw, "The last readable draft must stay unchanged.");
  assert.ok(result.warning);
  assert.equal(loadDraft(local, items).warning, "");
});
