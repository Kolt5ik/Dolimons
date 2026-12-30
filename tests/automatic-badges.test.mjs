import test from "node:test";
import assert from "node:assert/strict";
import { automaticBadges, effectiveBadges, AUTO_BADGE_IDS } from "../site/js/badge-rules.mjs";
import { validateProfile } from "../site/js/domain.mjs";

const profile = overrides => ({ username: "test_collector", displayName: "Collector", avatar: 0,
  robloxId: "", holdings: [{ id: "1:31101391", quantity: 1 }], chartMode: "auto",
  manualPoints: [], badges: [], tradeAdsCreated: 0, ...overrides });
const infernus = { id: "1:31101391", name: "Dominus Infernus", type: "Hat", value: 40000000, rap: 1000000, rare: true, available: 2 };
const valueIds = ["value-20m", "value-10m", "value-5m", "value-1m", "value-500k", "value-100k"];

test("40M inventory earns every lower value tier and item-family achievements", () => {
  const earned = automaticBadges(profile(), [infernus]);
  for (const id of [...valueIds, "big-dominator", "dominator", "rare-owner",
    "uncontrollable-addiction", "unhealthy-obsession", "modest-enthusiasm"]) assert.ok(earned.includes(id), id);
  assert.ok(!earned.includes("serial-1"));
});

test("automatic tiers disappear after selling or a price fall, not from editing chart values", () => {
  const original = profile({ badges: ["verified", "value-20m", "serial-1"], chartMode: "manual",
    manualPoints: [{ at: "2026-01-01", value: 900000000, rap: 1 }] });
  const low = effectiveBadges(original, [{ ...infernus, value: 90000 }]);
  assert.ok(!low.includes("value-100k"));
  assert.ok(!low.includes("value-20m"));
  assert.ok(low.includes("verified") && low.includes("serial-1"));
  assert.deepEqual(effectiveBadges({ ...original, holdings: [] }, [infernus]), ["verified", "serial-1"]);
  assert.deepEqual(original.badges, ["verified", "value-20m", "serial-1"]);
});

test("missing quotes do not manufacture value or ownership-percentage achievements", () => {
  const p = profile({ holdings: [{ id: "1:1", quantity: 1 }] });
  assert.ok(!automaticBadges(p, []).some(id => id.startsWith("value-")));
  assert.ok(!automaticBadges(profile(), [{ ...infernus, available: 1 }]).includes("modest-enthusiasm"));
});

test("hoards, rare counts, noob families and collector tiers use owned copies", () => {
  const p = profile({ holdings: [{ id: "1:1", quantity: 999 }, { id: "1:2", quantity: 1 }] });
  const earned = automaticBadges(p, [
    { id: "1:1", name: "Noob Attack!", type: "Hat", value: 1, rap: 1, rare: true },
    { id: "1:2", name: "Blue Pocket Pal", type: "Front Accessory", value: 1, rap: 1 },
  ]);
  for (const id of ["noob", "noobie", "rare-owner", "rare-enthusiast", "rare-supremist",
    "mini-hoarder", "hoarder", "mega-hoarder", "collector", "devout-collector", "incurable-collector"]) {
    assert.ok(earned.includes(id), id);
  }
});

test("trade ad achievements follow the saved editable count and are cumulative", () => {
  const earned = automaticBadges(profile({ holdings: [], tradeAdsCreated: 10000 }), []);
  assert.deepEqual(earned, ["boundless-trader", "active-trader", "frequent-trader", "trade-advertiser"]);
  assert.deepEqual(automaticBadges(profile({ holdings: [], tradeAdsCreated: 9 }), []), []);
  assert.equal(AUTO_BADGE_IDS.size, 34);
});

