import test from "node:test";
import assert from "node:assert/strict";
import { BADGES, BADGE_GROUPS, BADGE_STRIP_ORDER, validateBadges, toggleBadge, badgeSummary, badgeText } from "../site/js/badge-data.mjs";
import { validateProfile, setWishlist, portfolioTotals } from "../site/js/domain.mjs";

test("badge collection matches the supplied 8 + 5 + 33 reference", () => {
  assert.equal(BADGES.length, 46);
  assert.equal(new Set(BADGES.map(badge => badge.id)).size, 46);
  assert.deepEqual(BADGE_GROUPS.map(group => BADGES.filter(b => b.group === group.id).length), [8, 5, 33]);
});

test("profile strip starts with value tiers and keeps every legacy badge exactly once", () => {
  assert.deepEqual(validateBadges(BADGE_STRIP_ORDER).sort(), BADGES.map(badge => badge.id).sort());
  assert.deepEqual(BADGE_STRIP_ORDER.slice(0, 6), ["value-20m", "value-10m", "value-5m", "value-1m", "value-500k", "value-100k"]);
  assert.equal(BADGE_STRIP_ORDER.at(-1), "roligang");
});

test("public badge copy uses Dolimons branding while legacy identifiers stay intact", () => {
  assert.equal(badgeText("RoliBadges · Rolimon's · Rolimon’s · Rolimons · Roli Award · Roligang"),
    "DoliBadges · Dolimons · Dolimons · Dolimons · Doli Award · Doligang");
  assert.ok(BADGES.some(badge => badge.id === "roligang"));
});

test("badge selection is bounded, unique and cannot grant creator or staff privileges", () => {
  assert.deepEqual(validateBadges(["verified", "roligang"]), ["verified", "roligang"]);
  assert.throws(() => validateBadges(["verified", "verified"]));
  assert.throws(() => validateBadges(["creator"]));
  assert.throws(() => validateBadges(["Administrator"]));
  assert.throws(() => validateBadges("verified"));
});

test("issuing and revoking badges updates real category counts", () => {
  let owned = toggleBadge([], "verified");
  owned = toggleBadge(owned, "frequent-trader");
  owned = toggleBadge(owned, "roligang");
  const summary = badgeSummary(owned);
  assert.equal(summary.total, 3);
  assert.equal(summary.website, 2);
  assert.equal(summary.community, 1);
  assert.equal(summary.trading, 0);
  assert.deepEqual(toggleBadge(owned, "verified"), ["frequent-trader", "roligang"]);
});

const legacy = {
  username: "test_collector", displayName: "Test Collector", avatar: 0, robloxId: "",
  holdings: [{ id: "1:31101391", quantity: 3 }], chartMode: "auto",
  manualPoints: [{ at: "2026-12-01", value: 70000000, rap: 1000000 }],
};

test("legacy profile upgrades without losing inventory or custom chart points", () => {
  const upgraded = validateProfile(legacy);
  assert.deepEqual(upgraded.badges, []);
  assert.deepEqual(upgraded.wishlist, []);
  assert.deepEqual(upgraded.holdings, legacy.holdings);
  assert.deepEqual(upgraded.manualPoints, legacy.manualPoints);
  const issued = validateProfile({ ...upgraded, badges: ["verified"] });
  assert.deepEqual(issued.holdings, legacy.holdings);
  assert.deepEqual(issued.manualPoints, legacy.manualPoints);
  assert.equal(issued.creator, undefined);
});

test("wishlist is independent from owned items and rejects duplicate or malformed ids", () => {
  const wishlist = setWishlist([], "1:31101391", true);
  assert.deepEqual(wishlist, ["1:31101391"]);
  assert.deepEqual(setWishlist(wishlist, "1:31101391", false), []);
  assert.throws(() => validateProfile({ ...legacy, wishlist: ["1:1", "1:1"] }));
  assert.throws(() => setWishlist([], "javascript:alert(1)", true));
  const profile = validateProfile({ ...legacy, wishlist });
  assert.equal(portfolioTotals(profile.holdings, [{ id: "1:31101391", value: 70000000, rap: 1000000 }]).value, 210000000);
});
