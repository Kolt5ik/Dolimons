export const BADGE_GROUPS = [
  { id: "community", name: "Community Badges" },
  { id: "website", name: "Website Badges" },
  { id: "trading", name: "Trading Badges" },
];

const group = (id, rows) => rows.map(([key, name, tone, glyph, mark, description]) =>
  ({ id: key, name, group: id, tone, glyph, mark, description }));

export const BADGES = [
  ...group("community", [
    ["contributor", "Contributor", "amber", "bulb", "", "Contribute content, artwork or code to the community."],
    ["sword-fighting-champion", "Sword Fighting Champion", "amber", "swords", "", "Win a community sword-fighting tournament."],
    ["roli-award-winner", "Roli Award Winner", "gold", "award", "", "Win an annual community award."],
    ["roli-award-nominee", "Roli Award Nominee", "gray", "award", "", "Receive a community award nomination."],
    ["event-winner", "Event Winner", "purple", "trophy", "", "Win a community competition or event."],
    ["game-night-winner", "Game Night Winner", "blue", "game", "", "Win a community game-night event."],
    ["booster", "Booster", "purple", "boost", "", "Support the community as a server booster."],
    ["roligang", "Dolimons", "gray", "graduation", "", "Join UGC Dev on Roblox to earn this exclusive Dolimons badge. Membership is checked for the public username shown here; account ownership is not verified."],
  ]),
  ...group("website", [
    ["boundless-trader", "Boundless Trader", "amber", "refresh", "10000", "Create 10,000 trade advertisements."],
    ["active-trader", "Active Trader", "blue", "refresh", "1000", "Create 1,000 trade advertisements."],
    ["frequent-trader", "Frequent Trader", "green", "refresh", "100", "Create 100 trade advertisements."],
    ["trade-advertiser", "Trade Advertiser", "gray", "refresh", "10", "Create 10 trade advertisements."],
    ["verified", "Verified", "green", "", "Verified", "A self-issued simulator badge, not external account verification."],
  ]),
  ...group("trading", [
    ["value-20m", "20M+", "red", "crown", "20M+", "Own a virtual limited inventory worth at least twenty million Value."],
    ["value-10m", "10M+", "amber", "crown", "10M+", "Own a virtual limited inventory worth at least ten million Value."],
    ["value-5m", "5M+", "purple", "coins", "5M+", "Own a virtual limited inventory worth at least five million Value."],
    ["value-1m", "1M+", "blue", "coins", "1M+", "Own a virtual limited inventory worth at least one million Value."],
    ["value-500k", "500K+", "green", "coins", "500K+", "Own a virtual limited inventory worth at least five hundred thousand Value."],
    ["value-100k", "100K+", "gray", "coins", "100K+", "Own a virtual limited inventory worth at least one hundred thousand Value."],
    ["lucky-cat", "Lucky Cat", "purple", "cat", "", "Collect the Lucky Cat item."],
    ["serial-1", "Serial #1", "blue", "", "#1", "Collect a serial #1 limited."],
    ["l337", "L337", "blue", "", "#1337", "Collect a limited with serial #1337."],
    ["sequential-serial", "Sequential Serial", "blue", "", "123", "Collect a limited with serial #123, #1234 or #12345."],
    ["low-serial", "Low Serial", "green", "", "<#10", "Collect a limited with a serial below #10."],
    ["big-dominator", "Big Dominator", "purple", "dominus", "", "Collect one of the bigger limited domini."],
    ["dominator", "Dominator", "blue", "dominus", "", "Collect any limited dominus."],
    ["sparkly", "Sparkly", "blue", "fedora", "", "Collect a limited Sparkle Time Fedora."],
    ["federated", "Federated", "green", "crown", "", "Collect a valued Federation item."],
    ["enduring", "Enduring", "green", "sword", "", "Collect a limited Immortal Sword."],
    ["epic-blade-collector", "Epic Blade Collector", "blue", "swords", "", "Collect the epic katana set."],
    ["evening-royalty", "Evening Royalty", "green", "stars", "", "Collect a limited King of the Night."],
    ["noobie", "Noobie", "green", "block-person", "15", "Collect fifteen noob items."],
    ["noob", "Noob", "gray", "block-person", "5", "Collect five noob items."],
    ["rare-supremist", "Rare Supremist", "purple", "diamond", "10", "Collect ten rare limiteds."],
    ["rare-enthusiast", "Rare Enthusiast", "blue", "diamond", "3", "Collect three rare limiteds."],
    ["rare-owner", "Rare Owner", "green", "diamond", "", "Collect a rare limited."],
    ["uncontrollable-addiction", "Uncontrollable Addiction", "red", "", "50%", "Collect 50% of one item's available copies."],
    ["unhealthy-obsession", "Unhealthy Obsession", "amber", "", "25%", "Collect 25% of one item's available copies."],
    ["modest-enthusiasm", "Modest Enthusiasm", "purple", "", "10%", "Collect 10% of one item's available copies."],
    ["mega-hoarder", "Mega Hoarder", "purple", "stack", "100", "Collect 100 copies of one item."],
    ["hoarder", "Hoarder", "blue", "stack", "50", "Collect 50 copies of one item."],
    ["mini-hoarder", "Mini Hoarder", "green", "stack", "10", "Collect 10 copies of one item."],
    ["incurable-collector", "Incurable Collector", "purple", "catalog", "1000", "Collect at least 1,000 limiteds."],
    ["devout-collector", "Devout Collector", "blue", "catalog", "100", "Collect at least 100 limiteds."],
    ["collector", "Collector", "green", "catalog", "10", "Collect at least ten limiteds."],
    ["accessorized", "Accessorized", "blue", "accessory", "", "Collect a limited from every accessory type."],
  ]),
];

