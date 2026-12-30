import { el, icon, button, avatarImage, creatorBadge, openDialog } from "./dom.mjs";
import { BADGES, BADGE_GROUPS, BADGE_STRIP_ORDER, badgeSummary, toggleBadge, validateBadges, badgeText } from "./badge-data.mjs";
import { AUTO_BADGE_IDS, effectiveBadges } from "./badge-rules.mjs";

export function badgeIcon(badge, earned = true) {
  return el("img", { src: badge.id === "roligang" ? "./assets/dolimons-group-badge.svg" : `./assets/rolibadges/${badge.id}.svg`,
    alt: `${badgeText(badge.name)} · simulator badge`, width: 64, height: 64,
    class: `roli-badge ${earned ? "earned" : "unearned"}`, loading: "lazy" });
}

export function badgesStrip(record, items) {
  const earned = effectiveBadges(record.profile, items, record.groupMembership);
  const selected = BADGE_STRIP_ORDER.filter(id => earned.includes(id));
  const href = `#/badges/${record.id}`;
  const tooltip = el("div", { id: `badge-tip-${crypto.randomUUID()}`, class: "badge-tooltip", role: "tooltip" });
  const strip = el("div", { id: `badges-${crypto.randomUUID()}`, class: "badges-strip panel", "aria-label": "Issued simulator badges" },
    selected.length ? selected.map(id => {
      const badge = BADGES.find(item => item.id === id);
      const link = el("a", { href, class: "strip-badge", "data-badge-id": id,
        "aria-describedby": tooltip.id }, badgeIcon(badge));
      const show = () => {
        tooltip.textContent = badgeText(badge.name);
        const rect = link.getBoundingClientRect(), parent = root.getBoundingClientRect();
        const half = tooltip.offsetWidth / 2;
        tooltip.style.left = `${Math.max(half + 8, Math.min(innerWidth - half - 8, rect.left + rect.width / 2)) - parent.left}px`;
        tooltip.style.top = `${rect.top - parent.top - 7}px`;
        tooltip.classList.add("is-visible");
      };
      for (const event of ["pointerenter", "focus"]) link.addEventListener(event, show);
      for (const event of ["pointerleave", "blur"]) link.addEventListener(event, () => tooltip.classList.remove("is-visible"));
      link.addEventListener("keydown", event => { if (event.key === "Escape") tooltip.classList.remove("is-visible"); });
      return link;
    }) : el("span", { class: "muted small" }, "No DoliBadges earned yet"));
  const expand = el("button", { type: "button", class: "badges-expand", hidden: true,
    "aria-controls": strip.id, "aria-label": "Expand DoliBadges",
    "aria-expanded": "false", onClick: () => {
      strip.classList.toggle("is-expanded");
      syncOverflow();
    } }, icon("chevron-down"));
  const root = el("section", { class: "profile-badges" },
    el("div", { class: "section-heading" }, el("div", { class: "badges-heading" }, el("h2", {}, "DoliBadges"), expand),
      el("a", { href, class: "button primary pill small" }, icon("doli-badges"), "DoliBadges")),
    strip, record.groupError ? el("p", { class: "group-check-status muted small", role: "status" }, record.groupError) : null, tooltip);
  function syncOverflow() {
    const links = [...strip.querySelectorAll(".strip-badge")];
    const firstTop = links[0]?.getBoundingClientRect().top;
    const wrapped = links.map(link => link.getBoundingClientRect().top > firstTop + 1);
    expand.hidden = !wrapped.some(Boolean);
    if (expand.hidden) strip.classList.remove("is-expanded");
    const expanded = strip.classList.contains("is-expanded");
    expand.setAttribute("aria-expanded", String(expanded));
    expand.setAttribute("aria-label", expanded ? "Collapse DoliBadges" : "Expand DoliBadges");
    links.forEach((link, index) => {
      link.inert = !expanded && wrapped[index];
      link.setAttribute("aria-hidden", String(link.inert));
    });
  }
  const observer = new ResizeObserver(() => {
    if (!root.isConnected) { observer.disconnect(); return; }
    tooltip.classList.remove("is-visible");
    syncOverflow();
  });
  observer.observe(strip);
  return root;
}

