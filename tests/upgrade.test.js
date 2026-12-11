import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../public/core.js";

const real = JSON.parse(fs.readFileSync(new URL("../zuli_products.json", import.meta.url)));
const engine = DiaCore.createEngine(real);

test("plural and Hinglish queries match real catalog products", () => {
  const serums = engine.searchProducts({ query: "face serums 700 ke andar" });
  assert.ok(serums.length);
  assert.ok(serums.every((p) => p.subcategory === "Face Serum" && p.price <= 700));

  const earrings = engine.searchProducts({ query: "jhumka earrings" });
  assert.ok(earrings.length);
  assert.ok(earrings.every((p) => p.subcategory === "Bhaubali Earrings"));

  const lipsticks = engine.searchProducts({ query: "lipsticks under 300" });
  assert.ok(lipsticks.length);
  assert.ok(lipsticks.every((p) => p.subcategory === "Lipstick" && p.price <= 300));
});

test("glow 4-step routine includes serum and obeys total budget", () => {
  const r = engine.buildRoutine({ type: "glow", totalBudget: 2000 });
  assert.equal(r.complete, true);
  assert.equal(r.products.length, 4);
  assert.ok(r.products.some((p) => p.subcategory === "Face Serum"));
  assert.equal(
    r.total,
    r.products.reduce((s, p) => s + p.price, 0),
  );
  assert.ok(r.total <= 2000);
});

test("completeTheLook covers expanded subcategories like Lipstick, Necklace, Shampoo", () => {
  for (const sub of ["Lipstick", "Necklace", "Shampoo"]) {
    const base = real.find((p) => p.subcategory === sub);
    assert.ok(base);
    const look = engine.completeTheLook({ productId: base.id, totalBudget: base.price + 1000 });
    assert.ok(look.products.length > 0, `expected complements for ${sub}`);
    assert.ok(look.total <= base.price + 1000);
    assert.ok(look.products.every((p) => p.subcategory !== sub));
  }
});

test("curateOccasion builds budget-bounded real edits", () => {
  const bridal = engine.curateOccasion({ occasion: "wedding", totalBudget: 2500, limit: 4 });
  assert.ok(bridal.products.length >= 2);
  assert.ok(bridal.total <= 2500);
  assert.equal(
    bridal.total,
    Math.round(bridal.products.reduce((s, p) => s + p.price, 0) * 100) / 100,
  );

  const gift = engine.curateOccasion({ occasion: "gifting", totalBudget: 1200, limit: 3 });
  assert.ok(gift.products.length >= 1);
  assert.ok(gift.total <= 1200);
});

test("matchShades returns real shade-tagged products for undertone and depth", () => {
  const warm = engine.matchShades({ undertone: "warm", depth: "medium", maxPrice: 500 });
  assert.ok(warm.products.length > 0);
  for (const p of warm.products) {
    assert.ok(p.price <= 500);
    assert.ok(Array.isArray(p.matchedShades) && p.matchedShades.length > 0);
  }
});

test("getProductDetails and getCatalogSummary return real catalog info", () => {
  const d = engine.getProductDetails("140");
  assert.equal(d.id, 140);
  assert.ok(d.shades.length > 0);
  const sum = engine.getCatalogSummary();
  assert.equal(sum.totalProducts, real.length);
  assert.ok(sum.totalProducts >= 532);
  assert.ok(sum.priceRange.min > 0 && sum.priceRange.max >= sum.priceRange.min);

  const sun = engine.searchProducts({ query: "sunscreen" });
  assert.ok(sun.some((p) => Array.isArray(p.highlights) && p.highlights.some((h) => /SPF/i.test(h))));
});

test("catalog accuracy: known brand names, no innerwear tag noise, and min-price recovery", () => {
  const hr = engine.searchProducts({ query: "Hilary Rhoda lipstick" });
  assert.ok(hr.length > 0);
  assert.ok(hr.every((p) => /hilary rhoda/i.test(p.name)));

  const antiAging = engine.searchProducts({ query: "anti-aging" });
  assert.ok(antiAging.every((p) => !["Innerwear", "Pads", "Bags"].includes(p.category)));

  const tooLow = engine.searchDetailed({ query: "lipstick under 10" });
  assert.equal(tooLow.products.length, 0);
  assert.ok(tooLow.suggestedMinPrice >= 10);
  assert.match(tooLow.reason, /starts at ₹\d+/);
});

test("Devanagari Hindi queries and feedback boost/exclude adaptation work cleanly", () => {
  const hiRes = engine.searchProducts({ query: "ऑयली स्किन फेसवॉश २०० के अंदर" });
  assert.ok(hiRes.length > 0);
  assert.ok(hiRes.every((p) => p.subcategory === "Facewash" && p.price <= 200));

  const base = engine.searchProducts({ query: "facewash under 300", limit: 4 });
  assert.ok(base.length >= 2);
  const adapted = engine.searchProducts({
    query: "facewash under 300",
    excludeIds: [base[0].id],
    boostIds: [base[1].id],
    limit: 4,
  });
  assert.equal(adapted[0].id, base[1].id);
});

test("natural-language shade queries, accent-insensitive brands, and expanded aliases work", () => {
  const parsed = engine.parse({ query: "which lipstick shade suits warm skin" });
  assert.equal(parsed.category, "lipstick");
  assert.equal(parsed.undertone, "warm");
  assert.ok(engine.searchProducts({ query: "which lipstick shade suits warm skin" }).length > 0);

  const lakme = engine.searchProducts({ query: "Lakme foundation" });
  assert.ok(lakme.length > 0);
  assert.ok(lakme.every((p) => /lakm/i.test(p.name)));

  assert.ok(engine.searchProducts({ query: "sling bag under 500" }).some((p) => p.subcategory === "Side Bag"));
  assert.ok(engine.searchProducts({ query: "gym bra under 350" }).some((p) => p.subcategory === "Sports Bra"));
  assert.ok(engine.searchProducts({ query: "मंगलसूत्र" }).every((p) => p.subcategory === "Mangalsutra"));
});
