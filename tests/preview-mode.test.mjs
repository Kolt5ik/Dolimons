import test from "node:test";
import assert from "node:assert/strict";
import { createDemo, saveDraft, loadPreviewDraft } from "../site/js/store.mjs";

test("public hosting never creates or restores the owner's demo as the visitor's account", () => {
  const storage = { getItem() { throw Error("Public startup must not read a local draft."); } };
  for (const url of ["https://kolt5ik.github.io/Dolimons/", "https://example.com/?host=localhost",
    "https://localhost.example.com/", "https://127.0.0.1.example.com/", "file:///site/index.html"]) {
    assert.equal(loadPreviewDraft(storage, [], url), null, url);
  }
});

test("local preview keeps the existing profile and history without migrating or clearing it", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const before = createDemo([], "2026-12-28T00:00:00Z");
  before.profile.holdings = [{ id: "1:31101391", quantity: 2 }];
  before.profile.wishlist = ["1:31101391"];
  before.profile.tradeAdsCreated = 146;
  saveDraft(storage, before);
  const raw = values.get("limited-studio.draft.v1");
  assert.equal(loadPreviewDraft(storage, [], "https://kolt5ik.github.io/Dolimons/"), null);
  for (const url of ["http://127.0.0.1:4173/", "http://localhost:4175/"]) {
    const restored = loadPreviewDraft(storage, [], url);
    assert.deepEqual(restored.profile.holdings, before.profile.holdings);
    assert.deepEqual(restored.profile.manualPoints, before.profile.manualPoints);
    assert.deepEqual(restored.profile.wishlist, before.profile.wishlist);
    assert.deepEqual(restored.history, before.history);
    assert.equal(restored.profile.tradeAdsCreated, 146);
  }
  assert.equal(values.get("limited-studio.draft.v1"), raw);
});
