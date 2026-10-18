/* Explicit, host-owned cart boundary. No local or duplicate cart is created. */
(function (root) {
  "use strict";
  const choices = (p) => ({
    shade: Array.isArray(p.shades) ? p.shades : [],
    size: Array.isArray(p.sizes) ? p.sizes : [],
  });
  function validateSelection(p, s = {}, quantity = 1) {
    if (!p || !root.DiaCore.available(p)) throw Error("Product is unavailable.");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10)
      throw Error("Choose a quantity from 1 to 10.");
    const result = {};
    for (const [key, arr] of Object.entries(choices(p))) {
      if (!arr.length) {
        if (s[key]) throw Error("Unsupported " + key);
        continue;
      }
      const names = arr.map((x) =>
        typeof x === "string" ? x : String(x.name || x.size || x.id || ""),
      );
      if (!s[key] || !names.includes(s[key])) throw Error("Choose a valid " + key + ".");
      result[key] = s[key];
    }
    return result;
  }
  function productUrl(p, { productBaseUrl, productUrlBuilder } = {}) {
    if (typeof productUrlBuilder === "function") {
      const u = new URL(productUrlBuilder(p));
      if (!["http:", "https:"].includes(u.protocol)) throw Error("Unsafe product URL.");
      return u.href;
    }
    const base = new URL(productBaseUrl || "https://zulicosmetics.com/");
    if (!["http:", "https:"].includes(base.protocol)) throw Error("Unsafe store URL.");
    return new URL("product.html?id=" + encodeURIComponent(p.id), base).href;
  }
  async function add(adapter, p, selection, quantity) {
    if (!adapter || typeof adapter.quote !== "function" || typeof adapter.addItem !== "function")
      throw Error("Cart integration is unavailable. Open the product on the store instead.");
    const selected = validateSelection(p, selection, quantity);
    const bounded = async (promise) => {
      let timer;
      try {
        return await Promise.race([
          promise,
          new Promise((_, reject) => {
            timer = setTimeout(
              () =>
                reject(
                  Object.assign(
                    Error("Store did not respond in time. Check its cart before retrying."),
                    { diaSafe: true },
                  ),
                ),
              10000,
            );
          }),
        ]);
      } catch (error) {
        if (error.diaSafe) throw error;
        throw Error("The store could not confirm this request. Open the product to continue.");
      } finally {
        clearTimeout(timer);
      }
    };
    const quote = await bounded(
      adapter.quote({ productId: String(p.id), selection: selected, quantity }),
    );
    if (
      !quote ||
      quote.authoritative !== true ||
      quote.available !== true ||
      String(quote.productId) !== String(p.id) ||
      quote.quantity !== quantity ||
      quote.currency !== "INR" ||
      typeof quote.unitPrice !== "number" ||
      !Number.isFinite(quote.unitPrice) ||
      quote.unitPrice <= 0 ||
      JSON.stringify(quote.selection) !== JSON.stringify(selected) ||
      typeof quote.token !== "string" ||
      !quote.token ||
      quote.token.length > 2048
    )
      throw Error("Store could not confirm the selected product, price and availability.");
    if (typeof adapter.confirmPrice !== "function" && quote.unitPrice !== p.price)
      throw Error("Price changed. Open the store to confirm the current price.");
    if (
      quote.unitPrice !== p.price &&
      !(await bounded(adapter.confirmPrice({ previousPrice: p.price, quote })))
    )
      throw Error("Price change was not confirmed.");
    const result = await bounded(
      adapter.addItem({
        quoteToken: quote.token,
        productId: String(p.id),
        selection: selected,
        quantity,
      }),
    );
    if (
      !result ||
      result.success !== true ||
      !Array.isArray(result.cart?.items) ||
      !Number.isFinite(result.cart.total) ||
      result.cart.items.length > 500
    )
      throw Error("Cart update was not confirmed.");
    const keys = new Set();
    let total = 0,
      found = false;
    for (const item of result.cart.items) {
      const key = JSON.stringify([
        String(item.productId),
        item.selection?.shade || "",
        item.selection?.size || "",
      ]);
      if (
        keys.has(key) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        !Number.isFinite(item.unitPrice) ||
        item.unitPrice <= 0
      )
        throw Error("Store returned an invalid cart.");
      keys.add(key);
      total += item.quantity * item.unitPrice;
      if (
        String(item.productId) === String(p.id) &&
        JSON.stringify(item.selection) === JSON.stringify(selected) &&
        item.quantity >= quantity &&
        item.unitPrice === quote.unitPrice
      )
        found = true;
    }
    if (!found || Math.abs(Math.round(total * 100) / 100 - result.cart.total) > 0.005)
      throw Error("Store did not confirm the item and cart totals.");
    return result;
  }
  root.DiaShopping = { validateSelection, productUrl, add };
})(globalThis);
