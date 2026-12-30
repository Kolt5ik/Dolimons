import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { BADGES } from "../site/js/badge-data.mjs";

function text(value = "") {
  return value.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}

export function firstSvg(html) {
  const start = html.search(/<svg\b/i);
  if (start < 0) throw new Error("Missing original SVG artwork.");
  const tail = html.slice(start);
  let depth = 0;
  for (const token of tail.matchAll(/<\/?svg\b[^>]*>/gi)) {
    depth += token[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return tail.slice(0, token.index + token[0].length);
  }
  throw new Error("Incomplete original SVG artwork.");
}

export function validateSvg(svg) {
  if (!/<svg\b[^>]*xmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)
    || /<script\b|<foreignObject\b|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?:https?:|javascript:|data:)|url\(\s*["']?(?:https?:|data:)/i.test(svg)) {
    throw new Error("Unsafe SVG content; original artwork was not imported.");
  }
}

export function extractBadgeArtwork(html, catalogue = BADGES) {
  return html.split('<div class="badge_outer_container">').slice(1).map(part => {
    const name = text(part.match(/class="badge_title">([\s\S]*?)<\/div>/)?.[1]);
    const badge = catalogue.find(badge => badge.name === name);
    if (!badge) throw new Error(`Unknown reference badge: ${name}`);
    const svg = firstSvg(part);
    validateSvg(svg);
    return { id: badge.id, name, svg,
      description: text(part.match(/class="badge_description">([\s\S]*?)<\/div>/)?.[1]) };
  });
}

export function extractNavigationArtwork(html) {
  return html.split('<div class="site_navbar_menu_icon_svg">').slice(1).map(part => {
    const name = text(part.match(/class="navbar_menu_item_title">([^<]+)/)?.[1]);
    if (!/^(Trading|Catalog|UGC|Players|Games|Groups|Deals|Search|More)$/.test(name)) throw new Error("Unknown navigation icon.");
    const svg = firstSvg(part);
    validateSvg(svg);
    return { id: name.toLowerCase(), svg };
  });
}

export function referenceUrl(value, page) {
  const pattern = page === "player" ? /^https:\/\/www\.rolimons\.com\/player\/[1-9]\d{0,15}$/
    : /^https:\/\/www\.rolimons\.com\/playerrolibadges\/[1-9]\d{0,15}$/;
  if (typeof value !== "string" || !pattern.test(value)) throw Error("Provide an explicit public reference URL.");
  return value;
}

async function main() {
  const source = referenceUrl(process.argv[2], "playerrolibadges");
  const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Reference returned HTTP ${response.status}.`);
  const html = await response.text();
  const badges = extractBadgeArtwork(html);
  if (badges.length !== 46 || new Set(badges.map(b => b.id)).size !== 46) throw new Error("Incomplete reference badge set.");
  const directory = new URL("../site/assets/rolibadges/", import.meta.url);
  await mkdir(directory, { recursive: true });
  const manifest = { source: new URL(source).origin, fetchedAt: new Date().toISOString(), badges: [] };
  for (const badge of badges) {
    await writeFile(new URL(`${badge.id}.svg`, directory), badge.svg);
    manifest.badges.push({ id: badge.id, name: badge.name, description: badge.description,
      sha256: createHash("sha256").update(badge.svg).digest("hex") });
  }
  const medal = firstSvg(html.match(/<svg class="svg1"[\s\S]*?<\/svg>/)?.[0] ?? "");
  validateSvg(medal);
  await writeFile(new URL("../site/assets/reference-medal.svg", import.meta.url), medal);
  manifest.medal = { sha256: createHash("sha256").update(medal).digest("hex") };
  const navigationResponse = await fetch("https://www.rolimons.com/catalog", { signal: AbortSignal.timeout(30000) });
  if (!navigationResponse.ok) throw new Error("Could not import original navigation artwork.");
  const navigationHtml = await navigationResponse.text();
  const navigation = extractNavigationArtwork(navigationHtml);
  if (navigation.length !== 9) throw new Error("Incomplete reference navigation.");
  const brand = navigationHtml.match(/<a[^>]*class="[^"]*\bnavbar-brand\b[^"]*"[^>]*>([\s\S]*?)<\/a>/);
  const logo = firstSvg(brand?.[1] ?? "");
  validateSvg(logo);
  const roliLink = navigationHtml.match(/<a[^>]*href="\/rolibadges"[^>]*>([\s\S]*?)<\/a>/);
  const roli = firstSvg(roliLink?.[1] ?? "");
  validateSvg(roli);
  navigation.push({ id: "rolibadges", svg: roli });
  const symbols = navigation.map(({ id, svg }) => {
    const viewBox = svg.match(/\bviewBox="([^"]+)"/)?.[1];
    if (!viewBox || !/^[0-9 .,-]+$/.test(viewBox)) throw new Error("Unexpected navigation viewport.");
    return `<symbol id="${id}" viewBox="${viewBox}">${svg}</symbol>`;
  }).join("\n");
  await writeFile(new URL("../site/assets/reference-navigation.svg", import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols}\n</svg>`);
  await writeFile(new URL("../site/assets/reference-logo.svg", import.meta.url), logo);
  manifest.navigation = navigation.map(({ id, svg }) => ({ id, sha256: createHash("sha256").update(svg).digest("hex") }));
  await mkdir(new URL("../site/data/", import.meta.url), { recursive: true });
  await writeFile(new URL("../site/data/badge-artwork.json", import.meta.url), JSON.stringify(manifest, null, 2));
  console.log(`Imported ${badges.length} original SVG artworks without redrawing. Source hashes recorded.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
