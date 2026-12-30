// Paste into the browser console on the isolated localhost:4175 test site.
await (async () => {
  if (location.origin !== "http://127.0.0.1:4175") throw new Error("Use test port 4175, not your active profile.");
  const { catalogView } = await import("/js/catalog-view.mjs");
  const item = { id: "1:1", name: "Test collectible", type: "Hat", value: 100, rap: 90,
    price: 80, available: 1, premium: null };
  let selected = false;
  const root = catalogView([item], { selecting: true, wishMode: true, details() {},
    add: async () => Number(selected = !selected) }, {}, []);
  document.body.append(root);
  try {
    for (const expected of ["Remove from Wishlist", "Add to Wishlist"]) {
      const control = root.querySelector(".item-add");
      control.click();
      await new Promise(resolve => {
        if (!control.disabled) return resolve();
        const observer = new MutationObserver(() => {
          if (!control.disabled) { observer.disconnect(); resolve(); }
        });
        observer.observe(control, { attributes: true, attributeFilter: ["disabled"] });
      });
      const search = root.querySelector("input[type=search]");
      search.value = "Test";
      search.dispatchEvent(new Event("input"));
      if (root.querySelector(".item-add").textContent !== expected) {
        throw new Error("Wishlist state was lost after search.");
      }
    }
    return "PASS: selecting and removing Wishlist items survive search; no profile data was written.";
  } finally { root.remove(); }
})();
