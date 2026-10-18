import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../public/core.js";
import "../public/cart.js";
const real = JSON.parse(fs.readFileSync(new URL("../zuli_products.json", import.meta.url)));
const engine = DiaCore.createEngine(real);
const p = (id, extra = {}) => ({
  id,
  name: "Example face wash",
  price: 100,
  category: "PersonalCare",
  subcategory: "Facewash",
  ...extra,
});
test("real catalog face wash, oily skin, price ceiling", () => {
  const a = engine.searchProducts({ query: "face wash for oily skin under ₹200" });
  assert.ok(a.length);
  for (const p of a) {
    assert.equal(p.subcategory, "Facewash");
    assert.ok(p.price <= 200);
    assert.ok(p.skinType.includes("oily") || p.skinType.includes("all"));
    assert.ok(p.concern.includes("oil-control"));
  }
});
test("sensitive skin is restricted to skincare and explicit sensitive tags", () => {
  const a = engine.searchProducts({ query: "products for sensitive skin" });
  assert.ok(a.length);
  for (const p of a) {
    assert.ok(p.skinType.includes("sensitive"));
    assert.ok(
      ["Facewash", "Face Serum", "Moisturizer", "Face Cream", "Sunscreen", "Sheet Mask"].includes(
        p.subcategory,
      ),
    );
  }
});
test("lipstick <=300 cannot include a compact powder", () => {
  const a = engine.searchProducts({ query: "lipstick under ₹300" });
  assert.ok(a.length);
  a.forEach((p) => {
    assert.equal(p.subcategory, "Lipstick");
    assert.ok(p.price <= 300);
  });
});
test("requested brand is hard constrained even when empty brand metadata", () => {
  const a = engine.searchProducts({ query: "Swiss Beauty lipstick under 300" });
  assert.ok(a.length);
  a.forEach((p) => assert.match(p.name, /Swiss Beauty/));
  assert.deepEqual(
    engine.searchProducts({ query: "lipstick", brand: "Brand That Does Not Exist" }),
    [],
  );
});
test("specific real product name returns that product first", () => {
  const p = real.find((p) => p.name === "Swiss Beauty Pure Matte Lipstick");
  assert.equal(engine.searchProducts({ query: p.name })[0].id, p.id);
});
test("nonsense never qualifies by bestseller or discount", () => {
  assert.deepEqual(engine.searchProducts({ query: "zzzznonexistent" }), []);
  assert.deepEqual(
    DiaCore.createEngine([p(1, { bestseller: true, mrp: 500 })]).searchProducts({
      query: "qzxvwb",
    }),
    [],
  );
});
test("unsupported category and empty catalog have no match", () => {
  assert.deepEqual(engine.searchProducts({ query: "television", category: "television" }), []);
  assert.deepEqual(DiaCore.createEngine([]).searchProducts({ query: "facewash" }), []);
});
test("missing optional fields are safe; missing/incorrect prices excluded", () => {
  const e = DiaCore.createEngine([
    null,
    p(1),
    p(2, { price: undefined }),
    p(3, { price: "10" }),
    p(4, { price: -1 }),
    p(5, { price: NaN }),
    p(6, { price: 0 }),
  ]);
  assert.deepEqual(
    e.searchProducts({ query: "facewash" }).map((x) => x.id),
    [1],
  );
});
test("explicit unavailability is enforced, unknown inventory is not invented", () => {
  const e = DiaCore.createEngine([
    p(1, { available: false }),
    p(2, { inStock: false }),
    p(3, { stock: 0 }),
    p(4, { availability: "out of stock" }),
    p(5),
  ]);
  const a = e.searchProducts({ query: "facewash" });
  assert.deepEqual(
    a.map((x) => x.id),
    [5],
  );
  assert.equal(a[0].availabilityStatus, "unknown");
});
test("category cannot be rescued by discount, popularity, or wrong concern", () => {
  const e = DiaCore.createEngine([
    p(1),
    p(2, { subcategory: "Compact Powder", bestseller: true, mrp: 1000 }),
    p(3, { skinType: ["dry"] }),
  ]);
  assert.ok(e.searchProducts({ query: "facewash for oily skin" }).every((x) => x.id === 1));
});
test("hard price min/max bounds, malformed price parameters", () => {
  assert.ok(
    engine
      .searchProducts({ query: "lipstick between 200 and 300" })
      .every((p) => p.price >= 200 && p.price <= 300),
  );
  assert.deepEqual(engine.searchProducts({ query: "lipstick", maxPrice: 0 }), []);
  assert.deepEqual(engine.searchProducts({ query: "lipstick", minPrice: 500, maxPrice: 100 }), []);
});
test("requested shade and finish must be catalog supported", () => {
  const e = DiaCore.createEngine([
    p(1, {
      subcategory: "Lipstick",
      name: "Matte lipstick",
      shades: [{ name: "Red", color: "#cc0000" }],
    }),
    p(2, { subcategory: "Lipstick", name: "Glossy lipstick", shades: [{ name: "Pink" }] }),
  ]);
  assert.deepEqual(
    e.searchProducts({ query: "matte red lipstick" }).map((p) => p.id),
    [1],
  );
  assert.deepEqual(e.searchProducts({ query: "lipstick", shade: "nonexistent shade" }), []);
});
test("routine sum and TOTAL budget invariant on real catalog", () => {
  for (const budget of [1, 100, 300, 500, 1000]) {
    const r = engine.buildRoutine({ totalBudget: budget });
    assert.equal(
      r.total,
      r.products.reduce((n, p) => n + p.price, 0),
    );
    assert.ok(r.total <= budget);
    if (r.complete) assert.equal(r.products.length, 3);
  }
});
test("routine does not invent missing categories; no overbudget partial set", () => {
  const e = DiaCore.createEngine([p(1)]);
  assert.equal(e.buildRoutine({ totalBudget: 500 }).complete, false);
  assert.equal(engine.buildRoutine({ totalBudget: 1 }).products.length, 0);
});
test("makeup routine is real, optional and budget bounded", () => {
  const r = engine.buildRoutine({ type: "makeup", totalBudget: 1000 });
  assert.ok(r.complete);
  assert.ok(r.total <= 1000);
  r.steps.forEach((s) => assert.equal(s.essential, false));
});
test("complete look total includes base; no repeated subcategories", () => {
  const base = real.find((p) => p.subcategory === "Facewash");
  for (const b of [50, 500, 1000]) {
    const r = engine.completeTheLook({ productId: base.id, totalBudget: b });
    assert.ok(r.total <= b);
    if (r.baseProduct) {
      assert.equal(r.total, base.price + r.products.reduce((s, p) => s + p.price, 0));
      assert.equal(new Set(r.products.map((p) => p.subcategory)).size, r.products.length);
      assert.ok(r.products.every((p) => p.subcategory !== base.subcategory));
    }
  }
});
test("comparison fields missing in catalog remain unavailable", () => {
  const rows = DiaCore.createEngine([p(1), p(2)]).compare(["1", "2"]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].ingredients, null);
  assert.equal(rows[0].finish, null);
  assert.equal(rows[0].brand, null);
});
test("profile sanitizer handles malformed data and never confirms inference", () => {
  assert.equal(DiaCore.cleanProfile(null).confirmed, false);
  assert.equal(
    DiaCore.cleanProfile({
      skin: "oily",
      skinType: "dragon",
      skinConcerns: ["acne", "secret"],
      budgetPreference: "300",
    }).skinType,
    null,
  );
  assert.deepEqual(DiaCore.cleanProfile({ skinConcerns: ["acne", "secret"] }).skinConcerns, [
    "acne",
  ]);
});
test("unconfirmed profile does not silently filter search", () => {
  const q = { query: "facewash" };
  assert.deepEqual(
    engine
      .searchProducts({ ...q, profile: { skinType: "sensitive", confirmed: false } })
      .map((p) => p.id),
    engine.searchProducts(q).map((p) => p.id),
  );
});
test("confirmed profile affects matching", () => {
  const a = engine.searchProducts({
    query: "facewash",
    profile: { skinType: "sensitive", confirmed: true },
  });
  assert.ok(a.length);
  a.forEach((p) => assert.ok(p.skinType.includes("sensitive")));
});
test("variant selection requires valid size and shade", () => {
  const a = p(1, { sizes: ["S", "M"], shades: [{ name: "Red" }] });
  assert.throws(() => DiaShopping.validateSelection(a, {}, 1));
  assert.throws(() => DiaShopping.validateSelection(a, { size: "XL", shade: "Red" }, 1));
  assert.deepEqual(DiaShopping.validateSelection(a, { size: "M", shade: "Red" }, 2), {
    shade: "Red",
    size: "M",
  });
  assert.throws(() => DiaShopping.validateSelection(a, { size: "M", shade: "Red" }, 0));
});
test("no configured cart cannot manufacture success", async () => {
  await assert.rejects(DiaShopping.add(null, p(1), {}, 1), /integration/);
});
test("reference adapter confirms quantities/totals, rejects duplicates and errors", async () => {
  let n = 0;
  const adapter = {
    quote: async (x) => ({
      ...x,
      authoritative: true,
      available: true,
      unitPrice: 100,
      currency: "INR",
      token: "test-quote",
    }),
    addItem: async (x) => {
      n += x.quantity;
      return {
        success: true,
        cart: {
          items: [{ productId: "1", selection: {}, quantity: n, unitPrice: 100 }],
          total: n * 100,
        },
      };
    },
  };
  assert.equal((await DiaShopping.add(adapter, p(1), {}, 1)).cart.total, 100);
  assert.equal((await DiaShopping.add(adapter, p(1), {}, 2)).cart.total, 300);
  await assert.rejects(
    DiaShopping.add({ ...adapter, quote: async () => ({ available: false }) }, p(1), {}, 1),
  );
  await assert.rejects(
    DiaShopping.add(
      {
        ...adapter,
        addItem: async () => ({
          success: true,
          cart: {
            items: [
              { productId: "1", selection: {}, quantity: 1, unitPrice: 100 },
              { productId: "1", selection: {}, quantity: 1, unitPrice: 100 },
            ],
            total: 200,
          },
        }),
      },
      p(1),
      {},
      1,
    ),
    /invalid cart/,
  );
});
test("cart rejects price change, wrong product and invalid totals", async () => {
  const quote = {
    authoritative: true,
    available: true,
    productId: "1",
    selection: {},
    quantity: 1,
    currency: "INR",
    unitPrice: 105,
    token: "q",
  };
  await assert.rejects(
    DiaShopping.add({ quote: async () => quote, addItem: async () => ({}) }, p(1), {}, 1),
    /Price changed/,
  );
  const adapter = {
    quote: async () => ({ ...quote, unitPrice: 100 }),
    addItem: async () => ({
      success: true,
      cart: { items: [{ productId: "1", selection: {}, quantity: 1, unitPrice: 100 }], total: 1 },
    }),
  };
  await assert.rejects(DiaShopping.add(adapter, p(1), {}, 1), /totals/);
});
test("unsafe product URL rejected; route preserves existing ID contract", () => {
  assert.match(
    DiaShopping.productUrl(p(1), { productBaseUrl: "https://store.example/" }),
    /^https:\/\/store.example\/product.html\?id=1$/,
  );
  assert.throws(() =>
    DiaShopping.productUrl(p(1), { productUrlBuilder: () => "javascript:alert(1)" }),
  );
});
test("unrelated skin preferences do not block jewellery or enter its AI context", () => {
  const profile = {
    confirmed: true,
    skinType: "sensitive",
    skinConcerns: ["acne"],
    sensitivityPreference: "yes",
  };
  assert.ok(engine.searchProducts({ query: "necklace under 500", profile }).length);
  assert.equal(engine.profileForQuery("necklace", profile).skinType, null);
  assert.deepEqual(engine.profileForQuery("necklace", profile).skinConcerns, []);
});
test("basic face routine sunscreen has an explicit SPF30+ label and is not body-only", () => {
  const r = engine.buildRoutine({ totalBudget: 500 });
  assert.ok(r.complete);
  const sun = r.products.find((p) => p.subcategory === "Sunscreen");
  assert.ok(Number((sun.name.match(/spf\s*(\d+)/i) || [])[1]) >= 30);
  assert.ok(!/\bbody\b/i.test(sun.name));
});
test("host adapter rejection messages do not leak into customer errors", async () => {
  await assert.rejects(
    DiaShopping.add(
      {
        quote: async () => {
          throw Error("SECRET HOST TOKEN");
        },
        addItem: async () => ({}),
      },
      p(1),
      {},
      1,
    ),
    (err) => !err.message.includes("SECRET") && err.message.includes("store"),
  );
});
