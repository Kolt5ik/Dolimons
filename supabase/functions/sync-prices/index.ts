import { createSyncHandler } from "../_shared/sync-handler.mjs";

function serverKey(): string {
  const direct = Deno.env.get("SUPABASE_SECRET_KEY");
  if (direct) return direct;
  try {
    const named = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (typeof named.default === "string") return named.default;
  } catch {
    console.error("Invalid server key configuration.");
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

Deno.serve(createSyncHandler({
  url: Deno.env.get("SUPABASE_URL") ?? "",
  key: serverKey(),
  secret: Deno.env.get("SYNC_SECRET") ?? "",
}));
