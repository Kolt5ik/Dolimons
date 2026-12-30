// Public identities checked through Roblox Users API on 2026-12-28; listing grants no permissions.
export const STAFF = [
  { robloxId: "4007717621", username: "parnishka02020", role: "Team" },
  { robloxId: "8762548764", username: "oyuamn", role: "Team" },
  { robloxId: "2602766604", username: "idkkitti", role: "Team" },
  { robloxId: "2291589511", username: "sjfkdjfifjfjfjfjfj", role: "Team" },
  { robloxId: "6002907523", username: "w5ffx1", role: "Team" },
];

export function staffRoster(records = []) {
  const people = new Map(STAFF.map(person => [person.username.toLowerCase(), {
    ...person, href: `https://www.roblox.com/users/${person.robloxId}/profile`,
  }]));
  for (const record of records) {
    const key = record.profile.username.toLowerCase();
    people.set(key, { ...people.get(key), username: record.profile.username,
      role: record.creator ? "Owner" : record.role, creator: record.creator,
      href: `#/profile/${record.id}` });
  }
  return [...people.values()];
}