export function badgesView(record, items, actions, { edit = false } = {}) {
  const canEdit = edit && record.own;
  const manualBadges = BADGES.filter(badge => !AUTO_BADGE_IDS.has(badge.id));
  let selected = validateBadges(record.profile.badges ?? []).filter(id => !AUTO_BADGE_IDS.has(id));
  const summary = el("div", { class: "badges-summary-grid" });
  const groups = el("div");
  const error = el("div", { class: "form-error", role: "alert" });
  const count = el("span", { class: "muted small", role: "status" });
  const save = button([icon("check"), "Save DoliBadges"], async () => {
    save.disabled = true; error.textContent = "";
    try { await actions.save(selected); }
    catch (cause) { error.textContent = cause.message; }
    finally { save.disabled = false; }
  }, "button primary");
  const profileHref = `#/profile/${record.id}`;
  const root = el("section", { class: "rolibadges-page" },
    el("div", { class: "profile-heading page-heading" },
      el("div", {},
        el("div", { class: "profile-name" }, el("h1", {}, record.profile.displayName),
          record.creator ? creatorBadge(record.demo) : null),
        el("p", { class: "profile-subtitle" }, "Player DoliBadges")),
      record.own && !canEdit ? el("a", { class: "button primary pill small", href: "#/badges/me?edit=1" }, icon("plus"), "Настроить DoliBadges") : null),
    el("div", { class: "profile-layout badges-overview" },
      el("aside", { class: "panel" }, el("div", { class: "avatar-stage badge-avatar" }, avatarImage(record.profile.username, 300),
        el("span", { class: "avatar-status", role: "status" }, "Loading Roblox avatar…"))),
      el("div", { class: "panel badges-overview-panel" },
        el("a", { href: profileHref, class: "button primary pill small" }, "Player Profile"), summary)),
    canEdit ? el("div", { class: "badge-editor-tools" },
      el("span", { class: "muted small" }, "AUTO — инвентарь, Trade Ads Created и публичное членство UGC Dev. Значок Dolimons нельзя выдать вручную. Права создателя и Staff не меняются."),
      el("div", { class: "button-group" },
        button("Select all manual", () => update(manualBadges.map(b => b.id)), "button small"),
        button("Clear manual", () => update([]), "button small"))) : null,
    record.groupError ? el("p", { class: "group-check-status muted small", role: "status" }, record.groupError) : null,
    groups, error,
    canEdit ? el("div", { class: "save-bar" }, count,
      el("div", { class: "button-group" }, el("a", { href: profileHref, class: "button" }, "Player Profile"), save)) : null);
  function update(next) {
    selected = validateBadges(next);
    actions.change?.(selected);
    draw();
  }
  function draw() {
    const earnedIds = effectiveBadges({ ...record.profile, badges: selected }, items, record.groupMembership);
    const totals = badgeSummary(earnedIds);
    summary.replaceChildren(...[
      ["Total Badges", totals.total, 46], ["Community Badges", totals.community, 8],
      ["Website Badges", totals.website, 5], ["Trading Badges", totals.trading, 33],
    ].map(([label, value, maximum]) => el("div", { class: "badge-summary-card" },
      el("img", { src: "./assets/reference-medal.svg", class: "summary-medal", alt: "", width: 52, height: 52 }),
      el("div", {}, el("span", { class: "muted" }, label), el("strong", {}, `${value} / ${maximum}`)),
      el("progress", { max: maximum, value, "aria-label": `${label}: ${value} of ${maximum}` }))));
    count.textContent = `${selected.length} / ${manualBadges.length} manual badges selected · ${earnedIds.length} total`;
    groups.replaceChildren(...BADGE_GROUPS.map(category => el("section", { class: "badge-category" },
      el("h2", {}, category.name),
      el("div", { class: "badge-grid" }, BADGES.filter(b => b.group === category.id).map(badge => {
        const earned = earnedIds.includes(badge.id), automatic = AUTO_BADGE_IDS.has(badge.id);
        const title = badgeText(badge.name);
        const description = badgeText(badge.group === "community" || badge.id === "verified"
          ? badge.description : actions.descriptions?.[badge.id] ?? badge.description);
        return el("button", { type: "button", class: `badge-card tone-${badge.tone} ${earned ? "is-earned" : ""}`,
          "data-badge-id": badge.id, "aria-pressed": canEdit && !automatic ? earned : null,
          "aria-label": `${title}${earned ? ", earned" : ", not earned"}${automatic ? ", automatic" : canEdit ? ", toggle" : ""}`,
          onClick: () => {
            if (canEdit && !automatic) {
              update(toggleBadge(selected, badge.id));
              groups.querySelector(`[data-badge-id="${badge.id}"]`)?.focus({ preventScroll: true });
            } else openDialog(title, el("div", { class: "badge-detail" }, badgeIcon(badge, earned),
              el("p", {}, description),
               el("p", { class: "muted small" }, badge.id === "roligang"
                 ? record.groupError ?? (record.groupMembership?.member ? `Public membership checked ${new Date(record.groupMembership.checkedAt).toLocaleString("en-GB")}.` : "The displayed Roblox username is not a public member of UGC Dev.")
                 : automatic ? "Automatic Dolimons badge. Recalculated from virtual inventory and Trade Ads Created."
                : earned ? "Manually selected Dolimons badge." : "Not selected for this profile.")));
          } },
        el("div", { class: "badge-card-title" }, badgeIcon(badge, earned), el("strong", {}, title)),
        el("p", {}, description),
         automatic ? el("span", { class: "badge-auto-label" }, badge.id === "roligang" ? "GROUP · EXCLUSIVE" : "AUTO") : null,
        earned ? el("span", { class: "badge-earned-check", "aria-label": "Issued" },
          el("span", { class: "checkmark-circle" }), el("span", { class: "checkmark-stem" }),
          el("span", { class: "checkmark-kick" })) : null);
      })))));
  }
  draw();
  return root;
}
