import { config } from "../config.mjs";
import { el, button, icon, emptyState, openDialog } from "./dom.mjs";
import { portfolioTotals, setQuantity, setWishlist, makeSnapshot, validateProfile, validateCatalog } from "./domain.mjs";
import { loadDraft, loadPreviewDraft, saveDraft, withDraftLock, recordMarketHistory } from "./store.mjs";
import { createCloud } from "./cloud.mjs";
import { catalogView } from "./catalog-view.mjs";
import { profileView, directoryView } from "./profile-view.mjs";
import { editorView } from "./editor-view.mjs";
import { itemDialog, aboutDialog, authDialog } from "./dialogs.mjs";
import { createAvatarUpdater } from "./avatar-client.mjs";
import { badgesView } from "./badges-view.mjs";
import { staffView } from "./staff-view.mjs";
import { PLACEHOLDER_PAGES } from "./navigation-data.mjs";
import { createGroupClient } from "./group-client.mjs";
import { ugcView } from "./ugc-view.mjs";
import { groupsView } from "./groups-view.mjs";
import { createLocalMarketClient } from "./market-client.mjs";

const main = document.getElementById("main");
const cloud = createCloud(config);
const refreshAvatars = createAvatarUpdater({ ...config, connected: cloud.configured });
const groupApi = createGroupClient({ ...config, connected: cloud.configured });
const localMarket = createLocalMarketClient();
let catalog, draft, storage, pending = null, ownRecord = null, generation = 0, toastTimer, writing = false;
let marketLoading = false, marketStale = false, marketWarning = "", visibleRecord = null;
let badgeDescriptions = {};

function toast(text, error = false) {
  const element = document.getElementById("toast");
  clearTimeout(toastTimer); element.textContent = text;
  element.classList.toggle("error", error); element.hidden = false;
  toastTimer = setTimeout(() => { element.hidden = true; }, 5000);
}

