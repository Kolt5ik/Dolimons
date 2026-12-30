import { createGroupHandler } from "../_shared/group.mjs";

// Public, read-only data for one fixed community; no Roblox cookies or user credentials.
Deno.serve(createGroupHandler({ siteOrigin: Deno.env.get("SITE_ORIGIN") ?? "" }));
