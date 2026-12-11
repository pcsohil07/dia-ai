/* Shared, dependency-free catalog discovery. Loaded by Node and both browser surfaces. */
(function (root) {
  "use strict";
  const norm = (v) =>
    String(v ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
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
    facewash: ["face wash", "cleanser", "face cleanser", "facewashes", "cleansers"],
    moisturizer: ["moisturiser", "moisturiser cream", "moisturizers", "moisturisers"],
    lipstick: [
      "lip stick",
      "lipsticks",
      "lip color",
      "lip colour",
      "lip crayon",
      "lip tint",
      "liquid lipstick",
      "matte lipstick",
      "lip gloss",
    ],
    sunscreen: ["sun screen", "sunblock", "sunscreens", "sun blocks"],
    "face serum": ["serum", "serums", "face serums"],
    "face cream": ["face creams", "day cream", "night cream", "glow cream"],
    "compact powder": [
      "compact",
      "face powder",
      "pressed powder",
      "loose powder",
      "setting powder",
    ],
    eyeliner: ["eye liner", "liner", "eyeliners", "liquid eyeliner", "sketch eyeliner"],
    kajal: ["kohl", "kajal pencil", "eye pencil"],
    "lip balm": ["lip balms", "chapstick"],
    "lip liner": ["lipliner", "lip pencil"],
    foundation: ["foundations", "bb cream", "bb foundation", "skin tint"],
    concealer: ["concealers", "under eye concealer", "color corrector"],
    blush: ["blusher", "cheek tint", "lip and cheek"],
    highlighter: ["highlighters", "glow palette"],
    "strobe cream": ["strobe", "illuminator"],
    "makeup fixer": ["setting spray", "makeup spray", "fixer"],
    "makeup remover": ["micellar", "micellar water", "cleansing balm"],
    mascara: ["mascaras", "lash"],
    eyeshadow: ["eye shadow", "eyeshadow palette", "eye palette"],
    "eyebrow pencil": ["brow pencil", "eyebrow"],
    sindoor: ["liquid sindoor", "sindur"],
    perfume: ["perfumes", "fragrance", "scent", "eau de parfum", "edp", "attar", "pocket perfume"],
    "body spray": ["deo", "deodorant", "body mist", "mist"],
    shampoo: ["shampoos", "hair wash"],
    conditioner: ["hair conditioner", "conditioners"],
    "hair oil": ["hair oils"],
    "hair serum": ["hair serums"],
    "hair straightener & curler": ["straightener", "hair straightener", "curler", "hair curler"],
    "hair dryer": ["dryer", "blow dryer", "hairdryer"],
    "hair removal cream": ["hair removal", "hair remover"],
    wax: ["waxing", "rica wax", "body wax"],
    "sheet mask": ["sheet masks", "face mask", "face masks"],
    "facial kit": ["facial", "facial kits"],
    "aloe vera gel": ["aloe gel", "aloe vera"],
    scrub: ["face scrub", "exfoliator", "exfoliant"],
    "body lotion": ["body lotions"],
    "side bag": ["sling bag", "crossbody", "shoulder bag", "side bags"],
    "hand bags": ["handbag", "handbags", "tote", "tote bag", "purse", "ladies bag"],
    "fancy clutch": ["clutch", "bridal clutch", "potli", "party clutch"],
    bra: ["bras", "everyday bra", "cotton bra"],
    "sports bra": ["gym bra", "workout bra", "beginners bra"],
    "padded bra": ["push up bra", "tshirt bra", "t-shirt bra"],
    "bra & panty set": ["bra set", "lingerie set", "bridal innerwear"],
    panty: ["panties", "briefs", "hipster"],
    camisole: ["cami", "slip", "inner slip"],
    "cycling shorts": ["inner shorts"],
    fancyjewelry: ["jewellery", "jewelry"],
    "bhaubali earrings": ["earrings", "earring", "jhumka", "jhumkas", "jhumki"],
    necklace: ["necklaces", "choker", "chokers", "necklace set"],
    "rani haar": ["haar", "long necklace"],
    "maang tikka": ["tikka", "maangtikka"],
    "rakdi / sheeshphool": ["rakdi", "sheeshphool", "borla", "matha patti"],
    "kaan chain": ["ear chain", "bahubali chain"],
    kamarband: ["waist chain", "belly chain", "kamarbandh"],
    kalire: ["kaleera", "kaleere", "bridal kalire"],
    nath: ["nose ring", "nose pin", "bridal nath"],
    mangalsutra: ["mangal sutra", "bridal mangalsutra"],
    "shringar kit": ["solah shringar", "bridal shringar", "shringar"],
    "saree pins": ["saree pin", "safety pin", "brooch"],
    "haldi mehndi set": ["haldi", "mehndi jewellery", "floral jewellery"],
    "bridal bangles": ["chooda", "chuda", "bridal chooda"],
    "plain bangles": ["bangles", "bangle", "kangan"],
    "party wear bangles": ["party bangles"],
    "hair accessories": ["gajra", "hair pin", "hairpins", "scrunchie"],
    cleature: ["claw clip", "hair claw", "clutcher"],
    "fancy juda": ["juda", "bun clip", "hair bun"],
    mehendi: ["mehndi", "henna", "henna cone"],
    "oil control": ["oiliness", "oily", "chipchip", "chipchipa", "greasy", "sebum"],
    hydration: ["dryness", "hydrating", "dehydrated", "rukhi", "sukhi"],
    "dark spots": ["pigmentation", "pigment", "daag", "dhabbe", "uneven tone", "spots"],
    acne: ["pimples", "pimple", "breakouts", "muhase", "muhaase", "daane"],
    dullness: ["dull", "bejaan", "lifeless"],
    brightening: ["brighten", "glow", "radiance", "chamkila"],
    "anti aging": ["aging", "ageing", "wrinkles", "fine lines", "jhurriyan"],
    "sun protection": ["tan", "tanning", "uv", "dhoop"],
    pores: ["open pores", "blackheads"],
  };
  function canonical(t) {
    const n = norm(t);
    for (const [k, a] of Object.entries(aliases)) if (n === k || a.includes(n)) return k;
    return n;
  }
  const stem = (t) => {
    if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
    if (t.length > 4 && t.endsWith("es")) return t.slice(0, -2);
    if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
    return t;
  };
  const stop = new Set(
    words(
      "show me your products product best recommend suggest something for my the a an and or of in under below over above between to rs rupees inr budget affordable cheap cheapest please pls skin hair face with mujhe chahiye dikhao dikha ke ki ka liye hai hain meri mera mere do you have find options buy beauty care routine only maximum minimum up upto within than less more max min brand sensitive oily dry normal combination acne everyday daily batao btao bataiye bataye kaunsa konsa konsi kaunsi wala wali wale accha acha sabse sasta sasti koi ek aur bhi ya toh par pe mein me se ko ho karo karu krna bro yaar andar tak kam niche neeche rupay rupye which what whats will would suits suit match matching tone undertone shade shades kaisa kaisi lagegi lagti",
    ),
  );
  const SKIN_CATEGORIES = [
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
  ];
  const isSkinCategory = (c) => !c || SKIN_CATEGORIES.includes(canonical(c));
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
      undertone: ["warm", "cool", "neutral"].includes(p.undertone) ? p.undertone : null,
      skinDepth: ["fair", "medium", "wheatish", "deep"].includes(p.skinDepth) ? p.skinDepth : null,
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
    const KNOWN_BRANDS = [
      "Swiss Beauty",
      "Hilary Rhoda",
      "Dot & Key",
      "WOW Skin Science",
      "The Derma Co",
      "Nature's Essence",
      "Lotus Herbals",
      "L'Oréal Paris",
      "Clean & Clear",
      "Glow & Lovely",
      "SUGAR POP",
      "Mamaearth",
      "St. Louis",
      "Patanjali",
      "Himalaya",
      "Garnier",
      "Lakme",
      "Pond's",
      "Sotrue",
      "VLCC",
      "Nivea",
      "Joy",
      "Riya",
      "Vaseline",
      "Cetaphil",
      "Minimalist",
      "Plum",
      "Biotique",
      "C9 Airwear",
      "KALYANI",
      "SALONI",
    ];
    const brandNames = [
      ...new Set([
        ...data.map((p) => p.brand).filter(Boolean),
        ...KNOWN_BRANDS.filter((b) => data.some((p) => includes(p.name, b))),
      ]),
    ].filter((x) => norm(x).length > 1);
    // Brands with empty catalog fields can still be requested by exact name tokens; no inferred brand facts are emitted.
    const DEVANAGARI_MAP = [
      [/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))],
      [/फेसवॉश|फेस वॉश|क्लींजर|चेहरा धोने/g, " facewash "],
      [/सनस्क्रीन|धूप से/g, " sunscreen "],
      [/मॉइस्चराइजर|मॉइस्चराइज़र/g, " moisturizer "],
      [/लिपस्टिक/g, " lipstick "],
      [/सीरम/g, " face serum "],
      [/क्रीम/g, " face cream "],
      [/काजल/g, " kajal "],
      [/आईलाइनर/g, " eyeliner "],
      [/फाउंडेशन/g, " foundation "],
      [/पाउडर|कॉम्पैक्ट/g, " compact powder "],
      [/सिंदूर/g, " sindoor "],
      [/बिंदी/g, " bindis "],
      [/नेकलेस|हार/g, " necklace "],
      [/मंगलसूत्र/g, " mangalsutra "],
      [/नथ/g, " nath "],
      [/झुमका|झुमके|इयररिंग्स/g, " earrings "],
      [/चूड़ा/g, " bridal bangles "],
      [/चूड़ी|चूड़ियां|कंगन/g, " bangles "],
      [/परफ्यूम|इत्र/g, " perfume "],
      [/शैम्पू/g, " shampoo "],
      [/कंडीशनर/g, " conditioner "],
      [/स्क्रब/g, " scrub "],
      [/मेहंदी|मेंहदी/g, " mehendi "],
      [/बैग|पर्स/g, " hand bags "],
      [/ब्रा/g, " bra "],
      [/ऑयली|तैलीय/g, " oily "],
      [/रूखी|सूखी/g, " dry "],
      [/सेंसिटिव|संवेदनशील/g, " sensitive "],
      [/पिंपल्स|मुहांसे|दाने/g, " acne "],
      [/दाग|धब्बे|झाइयां/g, " dark spots "],
      [/मैट/g, " matte "],
      [/सस्ता|सस्ते|कम दाम/g, " cheapest "],
      [/के अंदर|से कम|तक/g, " ke andar "],
      [/शादी|दुल्हन/g, " wedding "],
      [/स्किन|त्वचा/g, " skin "],
      [/दिखाओ|दिखाइए|बताओ|चाहिए/g, " show "],
    ];
    function toLatinHi(s) {
      let out = String(s || "");
      for (const [re, rep] of DEVANAGARI_MAP) out = out.replace(re, rep);
      return out;
    }
    function parse(args = {}) {
      const pre = toLatinHi(args.query || "");
      const raw = norm(pre);
      const q = raw
        .replace(/face wash/g, "facewash")
        .replace(/sun screen/g, "sunscreen")
        .replace(/lip stick/g, "lipstick");
      let max = args.maxPrice == null ? null : price(args.maxPrice),
        min = args.minPrice == null ? null : price(args.minPrice);
      const amount = pre.toLowerCase().replace(/,/g, "");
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
      max ??=
        Number(
          (amount.match(/(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:ke andar|tak|se kam|ke niche)/) ||
            [])[1],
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
      const skinCategory = isSkinCategory(category);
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
      const undertone =
        args.undertone ||
        ["warm", "cool", "neutral"].find((t) => includes(q, t)) ||
        null;
      const depth =
        args.depth ||
        ["fair", "medium", "wheatish", "deep"].find((t) => includes(q, t)) ||
        null;
      let tokens = words(q).filter((t) => !stop.has(t) && !/^\d+$/.test(t) && t.length > 1);
      if (category)
        tokens = tokens.filter(
          (t) =>
            !words(category).includes(t) &&
            !(aliases[category] || []).some((a) => words(a).includes(t)),
        );
      if (brand) tokens = tokens.filter((t) => !words(brand).includes(t));
      if (undertone) tokens = tokens.filter((t) => t !== undertone);
      if (depth) tokens = tokens.filter((t) => t !== depth);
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
        undertone,
        depth,
        tokens,
        profile,
      };
    }
    function searchDetailed(args = {}) {
      const intent = parse(args);
      const { category, max, min, brand, finish, shade, skinType, concerns, tokens } = intent;
      const skinCategory = isSkinCategory(category);
      const boostSet = new Set(list(args.boostIds).map(String));
      const excludeSet = new Set(list(args.excludeIds).map(String));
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
          (skinType === "sensitive" && skinCategory) ||
          (intent.profile.confirmed &&
            intent.profile.sensitivityPreference === "yes" &&
            skinCategory)
        ) {
          if (!skins.includes("sensitive")) continue; // no ingredient-safety inference
        }
        // Exclude non-beauty categories (innerwear, pads, bags, towels) from skin/concern matches even if seller tags are noisy.
        if (
          knownSkin &&
          ["innerwear", "pads", "bags"].includes(norm(p.category))
        )
          continue;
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
        const hits = tokens.filter((t) => {
          const st = stem(t);
          return includes(hay, t) || (st !== t && includes(hay, st));
        });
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
        const nameHits = hits.filter((t) => includes(name, t) || includes(name, stem(t))).length;
        let score =
          (category ? 100 : 0) +
          (brand ? 65 : 0) +
          hits.length * 15 +
          nameHits * 10 +
          cm.length * 30 +
          (sm ? 35 : 0) +
          (finish ? 20 : 0) +
          (shade ? 20 : 0);
        const preference =
          intent.profile.confirmed &&
          intent.profile.preferredBrands.some((b) => includes(p.brand, b) || includes(p.name, b));
        if (preference) score += 8;
        if (boostSet.has(String(p.id))) score += 12;
        if (excludeSet.has(String(p.id))) score -= 35;
        if (price(p.mrp) && p.mrp > cost) score += 1;
        score += p.bestseller ? 2 : 0;
        const reasons = [];
        if (sm) reasons.push("For " + skinType + " skin");
        if (cm.length) reasons.push("Targets " + cm.join(", "));
        if (max != null) reasons.push("Under ₹" + max);
        if (!reasons.length && category) reasons.push(p.subcategory);
        if (!reasons.length) reasons.push("Matches your search");
        ranked.push({
          p,
          score,
          strong: !!category || sm || cm.length > 0 || !!brand || hits.length > 1,
          reasons,
        });
      }
      ranked.sort((a, b) =>
        /cheapest|lowest|affordable|budget|sasta/.test(intent.query)
          ? a.p.price - b.p.price || b.score - a.score
          : b.score - a.score || a.p.price - b.p.price,
      );
      const extractHighlights = (prod) => {
        const text = `${prod.name || ""} ${prod.desc || ""} ${list(prod.tags).join(" ")}`.toLowerCase();
        const found = [];
        const checks = [
          [/\bvitamin\s*c\b/, "Vitamin C"],
          [/\bniacinamide\b/, "Niacinamide"],
          [/\bsalicylic\b/, "Salicylic Acid"],
          [/\bhyaluronic\b/, "Hyaluronic Acid"],
          [/\btea\s*tree\b/, "Tea Tree"],
          [/\baloe\s*vera\b/, "Aloe Vera"],
          [/\bglycolic\b/, "Glycolic"],
          [/\bwaterproof\b/, "Waterproof"],
          [/\bmatte\b/, "Matte"],
          [/\blightweight\b/, "Lightweight"],
        ];
        const spf = (prod.name || "").match(/\bspf\s*(\d+\+?)/i);
        if (spf) found.push("SPF " + spf[1]);
        for (const [re, label] of checks) {
          if (re.test(text) && !found.includes(label)) found.push(label);
          if (found.length >= 3) break;
        }
        return found;
      };
      const n = Number.isInteger(args.limit) ? Math.max(1, Math.min(args.limit, 8)) : 5;
      const products = ranked.slice(0, n).map((x) => ({
        ...x.p,
        highlights: extractHighlights(x.p),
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
      let recoveryReason =
        "No exact match found. Try a simpler product name, category, or higher budget.";
      let suggestedMinPrice = null;
      if (!products.length && (category || brand) && max != null) {
        const wider = data
          .filter(
            (p) =>
              p &&
              p.name &&
              price(p.price) != null &&
              available(p) &&
              (!category || [p.category, p.subcategory].some((c) => canonical(c) === category)) &&
              (!brand || includes(p.brand, brand) || includes(p.name, brand)) &&
              (!finish || includes(norm([p.name, ...list(p.tags), p.desc].join(" ")), finish)),
          )
          .sort((a, b) => a.price - b.price);
        if (wider.length) {
          suggestedMinPrice = wider[0].price;
          recoveryReason = `No match under ₹${max} — ${brand || category} starts at ₹${suggestedMinPrice}.`;
        }
      }
      return {
        confidence: products.length
          ? products.some((p) => p.matchConfidence === "strong")
            ? "strong"
            : "alternative"
          : "none",
        products,
        ...(suggestedMinPrice != null ? { suggestedMinPrice } : {}),
        reason: products.length
          ? "Top Zuli matches (confirm shade & price on store)."
          : recoveryReason,
      };
    }
    const searchProducts = (args) => searchDetailed(args).products;
    function buildRoutine(args = {}) {
      const type = args.type === "makeup" ? "makeup" : args.type === "glow" ? "glow" : "skincare";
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
          : type === "glow"
            ? [
                ["Facewash", "Cleanse", "Gentle cleansing; follow product directions."],
                ["Face Serum", "Treat", "Targeted active treatment before moisturizer."],
                ["Moisturizer", "Moisturize", "Lock in hydration AM & PM."],
                [
                  "Sunscreen",
                  "Morning protection",
                  "Morning step; follow the label for use and reapplication.",
                ],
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
      const pools = steps.map(([category]) => {
        const validSun = (p) =>
          category !== "Sunscreen" ||
          (!/\bbody\b/i.test(p.name) && Number((p.name.match(/spf\s*(\d+)/i) || [])[1]) >= 30);
        let byBest = searchProducts({
          query: category,
          category,
          profile,
          skinType: args.skinType,
          concern: args.concern,
          limit: 8,
        }).filter(validSun);
        if (!byBest.length && (args.concern || profile.skinConcerns.length)) {
          byBest = searchProducts({
            query: category,
            category,
            profile: { ...profile, skinConcerns: [] },
            skinType: args.skinType,
            limit: 8,
          }).filter(validSun);
        }
        const byCheap = [...byBest].sort((a, b) => a.price - b.price);
        return { byBest, byCheap };
      });
      if (pools.some((x) => !x.byCheap.length))
        return {
          products: [],
          steps: [],
          total: 0,
          complete: false,
          reason:
            "Catalog information is insufficient for a suitable complete routine. Try fewer preferences or ask the store for help.",
        };
      const chosen = pools.map((x) => x.byCheap[0]);
      let total = Math.round(chosen.reduce((s, p) => s + p.price, 0) * 100) / 100;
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
      // When budget has headroom, upgrade steps toward top-matched/bestseller options within the ceiling.
      const ceiling = budget != null ? budget : 1800;
      for (let i = 0; i < pools.length; i++) {
        for (const cand of pools[i].byBest) {
          if (cand.id === chosen[i].id || cand.price <= chosen[i].price) continue;
          const nextTotal = Math.round((total - chosen[i].price + cand.price) * 100) / 100;
          if (nextTotal <= ceiling) {
            chosen[i] = cand;
            total = nextTotal;
            break;
          }
        }
      }
      return {
        products: chosen,
        total,
        complete: true,
        steps: chosen.map((p, i) => ({
          productId: p.id,
          label: steps[i][1],
          purpose: steps[i][2],
          essential: type !== "makeup",
          timing:
            type === "makeup"
              ? "As wanted"
              : steps[i][0] === "Sunscreen"
                ? "AM"
                : "AM / PM",
          lowerCostAlternative: pools[i].byCheap[0].id !== p.id ? pools[i].byCheap[0].id : null,
        })),
        reason:
          "Matched to your skin & budget (confirm final variants on store).",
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
      Foundation: ["Primer", "Concealer", "Compact Powder", "Blush", "Makeup Fixer"],
      Primer: ["Foundation", "Concealer", "Blush", "Makeup Fixer"],
      Concealer: ["Foundation", "Compact Powder", "Blush"],
      "Compact Powder": ["Foundation", "Blush", "Lipstick"],
      Blush: ["Highlighter", "Lipstick", "Mascara"],
      Highlighter: ["Blush", "Lipstick", "Makeup Fixer"],
      "Strobe Cream": ["Primer", "Foundation", "Lip Balm"],
      Lipstick: ["Lip Liner", "Blush", "Mascara", "Eyeliner"],
      "Lip Liner": ["Lipstick", "Lip Balm"],
      "Lip Balm": ["Lipstick", "Facewash", "Sunscreen"],
      Eyeshadow: ["Eyeliner", "Kajal", "Mascara"],
      Eyeliner: ["Kajal", "Mascara", "Eyeshadow"],
      Kajal: ["Eyeliner", "Mascara", "Makeup Remover"],
      Mascara: ["Eyeliner", "Kajal", "Lipstick"],
      "Makeup Fixer": ["Primer", "Foundation", "Lipstick"],
      Necklace: ["Bhaubali Earrings", "Maang Tikka", "Party Wear Bangles", "Hair Accessories"],
      "Rani Haar": ["Maang Tikka", "Nath", "Bridal Bangles", "Kamarband"],
      "Bhaubali Earrings": ["Necklace", "Maang Tikka", "Plain Bangles"],
      "Maang Tikka": ["Necklace", "Bhaubali Earrings", "Nath"],
      Mangalsutra: ["Plain Bangles", "Sindoor", "Lipstick"],
      Nath: ["Rani Haar", "Maang Tikka", "Kalire"],
      "Haldi Mehndi Set": ["Maang Tikka", "Hair Accessories", "Plain Bangles"],
      "Bridal Bangles": ["Rani Haar", "Kalire", "Nath"],
      "Party Wear Bangles": ["Necklace", "Bhaubali Earrings", "Fancy Clutch"],
      "Plain Bangles": ["Necklace", "Bhaubali Earrings", "Lipstick"],
      Facewash: ["Face Serum", "Moisturizer", "Sunscreen"],
      "Face Serum": ["Facewash", "Moisturizer", "Sunscreen"],
      Moisturizer: ["Facewash", "Face Serum", "Sunscreen"],
      "Face Cream": ["Facewash", "Face Serum", "Sunscreen"],
      Sunscreen: ["Facewash", "Face Serum", "Moisturizer"],
      "Sheet Mask": ["Facewash", "Face Serum", "Moisturizer"],
      "Facial Kit": ["Facewash", "Sunscreen", "Sheet Mask"],
      Shampoo: ["Conditioner", "Hair Serum", "Hair Oil"],
      Conditioner: ["Shampoo", "Hair Serum"],
      "Hair Oil": ["Shampoo", "Conditioner"],
      "Hair Serum": ["Shampoo", "Conditioner"],
      Perfume: ["Body Lotion", "Lipstick", "Fancy Clutch"],
      "Body Lotion": ["Perfume", "Sunscreen"],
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
        const pool = searchProducts({
          query: cat,
          category: cat,
          profile: args.profile,
          limit: 8,
        });
        const affordable = pool.filter((p) => budget == null || total + p.price <= budget);
        const p =
          affordable.find((x) => x.bestseller) ||
          affordable[0] ||
          [...pool].sort((a, b) => a.price - b.price).find((x) => budget == null || total + x.price <= budget);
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
    const OCCASION_MAP = {
      wedding: {
        label: "Wedding & Bridal Edit",
        keywords: ["wedding", "bridal", "kundan", "traditional", "festive"],
        subcategories: ["Rani Haar", "Bridal Bangles", "Necklace", "Maang Tikka", "Lipstick", "Foundation", "Facial Kit"],
      },
      haldi: {
        label: "Haldi & Mehndi Edit",
        keywords: ["haldi", "mehndi", "floral", "festive"],
        subcategories: ["Haldi Mehndi Set", "Maang Tikka", "Hair Accessories", "Lip Balm", "Sunscreen"],
      },
      festive: {
        label: "Festive & Puja Edit",
        keywords: ["festive", "traditional", "party", "pearl", "kundan"],
        subcategories: ["Necklace", "Bhaubali Earrings", "Party Wear Bangles", "Lipstick", "Eyeliner", "Bindis"],
      },
      party: {
        label: "Evening Party Glam",
        keywords: ["party", "glam", "shimmer", "matte", "long-lasting"],
        subcategories: ["Lipstick", "Eyeshadow", "Eyeliner", "Highlighter", "Perfume", "Fancy Clutch"],
      },
      office: {
        label: "Everyday Office & College",
        keywords: ["lightweight", "daily", "matte", "spf"],
        subcategories: ["Facewash", "Sunscreen", "Lip Balm", "Compact Powder", "Kajal"],
      },
      gifting: {
        label: "Thoughtful Beauty Gift Edit",
        keywords: ["gift", "kit", "luxury", "combo"],
        subcategories: ["Perfume", "Facial Kit", "Shringar Kit", "Sheet Mask", "Lipstick"],
      },
    };
    function curateOccasion(args = {}) {
      const key = norm(args.occasion || "");
      const spec =
        OCCASION_MAP[
          Object.keys(OCCASION_MAP).find((k) => key.includes(k)) ||
            (/bridal|shaadi|shadi|dulhan/.test(key)
              ? "wedding"
              : /mehendi|mehndi/.test(key)
                ? "haldi"
                : /diwali|puja|karwa|ethnic/.test(key)
                  ? "festive"
                  : /date|night|club/.test(key)
                    ? "party"
                    : /gift|present|birthday/.test(key)
                      ? "gifting"
                      : "office")
        ];
      const budget = price(args.totalBudget);
      const maxItems = Math.max(2, Math.min(Number(args.limit) || 4, 5));
      const profile = cleanProfile(args.profile);
      const products = [];
      let total = 0;
      for (const sub of spec.subcategories) {
        if (products.length >= maxItems) break;
        const pool = searchProducts({ query: sub, category: sub, profile, limit: 8 });
        if (!pool.length) continue;
        pool.sort((a, b) => {
          const ah = spec.keywords.some((kw) => includes(a.name + " " + list(a.tags).join(" "), kw)) ? 1 : 0;
          const bh = spec.keywords.some((kw) => includes(b.name + " " + list(b.tags).join(" "), kw)) ? 1 : 0;
          return bh - ah || (b.bestseller ? 1 : 0) - (a.bestseller ? 1 : 0) || a.price - b.price;
        });
        const pick = pool.find((p) => budget == null || total + p.price <= budget);
        if (pick) {
          products.push({ ...pick, purpose: spec.label + " · " + sub });
          total = Math.round((total + pick.price) * 100) / 100;
        }
      }
      return {
        occasion: spec.label,
        products,
        total,
        reason: products.length
          ? `${spec.label} curated from real catalog items${budget != null ? ` within ₹${budget}` : ""}.`
          : "No catalog items matched that occasion and budget.",
      };
    }
    const SHADE_UT = {
      warm: ["coral", "peach", "orange", "brick", "terracotta", "brown", "caramel", "copper", "bronze", "spice", "choco", "coffee", "nude", "warm", "golden", "honey", "sand", "ivory"],
      cool: ["berry", "plum", "mauve", "wine", "magenta", "fuchsia", "pink", "rose", "burgundy", "mulberry", "cool", "porcelain", "pearl"],
      neutral: ["rose", "mauve", "nude", "red", "dusty", "bare", "ruby", "neutral", "beige", "natural"],
    };
    function matchShades(args = {}) {
      const ut = ["warm", "cool", "neutral"].includes(norm(args.undertone)) ? norm(args.undertone) : "warm";
      const depth = ["fair", "medium", "wheatish", "deep"].includes(norm(args.depth)) ? norm(args.depth) : "medium";
      const max = price(args.maxPrice);
      const cat = args.category ? canonical(args.category) : null;
      const limit = Math.max(1, Math.min(Number(args.limit) || 4, 6));
      const kws = SHADE_UT[ut] || SHADE_UT.warm;
      const scored = [];
      for (const p of data) {
        if (!available(p) || price(p.price) == null || (max != null && p.price > max)) continue;
        const sh = list(p.shades).filter((s) => s && typeof s === "object" && s.name);
        if (!sh.length) continue;
        if (cat && canonical(p.subcategory) !== cat) continue;
        const matchedShades = sh.filter((s) => {
          const nm = norm(s.name);
          const hex = /^#[0-9a-f]{6}$/i.test(s.color || "") ? s.color : null;
          let hexMatch = false;
          if (hex) {
            const n = parseInt(hex.slice(1), 16);
            const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const dOk =
              depth === "fair" ? lum > 155 : depth === "deep" ? lum < 125 : lum >= 95 && lum <= 190;
            const w = r - b;
            const uOk = ut === "warm" ? w >= 18 : ut === "cool" ? w <= 12 : w > 5 && w < 28;
            hexMatch = dOk && uOk;
          }
          return kws.some((k) => nm.includes(k)) || hexMatch;
        });
        if (!matchedShades.length) continue;
        scored.push({
          p: { ...p, matchedShades: matchedShades.slice(0, 4), matchReasons: [`${ut} undertone (${depth})`] },
          s: matchedShades.length * 4 + (p.bestseller ? 2 : 0),
        });
      }
      scored.sort((a, b) => b.s - a.s || a.p.price - b.p.price);
      const products = scored.slice(0, limit).map((x) => x.p);
      return {
        undertone: ut,
        depth,
        products,
        reason: products.length
          ? `Approximate ${ut} undertone (${depth}) shade matches from catalog.`
          : "No shade-tagged products matched those filters.",
      };
    }
    function getProductDetails(id) {
      const p = data.find((x) => String(x.id) === String(id));
      if (!p) return null;
      return {
        id: p.id,
        name: p.name,
        brand: p.brand || null,
        category: p.category,
        subcategory: p.subcategory,
        price: price(p.price),
        mrp: price(p.mrp),
        badge: p.badge || null,
        desc: p.desc || null,
        skinType: list(p.skinType),
        concern: list(p.concern),
        tags: list(p.tags),
        shades: list(p.shades).slice(0, 24),
        sizes: list(p.sizes),
        available: available(p),
        inventory: "not-live",
      };
    }
    function getCatalogSummary() {
      const byCat = {};
      let minP = Infinity, maxP = 0;
      for (const p of data) {
        const c = p.category || "Other";
        if (!byCat[c]) byCat[c] = new Set();
        if (p.subcategory) byCat[c].add(p.subcategory);
        const pr = price(p.price);
        if (pr != null) {
          if (pr < minP) minP = pr;
          if (pr > maxP) maxP = pr;
        }
      }
      return {
        totalProducts: data.length,
        priceRange: { min: minP === Infinity ? 0 : minP, max: maxP },
        categories: Object.fromEntries(Object.entries(byCat).map(([k, s]) => [k, [...s]])),
      };
    }
    function profileForQuery(query, p) {
      const profile = cleanProfile(p),
        category = parse({ query }).category;
      if (category && !isSkinCategory(category))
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
      curateOccasion,
      matchShades,
      getProductDetails,
      getCatalogSummary,
      catalog: data,
    };
  }
  root.DiaCore = { createEngine, cleanProfile, norm, price, available, isSkinCategory };
})(globalThis);