test("Doligang is replaced by a group-only badge; saved manual IDs and a different username cannot grant it", () => {
  const p = profile({ holdings: [], badges: ["roligang"] });
  const membership = { groupId: 34784746, userId: 1234567, username: p.username, member: true,
    checkedAt: new Date().toISOString() };
  assert.ok(AUTO_BADGE_IDS.has("roligang"));
  assert.ok(!effectiveBadges(p, []).includes("roligang"));
  assert.ok(effectiveBadges(p, [], membership).includes("roligang"));
  assert.ok(!effectiveBadges(p, [], { ...membership, member: false }).includes("roligang"));
  assert.ok(!effectiveBadges(p, [], { ...membership, groupId: 999 }).includes("roligang"));
  assert.ok(!effectiveBadges({ ...p, username: "someone_else" }, [], membership).includes("roligang"));
  assert.ok(!effectiveBadges(p, [], { ...membership, checkedAt: "2000-01-01T00:00:00Z" }).includes("roligang"));
  assert.deepEqual(p.badges, ["roligang"]);
});

test("complete katana and accessory sets are required, not one matching item", () => {
  const types = ["Hat", "Face", "Gear", "Hair", "Face Accessory", "Neck Accessory", "Shoulder Accessory", "Front Accessory", "Back Accessory", "Waist Accessory"];
  const ids = ["18017365", "18776718", "20577851", "21294489", "22787168", "25545089", "7", "8", "9", "10"];
  const items = types.map((type, i) => ({ id: `1:${ids[i]}`, type, name: `Item ${i}`, value: 1, rap: 1 }));
  const p = profile({ holdings: items.map(item => ({ id: item.id, quantity: 1 })) });
  const earned = automaticBadges(p, items);
  assert.ok(earned.includes("epic-blade-collector") && earned.includes("accessorized"));
  assert.ok(!automaticBadges({ ...p, holdings: p.holdings.slice(1) }, items).includes("epic-blade-collector"));
});

test("legacy trade count defaults to zero; invalid or oversized counts cannot be saved", () => {
  const legacy = profile(); delete legacy.tradeAdsCreated;
  assert.equal(validateProfile(legacy).tradeAdsCreated, 0);
  assert.equal(validateProfile(profile({ tradeAdsCreated: 146 })).tradeAdsCreated, 146);
  for (const count of [-1, 1.5, "10", null, 1000000001]) {
    assert.throws(() => validateProfile(profile({ tradeAdsCreated: count })));
  }
});

test("item families earn their badges without accepting lookalike names", () => {
  const names = ["Lucky Cat", "White Sparkle Time Fedora", "Lord of the Federation",
    "Immortal Sword: The Piece Maker", "Silver King of the Night"];
  const items = names.map((name, i) => ({ id: `1:${i + 1}`, name, type: "Hat", value: 1, rap: 1 }));
  const holdings = items.map(item => ({ id: item.id, quantity: 1 }));
  const earned = automaticBadges(profile({ holdings }), items);
  for (const id of ["lucky-cat", "sparkly", "federated", "enduring", "evening-royalty"]) assert.ok(earned.includes(id), id);
  const lookalikes = [
    { id: "1:1", name: "DIY Dominus Empyreus", value: null, rap: 1 },
    { id: "1:2", name: "DIY White Sparkle Time Fedora", value: null, rap: 1 },
    { id: "1:3", name: "Fool of the Federation", value: null, rap: 1 },
  ];
  assert.deepEqual(automaticBadges(profile({ holdings: lookalikes.map(item => ({ id: item.id, quantity: 1 })) }), lookalikes), []);
});

test("value and ownership-fraction thresholds include the exact boundary", () => {
  const base = { ...infernus, value: 100000, available: 10 };
  const earned = automaticBadges(profile(), [base]);
  assert.ok(earned.includes("value-100k") && earned.includes("modest-enthusiasm"));
  assert.ok(!earned.includes("unhealthy-obsession"));
  const below = automaticBadges(profile(), [{ ...base, value: 99999, available: 11 }]);
  assert.ok(!below.includes("value-100k") && !below.includes("modest-enthusiasm"));
});
