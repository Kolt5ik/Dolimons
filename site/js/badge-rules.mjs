import { BADGES, validateBadges } from "./badge-data.mjs";
import { portfolioTotals } from "./domain.mjs";

const serialBadges = new Set(["serial-1", "l337", "sequential-serial", "low-serial"]);
export const AUTO_BADGE_IDS = new Set(BADGES.filter(badge =>
  badge.id === "roligang" ||
  (badge.group === "trading" && !serialBadges.has(badge.id)) ||
  (badge.group === "website" && badge.id !== "verified")).map(badge => badge.id));
const katanaIds = ["18017365", "18776718", "20577851", "21294489", "22787168", "25545089"].map(id => `1:${id}`);
const accessoryTypes = ["Hat", "Face", "Gear", "Hair", "Face Accessory", "Neck Accessory",
  "Shoulder Accessory", "Front Accessory", "Back Accessory", "Waist Accessory"];

export function automaticBadges(profile, items, membership = null) {
  const quotes = new Map(items.map(item => [item.id, item]));
  const owned = profile.holdings.map(holding => ({ ...holding, item: quotes.get(holding.id) })).filter(row => row.item);
  const totals = portfolioTotals(profile.holdings, items);
  const earned = new Set();
  const grant = (id, condition) => { if (condition) earned.add(id); };
  const age = Date.now() - Date.parse(membership?.checkedAt);
  grant("roligang", membership?.groupId === 34784746 && membership?.member === true &&
    Number.isSafeInteger(membership.userId) && membership.userId > 0 &&
    membership.username?.toLowerCase() === profile.username?.toLowerCase() && age >= -60000 && age < 120000);
  const count = predicate => owned.reduce((sum, row) => sum + (predicate(row.item) ? row.quantity : 0), 0);
  const any = predicate => owned.some(row => predicate(row.item));
  for (const [id, minimum] of [["value-20m", 20000000], ["value-10m", 10000000], ["value-5m", 5000000],
    ["value-1m", 1000000], ["value-500k", 500000], ["value-100k", 100000]]) {
    grant(id, totals.value !== null && totals.value >= minimum);
  }
  for (const [id, minimum] of [["boundless-trader", 10000], ["active-trader", 1000], ["frequent-trader", 100], ["trade-advertiser", 10]]) {
    grant(id, (profile.tradeAdsCreated ?? 0) >= minimum);
  }
  for (const [id, minimum] of [["incurable-collector", 1000], ["devout-collector", 100], ["collector", 10]]) {
    grant(id, totals.count >= minimum);
  }
  const largestHoard = profile.holdings.reduce((maximum, row) => Math.max(maximum, row.quantity), 0);
  for (const [id, minimum] of [["mega-hoarder", 100], ["hoarder", 50], ["mini-hoarder", 10]]) grant(id, largestHoard >= minimum);
  const rares = count(item => item.rare === true);
  for (const [id, minimum] of [["rare-supremist", 10], ["rare-enthusiast", 3], ["rare-owner", 1]]) grant(id, rares >= minimum);
  for (const [id, fraction] of [["uncontrollable-addiction", .5], ["unhealthy-obsession", .25], ["modest-enthusiasm", .1]]) {
    grant(id, owned.some(row => Number.isFinite(row.item.available) && row.item.available >= 2 &&
      row.quantity / row.item.available >= fraction));
  }
  // shortcut: families follow published catalog names; curate IDs if a family is renamed.
  const name = item => item.name.trim();
  grant("lucky-cat", any(item => /^Lucky Cat$/i.test(name(item))));
  grant("dominator", any(item => /^Dominus \w+$/i.test(name(item))));
  grant("big-dominator", any(item => /^Dominus (Empyreus|Frigidus|Astra|Infernus|Pittacium|Aureus|Messor|Rex)$/i.test(name(item))));
  grant("sparkly", any(item => /^(?:(Purple|Red|Green|Midnight Blue|Teal|Orange|Black|Pink|Sky Blue|White) )?Sparkle Time Fedora$/i.test(name(item))));
  grant("federated", any(item => /\bFederation\b/i.test(name(item)) && Number.isFinite(item.value) && item.value > 0));
  grant("enduring", any(item => /\bImmortal Sword\b/i.test(name(item))));
  grant("evening-royalty", any(item => /\bKing of the Night$/i.test(name(item))));
  const noobs = count(item => /^(Noob Attack[:!]|Noob Assist:)|\bPocket Pals?$|^Bag O' Noobs$/i.test(name(item)));
  grant("noobie", noobs >= 15); grant("noob", noobs >= 5);
  const ids = new Set(profile.holdings.map(row => row.id));
  grant("epic-blade-collector", katanaIds.every(id => ids.has(id)));
  const types = new Set(owned.map(row => row.item.type === "Hair Accessory" ? "Hair" : row.item.type));
  grant("accessorized", accessoryTypes.every(type => types.has(type)));
  return BADGES.filter(badge => earned.has(badge.id)).map(badge => badge.id);
}

export function effectiveBadges(profile, items, membership = null) {
  const manual = validateBadges(profile.badges ?? []).filter(id => !AUTO_BADGE_IDS.has(id));
  const earned = new Set([...manual, ...automaticBadges(profile, items, membership)]);
  return BADGES.filter(badge => earned.has(badge.id)).map(badge => badge.id);
}
