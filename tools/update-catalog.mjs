import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseCatalogPage } from "../supabase/functions/_shared/market.mjs";

const source = "https://www.rolimons.com/catalog";
const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Catalog source returned HTTP ${response.status}. Existing snapshot was not changed.`);
const items = parseCatalogPage(await response.text());
if (items.length < 100) throw new Error("Incomplete catalog response. Existing snapshot was not changed.");
const directory = fileURLToPath(new URL("../site/data/", import.meta.url));
await mkdir(directory, { recursive: true });
await writeFile(`${directory}/catalog.json`, JSON.stringify({
  source, fetchedAt: new Date().toISOString(), live: false, items,
}));
console.log(`Saved ${items.length} catalog items. This is a dated snapshot, not a live feed.`);
