import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { extractUiArtwork } from "../tools/import-ui-assets.mjs";

test("profile icon extraction keeps single-quoted original SVG intact", () => {
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M1 2h3' fill='#7a8288'/></svg>";
  const [icon] = extractUiArtwork(`${svg}<h6 class="stat-header">Value</h6>`, { requireComplete: false });
  assert.equal(icon.id, "value");
  assert.equal(icon.svg, svg);
  assert.throws(() => extractUiArtwork("<html></html>"), /incomplete/i);
});

test("profile and menu icons match their recorded source bytes", async () => {
  const manifest = JSON.parse(await readFile(new URL("../site/data/ui-artwork.json", import.meta.url), "utf8"));
  assert.equal(manifest.icons.length, 28);
  for (const icon of manifest.icons) {
    const svg = await readFile(new URL(`../site/assets/reference-ui/${icon.id}.svg`, import.meta.url));
    assert.equal(createHash("sha256").update(svg).digest("hex"), icon.sha256);
  }
});
