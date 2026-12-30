import { el, icon, button, field, itemImage, openDialog } from "./dom.mjs";
import { effectiveValue, formatNumber } from "./domain.mjs";

export function itemDialog(item, actions, quantity = 0, canAdd = false) {
  const input = el("input", { type: "number", value: 1, min: 1, max: 999, step: 1, required: true, "aria-label": "Copies to add" });
  const error = el("div", { class: "form-error", role: "alert" });
  const form = el("form", {}, el("div", { class: "item-detail-visual" }, itemImage(item)),
    el("dl", { class: "detail-stats" }, ...[
      ["Value", effectiveValue(item)], ["RAP", item.rap], ["Best Price", item.price],
      ["Available", item.available], ["Premium", item.premium], ["Your Copies", quantity],
    ].map(([label, value]) => el("div", {}, el("dt", {}, label), el("dd", { class: label === "Value" ? "value-text" : "" }, formatNumber(value))))),
    el("p", { class: "small muted" }, `ID ${item.assetId} · ${item.type} · Inventory is virtual.`),
    canAdd ? field("Copies to add", input) : el("p", { class: "small muted" }, actions.wishMode
      ? "Wishlist изменяется кнопками на карточках этого раздела." : "Для добавления предметов: меню аккаунта → Добавить лимитки."),
    error,
    canAdd ? el("button", { type: "submit", class: "button primary" }, icon("plus"), "Add to My Inventory") : null);
  const dialog = openDialog(item.name, form);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!canAdd) return;
    const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
    try { await actions.add(item, Number(input.value)); dialog.close(); }
    catch (cause) { error.textContent = cause.message; }
    finally { submit.disabled = false; }
  });
}

export function aboutDialog() {
  openDialog("About Dolimons", el("div", {},
    el("p", {}, "Dolimons — независимый симулятор виртуальных коллекций. Он не выдаёт настоящие предметы и не подтверждает владение аккаунтом Roblox."),
    el("h3", {}, "Local preview"),
    el("p", {}, "В деморежиме инвентарь сохраняется в этом браузере. Локальный сервер проверяет котировки каждые пять минут; при сбое остаются последние данные с датой. Пример графика создан вручную. Локальные ссылки не публикуют профиль."),
    el("h3", {}, "Connected mode"),
    el("p", {}, "После настройки Supabase профили доступны по ссылке, котировки обновляются сервером, а автоматический график следует за Value и RAP."),
    el("h3", {}, "Your team"),
    el("p", {}, "Собственная команда находится в Players → Staff. Права и эксклюзивный значок назначает владелец в базе, а не переключатель в браузере.")));
}

export function authDialog(cloud, actions) {
  if (!cloud?.configured) {
    openDialog("Account · Temporarily unavailable", el("div", {},
      el("p", {}, "Сервис регистрации ещё не подключён. Чужой профиль не используется вместо вашего аккаунта."),
      actions.localPreview ? el("a", { href: "#/studio", class: "button primary",
        onClick: event => event.currentTarget.closest("dialog").close() }, "Open Local Preview") : null));
    return;
  }
  if (cloud.currentUser()) {
    openDialog("Your Account", el("div", {},
      el("p", {}, "Вы вошли в отдельный аккаунт Dolimons. Сессия хранится в памяти до закрытия или перезагрузки страницы."),
      button([icon("logout"), "Sign Out"], async event => {
        const control = event.currentTarget; control.disabled = true;
        try { await cloud.signOut(); }
        catch (cause) { actions.toast(cause.message, true); }
        finally { control.closest("dialog").close(); await actions.changed(); }
      }, "button")));
    return;
  }
  let register = false;
  const email = el("input", { type: "email", required: true, autocomplete: "email", maxlength: 254, placeholder: "you@example.com" });
  const password = el("input", { type: "password", required: true, minlength: 12, maxlength: 128, autocomplete: "current-password" });
  const error = el("div", { class: "form-error", role: "alert" });
  const submit = el("button", { type: "submit", class: "button primary" }, "Sign In");
  const tabs = el("div", { class: "auth-tabs" },
    button("Sign In", () => switchTab(false), "button"),
    button("Create Account", () => switchTab(true), "button"));
  const form = el("form", {}, tabs,
    el("p", { class: "small muted" }, "Отдельный аккаунт этого сайта. Не вводите пароль Roblox."),
    field("Email", email), field("Password", password, "At least 12 characters. Never stored by this website."),
    error, submit);
  const dialog = openDialog("Account", form);
  function switchTab(value) {
    register = value; tabs.children[0].setAttribute("aria-pressed", !value);
    tabs.children[1].setAttribute("aria-pressed", value);
    submit.textContent = value ? "Create Account" : "Sign In";
    password.autocomplete = value ? "new-password" : "current-password";
    password.minLength = value ? 12 : 1; error.textContent = "";
  }
  form.addEventListener("submit", async event => {
    event.preventDefault(); submit.disabled = true; error.textContent = "";
    try {
      if (register) {
        const signedIn = await cloud.signUp(email.value, password.value);
        if (!signedIn) { actions.toast("Проверьте почту, подтвердите адрес и затем войдите."); dialog.close(); return; }
      } else await cloud.signIn(email.value, password.value);
      password.value = ""; dialog.close(); await actions.changed();
    } catch (cause) { error.textContent = cause.message; }
    finally { submit.disabled = false; }
  });
  switchTab(false);
}