function environment() {
  const age = Date.now() - Date.parse(catalog.fetchedAt);
  const fresh = catalog.live && !marketStale && age < (cloud.configured ? 15 : 5) * 60000;
  const formatted = new Date(catalog.fetchedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const status = document.getElementById("environment-text");
  status.textContent = `${cloud.configured ? "Connected" : draft ? "Local preview" : "Preview · Accounts offline"} · ${fresh ? "Market updated" : catalog.live ? "Market data stale" : "Catalog snapshot"} ${formatted}${marketWarning ? ` · ${marketWarning}` : ""}`;
  status.title = `Source: ${catalog.source || "bundled snapshot"} · Last successful fetch: ${catalog.fetchedAt}`;
  document.querySelector(".status-dot").classList.toggle("live", fresh);
  const candidate = cloud.configured ? ownRecord?.profile : draft?.profile;
  const accountProfile = candidate?.username ? candidate : null;
  const avatar = document.getElementById("account-avatar");
  document.getElementById("account-label").textContent = accountProfile?.username ?? "Account";
  document.getElementById("account-label").title = accountProfile?.username ?? "Account";
  document.getElementById("account-action-label").textContent = cloud.currentUser() ? "Logout" : "Sign In";
  avatar.hidden = !accountProfile;
  if (avatar.dataset.avatarUsername !== accountProfile?.username) avatar.src = "./assets/avatar-missing.svg";
  avatar.dataset.avatarUsername = accountProfile?.username ?? "";
  avatar.className = "account-avatar";
  document.getElementById("account-icon").toggleAttribute("hidden", Boolean(accountProfile));
}

function localRecord() {
  if (!draft) return null;
  return { id: "demo", profile: draft.profile, history: draft.history, creator: false, demo: true, own: true };
}

function currentProfile() {
  return pending ?? (cloud.configured ? ownRecord?.profile : draft?.profile);
}

function accountRequired() {
  if (cloud.currentUser()) return emptyState("Create your profile",
    "Укажите свой Roblox username в настройках профиля.",
    el("a", { href: "#/studio", class: "button primary" }, "Profile Settings"));
  return emptyState(cloud.configured ? "Sign in to use your profile" : "Accounts are not connected yet",
    cloud.configured ? "Your inventory and settings belong only to your account."
      : "Регистрация временно недоступна. Чужой профиль не используется; ваш профиль появится после подключения входа.",
    button("Account", () => authDialog(cloud, accountActions), "button primary"));
}

async function save(profile) {
  if (!cloud.configured && !draft) throw Error("Войдите в свой аккаунт. Публичный сайт не сохраняет изменения в демопрофиль.");
  if (writing) throw new Error("Дождитесь завершения текущего сохранения.");
  const initialHash = location.hash;
  writing = true;
  try {
    if (cloud.configured) {
      const userId = cloud.currentUser()?.id;
      const saved = await cloud.saveProfile(profile);
      const loaded = await cloud.getProfile(userId);
      if (!loaded) throw new Error("Профиль отправлен, но повторная загрузка не подтверждена. Откройте его заново перед повтором.");
      ownRecord = { ...loaded, profile: saved };
    } else {
      await withDraftLock(() => {
        const latest = storage?.getItem("limited-studio.draft.v1") ? loadDraft(storage, catalog.items) : draft;
        const next = { profile: validateProfile(profile),
          history: makeSnapshot(latest.warning ? draft.history : latest.history, portfolioTotals(profile.holdings, catalog.items)) };
        saveDraft(storage, next, draft.profile);
        draft = next;
      });
    }
    pending = null;
    environment();
  } finally {
    writing = false;
    if (location.hash !== initialHash) route();
  }
}

async function addItem(item, quantity = 1) {
  const profile = currentProfile();
  if (!profile) { authDialog(cloud, accountActions); throw new Error("Сначала войдите и создайте свой профиль."); }
  const next = structuredClone(profile);
  const existing = next.holdings.find(h => h.id === item.id)?.quantity ?? 0;
  next.holdings = setQuantity(next.holdings, item.id, existing + quantity);
  await save(next);
  toast(`${item.name} ×${quantity} added${cloud.configured ? "" : " · saved locally"}`);
  if (location.hash.startsWith("#/profile/")) await route();
  return existing + quantity;
}

async function toggleWish(item) {
  const profile = currentProfile();
  if (!profile) throw new Error("Войдите в аккаунт, чтобы изменить Wishlist.");
  const next = structuredClone(profile), enabled = !(profile.wishlist ?? []).includes(item.id);
  next.wishlist = setWishlist(profile.wishlist ?? [], item.id, enabled);
  await save(next);
  toast(`${item.name} ${enabled ? "added to" : "removed from"} Wishlist`);
  return enabled ? 1 : 0;
}

const itemActions = {
  details: item => {
    const wishMode = new URLSearchParams(location.hash.split("?")[1] ?? "").get("wishlist") === "1";
    itemDialog(item, { add: async (selected, count) => { await addItem(selected, count); await route(); }, wishMode },
      currentProfile()?.holdings.find(h => h.id === item.id)?.quantity ?? 0,
      location.hash.startsWith("#/add-limiteds") && !wishMode);
  },
  add: addItem,
  error: error => toast(error.message, true),
};

const accountActions = {
  toast,
  get localPreview() { return Boolean(draft); },
  async changed() {
    pending = null; ownRecord = null;
    if (cloud.currentUser()) {
      ownRecord = await cloud.getProfile(cloud.currentUser().id);
      if (!ownRecord) {
        ownRecord = { id: cloud.currentUser().id, profile: { username: "",
          displayName: "", avatar: 0, robloxId: "", holdings: [], chartMode: "auto", manualPoints: [] },
          history: [], creator: false, own: true };
      }
    }
    environment(); location.hash = cloud.currentUser() ? "#/studio" : "#/catalog"; await route();
  },
};

async function share(record) {
  const url = `${location.href.split("#")[0]}#/profile/${record.id}`;
  if (record.demo) {
    toast("Это локальный профиль. Для общей ссылки сначала подключите Supabase.", true); return;
  }
  try { await navigator.clipboard.writeText(url); toast("Profile link copied"); }
  catch {
    openDialog("Profile link", el("div", {}, el("p", {}, "Copy this public profile link:"),
      el("input", { value: url, readonly: true, "aria-label": "Public profile link" })));
  }
}

async function loadRecord(id = "me") {
  if (!cloud.configured) return ["demo", "me"].includes(id) ? localRecord() : null;
  if (id === "demo") throw new Error("Локальный демопрофиль не опубликован.");
  if (id === "me") {
    if (!cloud.currentUser()) return null;
    const record = await cloud.getProfile(cloud.currentUser().id);
    if (record) ownRecord = record;
    return record;
  }
  return cloud.getProfile(id);
}

async function groupRecord(record) {
  if (!record) return record;
  try { return { ...record, groupMembership: await groupApi.membership(record.profile.username) }; }
  catch (error) { return { ...record, groupError: error.message }; }
}

async function route() {
  if (!catalog || writing) return;
  const ticket = ++generation;
  const hash = location.hash || "#/catalog";
  const [path, query = ""] = hash.slice(2).split("?");
  const [section, id] = path.split("/");
  const isLocal = !cloud.configured;
  const groupsPage = section === "groups" || (section === "blank" && id === "groups");
  main.classList.toggle("groups-layout", groupsPage);
  document.querySelector(".environment-bar").hidden = groupsPage;
  let view, recordForView = null;
  document.querySelectorAll(".nav-item[data-route]").forEach(link => link.classList.toggle("active", link.dataset.route === (groupsPage ? "groups" : section)));
  document.querySelectorAll(".nav-menu").forEach(menu => { menu.open = false; });
  try {
    if (section === "catalog" || section === "add-limiteds" || !section) {
      const selecting = section === "add-limiteds";
      const wishMode = selecting && new URLSearchParams(query).get("wishlist") === "1";
      if (selecting && !currentProfile()) {
        view = accountRequired();
        document.title = "Account · Dolimons";
      } else {
        const filters = Object.fromEntries(new URLSearchParams(query));
        delete filters.wishlist;
        view = catalogView(catalog.items, { ...itemActions, add: selecting ? (wishMode ? toggleWish : itemActions.add) : null,
          selecting, wishMode, filters: values => {
          const params = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== "" && value !== undefined));
          if (wishMode) params.set("wishlist", "1");
          history.replaceState(null, "", `#/${selecting ? "add-limiteds" : "catalog"}${params.size ? `?${params}` : ""}`);
        } }, filters, selecting ? (wishMode ? (currentProfile()?.wishlist ?? []).map(id => ({ id, quantity: 1 })) : currentProfile()?.holdings ?? []) : []);
        document.title = `${wishMode ? "Wishlist" : selecting ? "Add Limiteds" : "Limiteds Catalog"} · Dolimons`;
      }
    } else if (section === "profile") {
      const record = await groupRecord(await loadRecord(id));
      if (ticket !== generation) return;
      if (!record) view = accountRequired();
      else {
        view = profileView(record, catalog.items, { ...itemActions, share });
        recordForView = record;
      }
      document.title = `${record?.profile.username ?? "Profile"} · Dolimons`;
    } else if (section === "badges") {
      const record = await groupRecord(await loadRecord(id));
      if (ticket !== generation) return;
      if (!record) view = accountRequired();
      else {
        const edit = new URLSearchParams(query).get("edit") === "1" && record.own;
        if (edit) record.profile = currentProfile();
        view = badgesView(record, catalog.items, {
          descriptions: badgeDescriptions,
          change: selected => { pending = { ...structuredClone(currentProfile()), badges: selected }; },
          save: async selected => {
            const profile = structuredClone(currentProfile()); profile.badges = selected;
            await save(profile); toast("DoliBadges saved"); location.hash = "#/badges/me";
          },
        }, { edit });
      }
      document.title = `${record?.profile.username ?? "Player"} · DoliBadges · Dolimons`;
    } else if (section === "studio") {
      if (!currentProfile()) view = accountRequired();
      else view = editorView(currentProfile(), catalog.items, {
        pending: profile => { pending = profile; },
        save: async profile => { await save(profile); toast(isLocal ? "Saved in this browser" : "Profile published"); location.hash = "#/profile/me"; },
      }, { demo: isLocal });
      document.title = "Profile Studio · Dolimons";
    } else if (section === "ugc" || (section === "blank" && ["ugc-limiteds", "new-ugc-items"].includes(id))) {
      main.replaceChildren(el("div", { class: "loading-state", role: "status" }, "Loading UGC Dev items…"));
      const page = await groupApi.store();
      if (ticket !== generation) return;
      view = ugcView(page, { loadMore: cursor => groupApi.store(cursor) }, {
        limited: id === "ugc-limiteds" || new URLSearchParams(query).get("limited") === "1",
      });
      document.title = "UGC Dev Items · Dolimons";
    } else if (groupsPage) {
      main.replaceChildren(el("div", { class: "loading-state", role: "status" }, "Loading UGC Dev group…"));
      const group = await groupApi.info();
      if (ticket !== generation) return;
      view = groupsView(group);
      document.title = "Groups · Dolimons";
    } else if (section === "blank" && Object.hasOwn(PLACEHOLDER_PAGES, id)) {
      view = el("section", { class: "blank-page", "aria-label": `${PLACEHOLDER_PAGES[id]} · empty simulator page` },
        el("h1", { class: "sr-only" }, PLACEHOLDER_PAGES[id]));
      document.title = `${PLACEHOLDER_PAGES[id]} · Dolimons`;
    } else if (section === "staff") {
      view = staffView(isLocal ? [] : await cloud.team());
      document.title = "Staff · Dolimons";
    } else if (section === "players") {
      if (isLocal && !draft) view = accountRequired();
      else {
        const records = isLocal ? [localRecord()] : await cloud.listProfiles();
        view = directoryView(records, { demo: Boolean(draft) });
      }
      document.title = "Players · Dolimons";
    } else view = emptyState("Page not found", "This page is not part of the simulator.",
      el("a", { href: "#/catalog", class: "button primary" }, "Back to Catalog"));
    if (ticket === generation) {
      visibleRecord = recordForView; view.marketAt = catalog.fetchedAt;
      main.replaceChildren(view); refreshAvatars();
    }
  } catch (error) {
    if (ticket === generation) main.replaceChildren(emptyState("Could not open this page", error.message,
      button("Try again", route, "button primary")));
  }
}

