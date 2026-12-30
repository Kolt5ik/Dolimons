import test from "node:test";
import assert from "node:assert/strict";
import { STAFF, staffRoster } from "../site/js/staff-data.mjs";

test("static staff contains the five requested teammates and no hardcoded owner identity", () => {
  assert.deepEqual(STAFF.map(person => person.robloxId), ["4007717621", "8762548764", "2602766604", "2291589511", "6002907523"]);
  assert.deepEqual(STAFF.map(person => person.username), ["parnishka02020", "oyuamn", "idkkitti", "sjfkdjfifjfjfjfjfj", "w5ffx1"]);
  assert.ok(STAFF.every(person => person.role === "Team" && !person.creator));
});

test("published staff is merged without duplicate cards or fabricated privileges", () => {
  const member = { id: "public-profile", profile: { username: "oyuamn", robloxId: "8762548764" }, role: "Developer" };
  const roster = staffRoster([member]);
  assert.equal(roster.length, 5);
  assert.equal(roster.filter(person => person.username === "oyuamn").length, 1);
  assert.equal(roster.find(person => person.username === "oyuamn").href, "#/profile/public-profile");
  assert.equal(member.creator, undefined);
  assert.match(staffRoster()[0].href, /^https:\/\/www\.roblox\.com\/users\/4007717621\/profile$/);
});
