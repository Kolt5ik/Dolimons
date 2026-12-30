const TYPES = {
  8: "Hat", 18: "Face", 19: "Gear", 41: "Hair", 42: "Face Accessory",
  43: "Neck Accessory", 44: "Shoulder Accessory", 45: "Front Accessory",
  46: "Back Accessory", 47: "Waist Accessory", 64: "Clothing",
};

export function retryDelay(value, now = Date.now()) {
  if (value && /^\d+$/.test(value)) return Math.max(60, Number(value));
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(60, Math.ceil((date - now) / 1000)) : 300;
}

export async function readLimitedText(response) {
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 5 * 1024 * 1024) throw new Error("Source response too large.");
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { await reader.cancel(); reader.releaseLock(); }
}

function amount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function thumbnail(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /(^|\.)rbxcdn\.com$/.test(url.hostname) ? url.href : "";
  } catch {
    return "";
  }
}

export function parseCatalogPage(html) {
  const match = html.match(/var item_details\s*=\s*(\{[\s\S]*?\});\s*var categories/);
  if (!match) throw new Error("Catalog format changed; no data was updated.");
  const data = JSON.parse(match[1]);
  const entries = Object.entries(data);
  if (!entries.length) throw new Error("Catalog format is empty.");
  return entries.map(([id, row]) => {
    if (!/^[12]:[1-9]\d{0,15}$/.test(id) || !Array.isArray(row) ||
      row.length < 24 || typeof row[0] !== "string" || row[0].length > 180) {
      throw new Error("Catalog item format changed.");
    }
    return {
      id, assetId: id.split(":")[1], name: row[0], acronym: row[15] ?? "",
      type: id.startsWith("2:") ? "Bundle" : (TYPES[String(row[1]).split(":")[1]] ?? "Accessory"),
      price: row[5] > 0 ? amount(row[5]) : null, rap: amount(row[8]), value: amount(row[16]),
      available: amount(row[9]), premium: amount(row[10]),
      demand: Number.isInteger(row[17]) ? row[17] : -1,
      trend: Number.isInteger(row[18]) ? row[18] : -1,
      projected: row[19] === 1, rare: row[21] === 1, image: thumbnail(row[23]),
    };
  });
}

export function parseItemApi(data) {
  if (data?.success !== true || (!data.items && !data.assets)) {
    throw new Error("Item API format changed.");
  }
  const entries = data.items
    ? Object.entries(data.items).map(([id, row]) => [`1:${id}`, row])
    : [...Object.entries(data.assets).map(([id, row]) => [`1:${id}`, row]),
      ...Object.entries(data.bundles ?? {}).map(([id, row]) => [`2:${id}`, row])];
  if (!entries.length) throw new Error("Item API format is empty.");
  return entries.map(([id, row]) => {
    if (!/^[12]:[1-9]\d{0,15}$/.test(id) || !Array.isArray(row) || row.length < 7 ||
      typeof row[0] !== "string") throw new Error("Item API quote format changed.");
    return { id, name: row[0], acronym: row[1] ?? "", rap: amount(row[2]),
      value: amount(row[3]), demand: row[5], trend: row[6] };
  });
}
