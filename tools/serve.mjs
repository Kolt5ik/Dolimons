import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createAvatarHandler } from "../supabase/functions/_shared/avatar.mjs";
import { createGroupHandler } from "../supabase/functions/_shared/group.mjs";
import { createMarketHandler } from "./market-feed.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon" };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.rbxcdn.com; connect-src 'self' https://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

export function createStaticServer({ root = fileURLToPath(new URL("../site/", import.meta.url)), base = "/",
  marketHandler = createMarketHandler() } = {}) {
  const directory = resolve(root);
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)) throw new Error("Invalid server base path.");
  const routes = new Map([[`${base}api/avatar`, createAvatarHandler()], [`${base}api/group`, createGroupHandler()],
    [`${base}api/market`, marketHandler]]);
  return createServer(async (request, response) => {
    response.setHeader("Content-Security-Policy", CSP);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader("Cache-Control", "no-cache");
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405, { Allow: "GET, HEAD" }).end("Method not allowed");
      return;
    }
    try {
      const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      if (!pathname.startsWith(base)) throw new Error("Not found");
      const handler = routes.get(pathname);
      if (handler) {
        const result = await handler(new Request(new URL(request.url, "http://localhost"), { method: request.method }));
        response.writeHead(result.status, Object.fromEntries(result.headers));
        response.end(request.method === "HEAD" ? undefined : await result.text());
        return;
      }
      const relative = pathname.slice(base.length) || "index.html";
      if (relative.split(/[\\/]/).some(part => part.startsWith("."))) throw new Error("Not found");
      const path = await realpath(resolve(directory, relative));
      if (!path.startsWith(directory + sep) || !(await stat(path)).isFile()) throw new Error("Not found");
      const body = await readFile(path);
      response.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Content-Length": body.length });
      response.end(request.method === "HEAD" ? undefined : body);
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173);
  const base = process.env.BASE_PATH ?? "/";
  const server = createStaticServer({ base });
  server.on("error", error => { console.error(`Server failed: ${error.message}`); process.exitCode = 1; });
  server.listen(port, "127.0.0.1", () => console.log(`Dolimons: http://127.0.0.1:${port}${base}`));
}