async function refreshMarket() {
  if (marketLoading || (!cloud.configured && !localMarket.available)) return;
  marketLoading = true;
  try {
    const result = cloud.configured ? { catalog: await cloud.loadCatalog() } : await localMarket.loadCatalog();
    if (!result?.catalog) throw Error("Свежие котировки пока недоступны.");
    const fresh = validateCatalog(result.catalog);
    const newer = !catalog.live || Date.parse(fresh.fetchedAt) > Date.parse(catalog.fetchedAt);
    if (newer) catalog = fresh;
    marketStale = result.stale === true;
    marketWarning = result.warning ?? "";
    const editing = pending || writing || location.hash.startsWith("#/studio");
    if (!cloud.configured && !editing && !marketStale) {
      const saved = await recordMarketHistory(storage, draft, catalog.items);
      draft = saved.draft;
      if (saved.warning) marketWarning = saved.warning;
    }
    environment();
    if (!editing && !document.querySelector("dialog[open]")) {
      let record = visibleRecord && !cloud.configured ? { ...visibleRecord, ...localRecord() } : visibleRecord;
      const view = main.firstElementChild;
      const pricesChanged = view?.marketAt !== catalog.fetchedAt;
      const recordChanged = record && JSON.stringify(record) !== JSON.stringify(visibleRecord);
      if (cloud.configured && visibleRecord && pricesChanged) { await route(); return; }
      if (view?.updateMarket && (pricesChanged || recordChanged)) {
        if (record) {
          record = await groupRecord(record);
          if (main.firstElementChild !== view || pending || writing || document.querySelector("dialog[open]")) return;
        }
        if (view.updateMarket(catalog.items, record) === false) await route();
        else { visibleRecord = record; view.marketAt = catalog.fetchedAt; }
      } else if (pricesChanged && location.hash.startsWith("#/badges/") && !location.hash.includes("edit=1")) await route();
    }
  } catch (error) {
    marketStale = true; marketWarning = error.message; environment();
  } finally { marketLoading = false; }
}