export const BADGE_STRIP_ORDER = [
  "value-20m", "value-10m", "value-5m", "value-1m", "value-500k", "value-100k",
  "contributor", "sword-fighting-champion", "roli-award-winner", "roli-award-nominee",
  "event-winner", "game-night-winner", "booster", "lucky-cat", "serial-1", "l337", "sequential-serial", "low-serial",
  "big-dominator", "dominator", "sparkly", "federated", "enduring", "epic-blade-collector", "evening-royalty",
  "noobie", "noob", "rare-supremist", "rare-enthusiast", "rare-owner", "accessorized",
  "boundless-trader", "active-trader", "frequent-trader", "trade-advertiser",
  "uncontrollable-addiction", "unhealthy-obsession", "modest-enthusiasm", "mega-hoarder", "hoarder", "mini-hoarder",
  "incurable-collector", "devout-collector", "collector", "verified", "roligang",
];

const ids = new Set(BADGES.map(badge => badge.id));

export function validateBadges(selected) {
  if (!Array.isArray(selected) || selected.length > BADGES.length ||
    selected.some(id => typeof id !== "string" || !ids.has(id)) || new Set(selected).size !== selected.length) {
    throw new Error("Некорректный список DoliBadges.");
  }
  return [...selected];
}

export function toggleBadge(selected, id) {
  validateBadges([id]);
  const current = validateBadges(selected);
  return current.includes(id) ? current.filter(value => value !== id) : [...current, id];
}

export function badgeSummary(selected) {
  const owned = new Set(validateBadges(selected));
  return { total: owned.size, ...Object.fromEntries(BADGE_GROUPS.map(category =>
    [category.id, BADGES.filter(badge => badge.group === category.id && owned.has(badge.id)).length])) };
}

export function badgeText(text) {
  return text.replace(/Rolimon['’]s|Rolimons/gi, "Dolimons")
    .replace(/\bRoliBadges\b/g, "DoliBadges").replace(/\bRoli\b/g, "Doli").replace(/\bRoligang\b/g, "Doligang");
}
