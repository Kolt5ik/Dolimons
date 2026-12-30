export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "class") node.className = value;
    else if (key === "value") node.value = value;
    else if (key === "checked") node.checked = value;
    else if (key === "disabled") node.disabled = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child !== null && child !== undefined && child !== false) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  node.append(...children);
  return node;
}

export function icon(name, className = "") {
  return svg("svg", { class: `icon ${className}`, "aria-hidden": "true", viewBox: "0 0 24 24" },
    svg("use", { href: `./assets/icons.svg#${name}` }));
}

export function referenceIcon(name, className = "") {
  return svg("svg", { class: `icon ${className}`, "aria-hidden": "true", viewBox: "0 0 24 24" },
    svg("use", { href: `./assets/reference-navigation.svg#${name}`, width: 24, height: 24 }));
}

export function uiIcon(name, className = "") {
  return svg("svg", { class: `icon ${className}`, "aria-hidden": "true", viewBox: "0 0 24 24" },
    svg("use", { href: `./assets/reference-ui.svg#${name}`, width: 24, height: 24 }));
}

export function button(label, onClick, className = "button") {
  return el("button", { type: "button", class: className, onClick }, label);
}

export function field(label, input, help = "") {
  const id = input.id || `field-${crypto.randomUUID()}`;
  input.id = id;
  return el("div", { class: "field" }, el("label", { for: id }, label), input,
    help ? el("small", { class: "muted" }, help) : null);
}

export function itemImage(item, className = "") {
  const image = el("img", {
    src: item.image || "./assets/item-missing.svg", alt: item.name,
    class: className, loading: "lazy", width: 150, height: 150, referrerpolicy: "no-referrer",
  });
  image.addEventListener("error", () => {
    if (!image.src.endsWith("/assets/item-missing.svg")) image.src = "./assets/item-missing.svg";
  });
  return image;
}

export function creatorBadge(preview = false) {
  const label = preview ? "Creator — пример значка, локальный деморежим" : "Site creator";
  return el("span", { class: "creator-badge", title: label, "aria-label": label }, icon("badge"));
}

export function avatarImage(username, size = 260) {
  const image = el("img", { src: "./assets/avatar-missing.svg", alt: `${username} Roblox avatar`,
    "data-avatar-username": username, width: size, height: size, referrerpolicy: "no-referrer" });
  image.addEventListener("error", () => {
    if (!image.src.endsWith("/assets/avatar-missing.svg")) image.src = "./assets/avatar-missing.svg";
    const status = image.closest(".avatar-stage")?.querySelector(".avatar-status");
    if (status) { status.textContent = "Миниатюра Roblox временно недоступна"; status.dataset.state = "error"; }
  });
  return image;
}

export function emptyState(title, text, action) {
  return el("div", { class: "empty-state" }, icon("box"), el("h2", {}, title),
    el("p", { class: "muted" }, text), action);
}

export function openDialog(title, body, className = "") {
  const headingId = `dialog-${crypto.randomUUID()}`;
  const dialog = el("dialog", { class: `dialog ${className}`, "aria-labelledby": headingId },
    el("div", { class: "dialog-head" }, el("h2", { id: headingId }, title),
      button("×", () => dialog.close(), "icon-button close-button")),
    el("div", { class: "dialog-body" }, body));
  dialog.querySelector(".close-button").setAttribute("aria-label", "Закрыть окно");
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", event => { if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  } });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
