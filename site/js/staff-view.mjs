import { el, avatarImage, creatorBadge } from "./dom.mjs";
import { staffRoster } from "./staff-data.mjs";

export function staffView(records = []) {
  return el("section", { class: "staff-page" },
    el("h1", { class: "sr-only" }, "Our Staff"),
    el("div", { class: "staff-grid" }, staffRoster(records).map(person => {
      const external = person.href.startsWith("https:");
      return el("article", { class: "staff-card panel" },
        el("a", { href: person.href, class: "staff-portrait", "aria-label": `${person.username} profile`,
          target: external ? "_blank" : null, rel: external ? "noopener noreferrer" : null },
          avatarImage(person.username, 420)),
        el("div", { class: "staff-card-body" },
          el("h2", {}, person.username, person.creator ? creatorBadge() : null),
          el("p", { class: "staff-role" }, person.role)),
        el("div", { class: "staff-card-links" },
          el("a", { class: "button primary small", href: person.href,
            target: external ? "_blank" : null, rel: external ? "noopener noreferrer" : null }, "Profile")));
    })),
    el("p", { class: "profile-source-note muted small" },
      "Команда Dolimons. Карточки не выдают административных прав."));
}
