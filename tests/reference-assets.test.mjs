import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { extractBadgeArtwork, extractNavigationArtwork, referenceUrl } from "../tools/import-badge-assets.mjs";

test("reference import requires an explicit trusted URL instead of a default personal profile", () => {
  assert.equal(referenceUrl("https://www.rolimons.com/player/123", "player"), "https://www.rolimons.com/player/123");
  for (const value of [undefined, "http://www.rolimons.com/player/123",
    "https://evil.test/player/123", "https://www.rolimons.com/player/123?extra=1"]) {
    assert.throws(() => referenceUrl(value, "player"), /reference URL/i);
  }
});

test("artwork provenance does not publish a player's profile identifier", async () => {
  for (const file of ["badge-artwork.json", "ui-artwork.json"]) {
    const manifest = JSON.parse(await readFile(new URL(`../site/data/${file}`, import.meta.url), "utf8"));
    assert.equal(manifest.source, "https://www.rolimons.com");
  }
});

test("reference artwork extraction preserves the original SVG bytes, not a redraw", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g><path d="M1 2h3"/></g></svg>';
  const html = `<div class="badge_outer_container"><span>${svg}</span><div class="badge_title">Verified</div><div class="badge_description">Verify your account on the site</div></div>`;
  const [badge] = extractBadgeArtwork(html, [{ id: "verified", name: "Verified" }]);
  assert.equal(badge.svg, svg);
  assert.equal(badge.description, "Verify your account on the site");
});

test("import rejects executable SVG content", () => {
  const html = '<div class="badge_outer_container"><svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg><div class="badge_title">Verified</div>';
  assert.throws(() => extractBadgeArtwork(html, [{ id: "verified", name: "Verified" }]), /unsafe/i);
});

test("navigation importer keeps original path data", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1 2h3" fill="currentColor"/></svg>';
  const html = `<div class="site_navbar_menu_icon_svg">${svg}</div><div class="navbar_menu_item_title">Catalog</div>`;
  assert.equal(extractNavigationArtwork(html)[0].svg, svg);
});

test("all 46 original badge files match their recorded source hashes", async () => {
  const manifest = JSON.parse(await readFile(new URL("../site/data/badge-artwork.json", import.meta.url), "utf8"));
  assert.equal(manifest.badges.length, 46);
  for (const badge of manifest.badges) {
    const svg = await readFile(new URL(`../site/assets/rolibadges/${badge.id}.svg`, import.meta.url));
    assert.equal(createHash("sha256").update(svg).digest("hex"), badge.sha256);
  }
  const medal = await readFile(new URL("../site/assets/reference-medal.svg", import.meta.url));
  assert.equal(createHash("sha256").update(medal).digest("hex"), manifest.medal.sha256);
});
