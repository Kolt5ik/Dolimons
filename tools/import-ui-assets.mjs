import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { firstSvg, validateSvg, referenceUrl } from "./import-badge-assets.mjs";

const menuIcons = {
  "UGC Limiteds": "ugc-limiteds", "New UGC Items": "new-ugc-items",
  "New UGC Emotes": "new-ugc-emotes", "New UGC Makeup": "new-ugc-makeup",
  "Free UGC Limiteds": "free-ugc-limiteds", "Deleted UGC Items": "deleted-ugc-items",
  "Deleted UGC Limiteds": "deleted-ugc-limiteds", "UGC Limiteds Game": "ugc-limiteds-game",
  "Game Catalog": "game-catalog", "Game Table": "game-table", "Promotion Rates": "promotion-rates",
  "Request Game": "request-game", "Developer Community Staff": "developer-community-staff",
  "My Profile": "my-profile", "Create Trade Ad": "create-trade-ad", "My Trade Ads": "my-trade-ads",
  "My Trade Settings": "trade-settings", "Logout": "logout", "Trade Ads": "trade-ads",
};

export function extractUiArtwork(html, { requireComplete = true } = {}) {
  const icons = new Map();
  const add = (id, markup) => {
    const svg = firstSvg(markup);
    validateSvg(svg);
    icons.set(id, { id, svg });
  };
  for (const match of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = match[1].match(/class="navbar_item_title">([^<]+)</)?.[1];
    if (Object.hasOwn(menuIcons, title)) add(menuIcons[title], match[1]);
    if (/href="\/history\/\d+"/.test(match[0])) add("history", match[1]);
    if (/href="https:\/\/www\.roblox\.com\/users\/\d+\/trade"/.test(match[0])) add("send-trade", match[1]);
    if (/title="View on Roblox"/.test(match[0])) add("external", match[1]);
  }
  for (const [label, id] of [["Value", "value"], ["RAP", "rap"], ["Collectibles", "collectibles"],
    ["Rank", "rank"], ["Status", "status"], ["Previous Names", "previous-names"]]) {
    const at = html.indexOf(`>${label}</h6>`);
    if (at !== -1) {
      const prefix = html.slice(0, at);
      add(id, prefix.slice(prefix.lastIndexOf("<svg")));
    }
  }
  if (requireComplete && icons.size !== Object.keys(menuIcons).length + 9) throw new Error("Incomplete original UI artwork.");
  return [...icons.values()];
}

async function main() {
  const source = referenceUrl(process.argv[2], "player");
  const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Reference returned HTTP ${response.status}.`);
  const icons = extractUiArtwork(await response.text());
  const directory = new URL("../site/assets/reference-ui/", import.meta.url);
  await mkdir(directory, { recursive: true });
  const manifest = { source: new URL(source).origin, fetchedAt: new Date().toISOString(), icons: [] };
  const symbols = [];
  for (const { id, svg } of icons) {
    await writeFile(new URL(`${id}.svg`, directory), svg);
    manifest.icons.push({ id, sha256: createHash("sha256").update(svg).digest("hex") });
    const viewBox = svg.match(/\bviewBox=(["'])(.*?)\1/)?.[2];
    if (!viewBox || !/^[0-9 .,-]+$/.test(viewBox)) throw new Error("Invalid reference viewport.");
    let paths = svg.replace(/^<svg\b[^>]*>/i, "").replace(/<\/svg>$/i, "");
    // The source colors status dynamically; keep its path and inherit the simulator presence color.
    if (id === "status") paths = paths.replace(/fill="#7a8288"/g, 'fill="currentColor"');
    symbols.push(`<symbol id="${id}" viewBox="${viewBox}">${paths}</symbol>`);
  }
  await writeFile(new URL("../site/assets/reference-ui.svg", import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join("\n")}\n</svg>`);
  await writeFile(new URL("../site/data/ui-artwork.json", import.meta.url), JSON.stringify(manifest, null, 2));
  console.log(`Imported ${icons.length} original profile and menu icons; source SVG hashes recorded.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