async function start() {
  try {
    if (location.hash.startsWith("#access_token=") || location.hash.startsWith("#error=")) {
      history.replaceState(null, "", `${location.pathname}${location.search}#/catalog`);
      toast("Почтовая ссылка обработана. Войдите через Account.");
    }
    const response = await fetch(new URL("../data/catalog.json", import.meta.url));
    if (!response.ok) throw new Error("Не загружен каталог. Выполните npm run catalog и обновите страницу.");
    catalog = validateCatalog(await response.json());
    try {
      const artworkResponse = await fetch(new URL("../data/badge-artwork.json", import.meta.url));
      if (!artworkResponse.ok) throw new Error();
      const artwork = await artworkResponse.json();
      badgeDescriptions = Object.fromEntries(artwork.badges.map(badge => [badge.id, badge.description]));
    } catch { toast("Original badge artwork metadata could not be loaded.", true); }
    try { storage = localStorage; } catch { storage = null; }
    draft = cloud.configured ? null : loadPreviewDraft(storage, catalog.items, location.href);
    if (draft?.warning) toast(draft.warning, true);
    environment();
    document.getElementById("account-button").addEventListener("click", async () => {
      if (writing) { toast("Дождитесь завершения сохранения.", true); return; }
      document.querySelector(".account-menu").open = false;
      if (!cloud.currentUser()) { authDialog(cloud, accountActions); return; }
      try { await cloud.signOut(); } catch (error) { toast(error.message, true); }
      finally { await accountActions.changed(); }
    });
    document.getElementById("about-button").addEventListener("click", aboutDialog);
    document.getElementById("more-about").addEventListener("click", aboutDialog);
    document.getElementById("global-search").addEventListener("click", async () => {
      location.hash = "#/catalog"; await route();
      main.querySelector('input[type="search"]')?.focus();
    });
    window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });
    window.addEventListener("beforeunload", event => { if (pending || writing) { event.preventDefault(); event.returnValue = ""; } });
    await route();
    setInterval(refreshAvatars, 60000);
    if (cloud.configured || localMarket.available) {
      await refreshMarket();
      setInterval(refreshMarket, 60000);
      window.addEventListener("online", refreshMarket);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshMarket(); });
    }
  } catch (error) {
    main.replaceChildren(el("div", { class: "error-banner", role: "alert" }, error.message));
  }
}

start();
