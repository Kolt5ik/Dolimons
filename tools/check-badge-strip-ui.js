// Run on isolated localhost:4175. Fixtures are temporary; no profile is saved.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw new Error("Use test port 4175.");
  const { badgesStrip } = await import("/js/badges-view.mjs");
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const settle = async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); };
  const root = document.createElement("div");
  root.style.width = "1106px";
  document.body.append(root);
  const profile = { username: "check", holdings: [], badges: ["verified"], tradeAdsCreated: 0 };
  try {
    root.append(badgesStrip({ id: "test", profile }, []));
    await settle();
    check(root.querySelector(".badges-expand").hidden, "Single-row badges must not have an expand button.");
    const link = root.querySelector(".strip-badge"), tip = root.querySelector(".badge-tooltip");
    link.dispatchEvent(new PointerEvent("pointerenter"));
    check(tip.classList.contains("is-visible") && tip.textContent === "Verified", "Hover must show only the short badge name.");
    link.dispatchEvent(new PointerEvent("pointerleave"));
    check(!tip.classList.contains("is-visible"), "Pointer leave must hide the tooltip.");
    link.focus();
    check(tip.classList.contains("is-visible"), "Keyboard focus must show the tooltip.");
    link.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    check(!tip.classList.contains("is-visible"), "Escape must dismiss the tooltip.");
    link.blur();
    check(!tip.classList.contains("is-visible"), "Blur must hide the tooltip.");
    root.replaceChildren(badgesStrip({ id: "test", profile: { ...profile,
      badges: ["verified", "contributor", "booster", "event-winner"] } }, []));
    await settle();
    check(root.querySelector(".badges-expand").hidden, "All badges fit at desktop width.");
    root.style.width = "200px";
    await settle();
    const toggle = root.querySelector(".badges-expand"), strip = root.querySelector(".badges-strip");
    check(!toggle.hidden, "Wrapped badges need an expand button after resizing.");
    check(strip.clientHeight === 68, "Collapsed strip must be one 68px row.");
    check([...strip.children].some(link => link.inert), "Clipped badge links must not receive keyboard focus.");
    toggle.click(); await settle();
    check(toggle.getAttribute("aria-expanded") === "true" && strip.clientHeight > 68, "Expand must reveal every row.");
    check([...strip.children].every(link => !link.inert), "Expanded badge links must be keyboard accessible.");
    toggle.click(); await settle();
    check(toggle.getAttribute("aria-expanded") === "false" && strip.clientHeight === 68, "Collapse must restore one row.");
    toggle.click(); root.style.width = "1106px"; await settle();
    check(toggle.hidden && toggle.getAttribute("aria-expanded") === "false", "Resize to one row must reset the toggle.");
    root.replaceChildren(badgesStrip({ id: "test", profile: { ...profile, badges: [] } }, []));
    await settle();
    check(root.querySelector(".badges-expand").hidden, "Empty strip must not have an expand button.");
    return "PASS: empty/single row, resize overflow, expand/collapse, keyboard focus and reset.";
  } finally { root.remove(); }
})();
