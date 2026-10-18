/* Shared, dependency-free catalog discovery. Loaded by Node and both browser surfaces. */
(function (root) {
  "use strict";
  const norm = (v) =>
    String(v ?? "")
      .toLowerCase()
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const words = (v) => norm(v).split(" ").filter(Boolean);
  const list = (v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []);
  const includes = (text, term) => (" " + norm(text) + " ").includes(" " + norm(term) + " ");
  const price = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  const available = (p) =>
    p.available !== false &&
    p.inStock !== false &&
    !["out of stock", "unavailable", "discontinued"].includes(
      norm(p.availability || p.stockStatus),
    ) &&
    !(typeof p.stock === "number" && p.stock <= 0);
  const aliases = {
    facewash: ["face wash", "cleanser", "face cleanser"],
    moisturizer: ["moisturiser", "moisturiser cream"],
    lipstick: ["lip stick"],
    sunscreen: ["sun screen", "sunblock"],
    "face serum": ["serum"],
    fancyjewelry: ["jewellery", "jewelry"],
    "oil control": ["oiliness", "oily"],
    hydration: ["dryness", "hydrating"],
    "dark spots": ["pigmentation", "pigment", "daag"],
    acne: ["pimples", "pimple", "breakouts"],
    dullness: ["dull"],
    "anti aging": ["aging", "ageing"],
  };
  function canonical(t) {
    const n = norm(t);
    for (const [k, a] of Object.entries(aliases)) if (n === k || a.includes(n)) return k;
    return n;
  }
  const stop = new Set(
    words(
      "show me your products product best recommend suggest something for my the a an and or of in under below over above between to rs rupees inr budget affordable cheap cheapest please skin hair face with mujhe chahiye dikhao ke ki ka liye hai meri mera do you have find options buy beauty care routine only maximum minimum up upto within than less more max min brand sensitive oily dry normal combination acne sensitive everyday daily",
    ),
  );
  function cleanProfile(v) {
    const p = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    const skin = ["oily", "dry", "combination", "normal", "sensitive"].includes(p.skinType)
      ? p.skinType
      : null;
    const cs = [
      "acne",
      "dark-spots",
      "tan",
      "dullness",
      "hydration",
      "oil-control",
      "redness",
      "anti-aging",
      "sun-protection",
      "pores",
      "brightening",
    ];
    return {
      version: 2,
      languagePreference: ["en", "hi", "hinglish"].includes(p.languagePreference)
        ? p.languagePreference
        : null,
      skinType: skin,
      skinConcerns: list(p.skinConcerns)
        .filter((c) => cs.includes(c))
        .slice(0, 3),
      sensitivityPreference: ["yes", "no", "unsure"].includes(p.sensitivityPreference)
        ? p.sensitivityPreference
        : null,
      budgetPreference:
        price(p.budgetPreference) != null && p.budgetPreference <= 1000000
          ? p.budgetPreference
          : null,
      preferredBrands: list(p.preferredBrands)
        .filter((x) => typeof x === "string" && x.length <= 80)
        .slice(0, 3),
      confirmed: p.confirmed === true,
      updatedAt:
        typeof p.updatedAt === "string" &&
        p.updatedAt.length <= 30 &&
        Number.isFinite(Date.parse(p.updatedAt))
          ? p.updatedAt
          : null,
    };
  }
  function createEngine(catalog) {
    const data = Array.isArray(catalog) ? catalog.filter((p) => p && typeof p === "object") : [];
    const cats = [...new Set(data.flatMap((p) => [p.category, p.subcategory]).filter(Boolean))];
    // Brand can be explicit or verified in the product name when the brand field is absent.
    const brandNames = [...new Set(data.map((p) => p.brand).filter(Boolean))].filter(
      (x) => norm(x).length > 1,
    );
    // Brands with empty catalog fields can still be requested by exact name tokens; no inferred brand facts are emitted.
    function parse(args = {}) {
      const raw = norm(args.query || "");
      const q = raw
        .replace(/face wash/g, "facewash")
        .replace(/sun screen/g, "sunscreen")
        .replace(/lip stick/g, "lipstick");
      let max = args.maxPrice == null ? null : price(args.maxPrice),
        min = args.minPrice == null ? null : price(args.minPrice);
      const amount = String(args.query || "")
        .toLowerCase()
        .replace(/,/g, "");
      const range = amount.match(
        /between\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:and|to|-)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/,
      );
      if (range) {
        min ??= Number(range[1]);
        max ??= Number(range[2]);
      }
      max ??=
        Number(
          (amount.match(
            /(?:under|below|within|upto|up to|budget|max(?:imum)?|less than)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/,
          ) || [])[1],
        ) || null;
      min ??=
        Number(
          (amount.match(/(?:above|over|min(?:imum)?|more than)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)/) ||
            [])[1],
        ) || null;
      if (max == null && min == null)
        max = Number((amount.match(/₹\s*(\d+(?:\.\d+)?)/) || [])[1]) || null;
      let category = args.category ? canonical(args.category) : null;
      if (!category) {
        const matches = cats.filter((c) =>
          [c, ...(aliases[canonical(c)] || [])].some(
            (t) => includes(q, t) || includes(q, canonical(t)),
          ),
        );
        matches.sort((a, b) => norm(b).length - norm(a).length);
        category = matches.length ? canonical(matches[0]) : null;
      }
      const profile = cleanProfile(args.profile);
      const skinCategory =
        !category ||
        [
          "facewash",
          "face serum",
          "moisturizer",
          "face cream",
          "sunscreen",
          "sheet mask",
          "foundation",
          "concealer",
          "compact powder",
          "primer",
        ].includes(category);
      const skin =
        args.skinType ||
        ["oily", "dry", "combination", "sensitive", "normal"].find((t) => includes(q, t)) ||
        (profile.confirmed && skinCategory ? profile.skinType : null);
      const concerns = [
        "acne",
        "oil-control",
        "hydration",
        "dark-spots",
        "tan",
        "dullness",
        "redness",
        "anti-aging",
        "pores",
        "sun-protection",
        "brightening",
      ].filter((c) => [c, ...(aliases[canonical(c)] || [])].some((t) => includes(q, t)));
      if (args.concern) concerns.push(args.concern);
      if (!concerns.length && profile.confirmed && skinCategory)
        concerns.push(...profile.skinConcerns);
      const brand =
        args.brand ||
        brandNames.sort((a, b) => b.length - a.length).find((b) => includes(q, b)) ||
        null;
      const finish =
        args.finish ||
        ["matte", "dewy", "glossy", "satin", "shimmer", "waterproof"].find((t) => includes(q, t)) ||
        null;
      const shade =
        args.shade ||
        [
          "red",
          "pink",
          "maroon",
          "brown",
          "coral",
          "peach",
          "mauve",
          "plum",
          "berry",
          "nude",
          "wine",
        ].find((t) => includes(q, t)) ||
        null;
      let tokens = words(q).filter((t) => !stop.has(t) && !/^\d+$/.test(t) && t.length > 1);
      if (category)
        tokens = tokens.filter(
          (t) =>
            !words(category).includes(t) &&
            !(aliases[category] || []).some((a) => words(a).includes(t)),
        );
      if (brand) tokens = tokens.filter((t) => !words(brand).includes(t));
      for (const c of concerns) tokens = tokens.filter((t) => !words(c).includes(t));
      return {
        query: q,
        category,
        max,
        min,
        skinType: skin,
        concerns: [...new Set(concerns.map(canonical))],
        brand,
        finish,
        shade,
        tokens,
        profile,
      };
    }
    function searchDetailed(args = {}) {
      const intent = parse(args);
      const { category, max, min, brand, finish, shade, skinType, concerns, tokens } = intent;
      if (
        (args.maxPrice != null && price(args.maxPrice) == null) ||
        (args.minPrice != null && price(args.minPrice) == null) ||
        (max != null && min != null && max < min)
      )
        return { confidence: "none", products: [], reason: "Invalid price range." };
      const broad =
        /^(?:show )?(?:me )?(?:your )?(?:bestsellers|best sellers|products|all products|popular products)$/.test(
          intent.query,
        );
      const knownSkin = !!skinType || concerns.length > 0;
      let ranked = [];
      for (const p of data) {
        const cost = price(p.price);
        if (!p || !p.name || cost == null || !available(p)) continue;
        if ((max != null && cost > max) || (min != null && cost < min)) continue;
        if (category && ![p.category, p.subcategory].some((c) => canonical(c) === category))
          continue;
        const name = norm(p.name),
          hay = norm(
            [
              p.name,
              p.brand,
              p.category,
              p.subcategory,
              ...list(p.keywords),
              ...list(p.tags),
              ...list(p.shades).map((s) => (typeof s === "string" ? s : s.name)),
              p.desc,
            ].join(" "),
          );
        if (brand && !includes(p.brand, brand) && !includes(name, brand)) continue;
        if (finish && !includes(hay, finish) && !includes(p.finish, finish)) continue;
        if (
          shade &&
          !list(p.shades).some((s) => includes(typeof s === "string" ? s : s.name, shade)) &&
          !includes(p.color, shade) &&
          !includes(p.name, shade)
        )
          continue;
        const skins = list(p.skinType).map(norm),
          pc = list(p.concern).map(canonical);
        if (skinType && skins.length && !skins.includes("all") && !skins.includes(norm(skinType)))
          continue;
        if (
          skinType === "sensitive" ||
          (intent.profile.confirmed &&
            intent.profile.sensitivityPreference === "yes" &&
            (!category ||
              [
                "facewash",
                "face serum",
                "moisturizer",
                "face cream",
                "sunscreen",
                "sheet mask",
                "foundation",
                "concealer",
                "compact powder",
                "primer",
              ].includes(category)))
        ) {
          if (!skins.includes("sensitive")) continue; // no ingredient-safety inference
        }
        // A skin/concern-only query must not drift into jewellery, accessories, hair removal or oral care.
        if (
          knownSkin &&
          !category &&
          ![
            "facewash",
            "moisturizer",
            "face cream",
            "face serum",
            "sunscreen",
            "sheet mask",
          ].includes(canonical(p.subcategory))
        )
          continue;
        const hits = tokens.filter((t) => includes(hay, t));
        const significant = tokens.filter(
          (t) =>
            ![
              "oil",
              "control",
              "sun",
              "protection",
              "spots",
              "aging",
              "wash",
              "under",
              "rs",
            ].includes(t),
        );
        if (significant.length && significant.some((t) => !hits.includes(t))) continue;
        const cm = concerns.filter((c) => pc.includes(c));
        if (concerns.length && !cm.length) continue;
        const sm = !!skinType && skins.includes(norm(skinType));
        const relevant =
          !!category ||
          !!brand ||
          !!shade ||
          !!finish ||
          hits.length > 0 ||
          (knownSkin && (sm || cm.length > 0 || skins.includes("all"))) ||
          broad;
        if (!relevant) continue;
        let score =
          (category ? 100 : 0) +
          (brand ? 65 : 0) +
          hits.length * 15 +
          cm.length * 30 +
          (sm ? 35 : 0) +
          (finish ? 20 : 0) +
          (shade ? 20 : 0);
        const preference =
          intent.profile.confirmed &&
          intent.profile.preferredBrands.some((b) => includes(p.brand, b) || includes(p.name, b));
        if (preference) score += 8;
        score += p.bestseller ? 2 : 0;
        const reasons = [];
        if (category) reasons.push("Matches " + p.subcategory);
        if (cm.length) reasons.push("Catalog concern: " + cm.join(", "));
        if (sm) reasons.push("Catalog skin type: " + skinType);
        if (max != null) reasons.push("Within ₹" + max);
        if (!reasons.length) reasons.push("Matches catalog name or attributes");
        ranked.push({
          p,
          score,
          strong: !!category || sm || cm.length > 0 || !!brand || hits.length > 1,
          reasons,
        });
      }
      ranked.sort((a, b) =>
        /cheapest|lowest|affordable|budget/.test(intent.query)
          ? a.p.price - b.p.price || b.score - a.score
          : b.score - a.score || a.p.price - b.p.price,
      );
      const n = Number.isInteger(args.limit) ? Math.max(1, Math.min(args.limit, 8)) : 5;
      const products = ranked.slice(0, n).map((x) => ({
        ...x.p,
        matchConfidence: x.strong ? "strong" : "alternative",
        matchReasons: x.reasons,
        availabilityStatus:
          "available" in x.p ||
          "inStock" in x.p ||
          "stock" in x.p ||
          "availability" in x.p ||
          "stockStatus" in x.p
            ? "catalog-reported"
            : "unknown",
      }));
      return {
        confidence: products.length
          ? products.some((p) => p.matchConfidence === "strong")
            ? "strong"
            : "alternative"
          : "none",
        products,
        reason: products.length
          ? "Matched catalog data; stock and final price need store confirmation."
          : "No reliable catalog match. Try a category, product name, or different budget.",
      };
    }
    const searchProducts = (args) => searchDetailed(args).products;
    function buildRoutine(args = {}) {
      const type = args.type === "makeup" ? "makeup" : "skincare";
      const profile = cleanProfile(args.profile);
      const budget = price(
        args.totalBudget ?? (profile.confirmed ? profile.budgetPreference : null),
      );
      const steps =
        type === "makeup"
          ? [
              ["Foundation", "Base", "Apply only if wanted; shade selection required."],
              ["Lipstick", "Lip colour", "Choose a preferred shade."],
              ["Mascara", "Eyes", "Optional finishing step."],
            ]
          : [
              ["Facewash", "Cleanse", "Gentle cleansing; follow product directions."],
              ["Moisturizer", "Moisturize", "Moisturize as needed."],
              [
                "Sunscreen",
                "Morning protection",
                "Morning step; follow the label for use and reapplication.",
              ],
            ];
      const pools = steps.map(([category]) =>
        searchProducts({
          query: "cheapest " + category,
          category,
          profile,
          skinType: args.skinType,
          concern: args.concern,
          limit: 8,
        })
          .filter(
            (p) =>
              category !== "Sunscreen" ||
              (!/\bbody\b/i.test(p.name) && Number((p.name.match(/spf\s*(\d+)/i) || [])[1]) >= 30),
          )
          .sort((a, b) => a.price - b.price),
      );
      if (pools.some((x) => !x.length))
        return {
          products: [],
          steps: [],
          total: 0,
          complete: false,
          reason:
            "Catalog information is insufficient for a suitable complete routine. Try fewer preferences or ask the store for help.",
        };
      const chosen = pools.map((x) => x[0]);
      const total = Math.round(chosen.reduce((s, p) => s + p.price, 0) * 100) / 100;
      if (budget != null && total > budget)
        return {
          products: [],
          steps: [],
          total: 0,
          minimumCatalogTotal: total,
          complete: false,
          reason:
            "A complete matching routine starts at ₹" +
            total +
            ", above your total budget of ₹" +
            budget +
            ". Keep existing suitable products or increase the budget; no over-budget routine was selected.",
        };
      return {
        products: chosen,
        total,
        complete: true,
        steps: chosen.map((p, i) => ({
          productId: p.id,
          label: steps[i][1],
          purpose: steps[i][2],
          essential: type === "skincare",
          timing: type === "skincare" ? (i === 2 ? "AM" : "AM / PM") : "As wanted",
          lowerCostAlternative: null,
        })),
        reason:
          "Uses the lowest-price eligible catalog item per step. Snapshot prices; confirm variants and final prices with the store.",
      };
    }
    function compare(ids, profile) {
      const selected = [...new Set(list(ids).map(String))]
        .slice(0, 3)
        .map((id) => data.find((p) => String(p.id) === id))
        .filter(Boolean);
      return selected.map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand || null,
        price: price(p.price),
        packSize: p.packSize || p.size || null,
        shades: list(p.shades),
        sizes: list(p.sizes),
        finish: p.finish || null,
        intendedUse: p.subcategory || null,
        ingredients: p.ingredients || null,
        skinType: list(p.skinType),
        concern: list(p.concern),
        preferenceMatches: searchProducts({ query: p.name, profile, limit: 3 }).some(
          (x) => String(x.id) === String(p.id),
        ),
      }));
    }
    const map = {
      Foundation: ["Primer", "Concealer", "Blush"],
      Primer: ["Foundation", "Blush"],
      Lipstick: ["Lip Liner", "Mascara"],
      Eyeshadow: ["Eyeliner", "Mascara"],
      Necklace: ["Bhaubali Earrings", "Hair Accessories"],
      Facewash: ["Moisturizer", "Sunscreen"],
      Moisturizer: ["Facewash", "Sunscreen"],
      Sunscreen: ["Facewash", "Moisturizer"],
    };
    function completeTheLook(args = {}) {
      const base =
        data.find((p) => String(p.id) === String(args.productId)) ||
        data.find((p) => args.productName && norm(p.name) === norm(args.productName));
      const budget = price(args.totalBudget);
      if (
        !base ||
        price(base.price) == null ||
        !available(base) ||
        (budget != null && base.price > budget)
      )
        return { products: [], total: 0, reason: "No eligible base product within budget." };
      let total = base.price;
      const products = [];
      const used = new Set([base.subcategory]);
      for (const cat of map[base.subcategory] || []) {
        if (used.has(cat)) continue;
        const p = searchProducts({
          query: "cheapest " + cat,
          category: cat,
          profile: args.profile,
          limit: 8,
        })
          .sort((a, b) => a.price - b.price)
          .find((p) => budget == null || total + p.price <= budget);
        if (p) {
          products.push({ ...p, purpose: "Complements " + base.subcategory + " with " + cat });
          total = Math.round((total + p.price) * 100) / 100;
          used.add(cat);
        }
        if (products.length >= Math.min(args.limit || 3, 5)) break;
      }
      return {
        baseProduct: base,
        products,
        total,
        reason: products.length
          ? "Total includes the base product and all suggested additions."
          : "No catalog-supported complementary additions within the remaining budget.",
      };
    }
    function profileForQuery(query, p) {
      const profile = cleanProfile(p),
        category = parse({ query }).category;
      if (
        category &&
        ![
          "facewash",
          "face serum",
          "moisturizer",
          "face cream",
          "sunscreen",
          "sheet mask",
          "foundation",
          "concealer",
          "compact powder",
          "primer",
        ].includes(category)
      )
        return { ...profile, skinType: null, skinConcerns: [], sensitivityPreference: null };
      return profile;
    }
    return {
      profileForQuery,
      parse,
      searchProducts,
      searchDetailed,
      buildRoutine,
      compare,
      completeTheLook,
      catalog: data,
    };
  }
  root.DiaCore = { createEngine, cleanProfile, norm, price, available };
})(globalThis);
