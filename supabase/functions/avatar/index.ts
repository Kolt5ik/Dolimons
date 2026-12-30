import { createAvatarHandler } from "../_shared/avatar.mjs";

// Public avatar data only; fixed Roblox endpoints, validated usernames and an explicit browser origin.
Deno.serve(createAvatarHandler({ siteOrigin: Deno.env.get("SITE_ORIGIN") ?? "" }));
