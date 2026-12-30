import test from "node:test";
import assert from "node:assert/strict";
import { parseCatalogPage, parseItemApi } from "../supabase/functions/_shared/market.mjs";

function catalogRow(overrides = {}) {
  const row = ["Dominus Infernus", "asset:8", 26000, 0, 0, 999999999,
    0, 0, 1973087, 7, 7, 26, 0, 0, 0, "Inf", 70000000, 0, 2,
    null, null, 1, 70000000, "https://tr.rbxcdn.com/example/150/150/Hat/Webp/noFilter", 1, 31101391];
  for (const [index, value] of Object.entries(overrides)) row[index] = value;
  return row;
}

test("catalog parser maps published fields without executing JavaScript", () => {
  const html = `var item_details = ${JSON.stringify({ "1:31101391": catalogRow() })}; var categories = {};`;
  const [item] = parseCatalogPage(html);
  assert.equal(item.id, "1:31101391");
  assert.equal(item.value, 70000000);
  assert.equal(item.rap, 1973087);
  assert.equal(item.available, 7);
  assert.equal(item.price, 999999999);
  assert.equal(item.name, "Dominus Infernus");
});

test("missing values stay null, not zero or an invented valuation", () => {
  const html = `var item_details = ${JSON.stringify({ "1:31101391": catalogRow({ 5: -1, 16: null, 8: null }) })}; var categories = {};`;
  const [item] = parseCatalogPage(html);
  assert.equal(item.value, null);
  assert.equal(item.rap, null);
  assert.equal(item.price, null);
  const unavailablePrice = `var item_details = ${JSON.stringify({ "1:31101391": catalogRow({ 5: 0 }) })}; var categories = {};`;
  assert.equal(parseCatalogPage(unavailablePrice)[0].price, null);
});

test("catalog parser rejects changed markup and unsafe thumbnail origins", () => {
  assert.throws(() => parseCatalogPage("<html>Unavailable</html>"), /format/i);
  const html = `var item_details = ${JSON.stringify({ "1:31101391": catalogRow({ 23: "javascript:alert(1)" }) })}; var categories = {};`;
  assert.equal(parseCatalogPage(html)[0].image, "");
});

test("v2 and v3 API schemas normalize to the same quote contract", () => {
  const row = ["Dominus Infernus", "Inf", 1973087, 70000000, 70000000, 0, 2, -1, 1];
  const v2 = parseItemApi({ success: true, items: { "31101391": row } });
  const v3 = parseItemApi({ success: true, assets: { "31101391": row }, bundles: {} });
  assert.equal(v2[0].id, "1:31101391");
  assert.equal(v3[0].value, v2[0].value);
  assert.equal(v3[0].rap, v2[0].rap);
  assert.throws(() => parseItemApi({ success: false }), /format/i);
});
