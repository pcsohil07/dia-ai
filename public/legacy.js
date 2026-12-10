// ===== Dia beauty-advisor engine v2 — help-first, bilingual (EN + Hinglish), with memory =====
const chat = document.getElementById("chat");
const input = document.getElementById("input");
const sendBtn = document.getElementById("send");
const chipsBar = document.getElementById("chips");
const toast = document.getElementById("toast");

const SESSION = {
  lang: "hi",
  skinType: null,
  lastConcern: null,
  budget: null,
  awaiting: null,
  pendingQ: null,
};
function L(en, hi) {
  return SESSION.lang === "hi" ? hi : en;
}

const EMOJI = {
  Facewash: "🧼",
  Sunscreen: "☀️",
  "Face Serum": "💧",
  "Face Cream": "🧴",
  Moisturizer: "🧴",
  "Body Lotion": "🧴",
  Lipstick: "💄",
  "Lip Balm": "👄",
  Foundation: "🎨",
  Primer: "🎨",
  "Compact Powder": "🎨",
  Eyeliner: "👁️",
  Perfume: "🌸",
  Shampoo: "🧴",
  "Hair Oil": "💧",
  Bleach: "✨",
  "Sheet Mask": "🧖",
  "Facial Kit": "💆",
  Necklace: "💎",
  "Rani Haar": "💎",
  Mangalsutra: "💎",
  Bangles: "📿",
  "Plain Bangles": "📿",
};
function emojiFor(p) {
  return EMOJI[p.subcategory] || EMOJI[p.category] || "💗";
}
// Real product photo with graceful emoji fallback. Set window.ZULI_IMG_BASE
// to your live Zuli domain (e.g. 'https://zuli.example.com') so photos load
// on the standalone app; when embedded in the Zuli site, leave it blank.
function oldThumbHtml(p) {
  const emoji = emojiFor(p);
  if (p && p.image) {
    const b = (window.ZULI_IMG_BASE || "https://zulicosmetics.com").replace(/\/+$/, "");
    const src = b ? b + "/" + p.image : p.image;
    const safe = String(emoji).replace(/'/g, "");
    return `<img class="thumb-img" src="${src}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit" onerror="this.onerror=null;this.parentNode.textContent='${safe}'">`;
  }
  return emoji;
}

// concern -> keyword signals (English + Hinglish)
const CONCERNS = {
  oily: {
    kw: [
      "oil control",
      "oily",
      "matte",
      "poreless",
      "sebum",
      "charcoal",
      "salicylic",
      "niacinamide",
      "tea tree",
      "oil free",
      "oil-free",
      "clay",
      "tel",
      "chipchip",
      "chip chip",
      "chipchipa",
    ],
    label: "oily skin",
  },
  dry: {
    kw: [
      "hydra",
      "moistur",
      "dry",
      "hyaluronic",
      "nourish",
      "shea",
      "glow cream",
      "cream",
      "rukhi",
      "rookhi",
      "sukhi",
      "khinch",
      "kheench",
      "papdi",
    ],
    label: "dry skin",
  },
  acne: {
    kw: [
      "acne",
      "pimple",
      "pimples",
      "salicylic",
      "tea tree",
      "neem",
      "charcoal",
      "anti acne",
      "anti-acne",
      "blemish",
      "muhase",
      "muhaase",
      "daane",
      "breakout",
    ],
    label: "acne-prone skin",
  },
  pigment: {
    kw: [
      "vitamin c",
      "brighten",
      "dark spot",
      "dark spots",
      "pigment",
      "pigmentation",
      "de tan",
      "de-tan",
      "tan",
      "tanning",
      "spot",
      "daag",
      "dhabbe",
      "dhabba",
      "kaale",
    ],
    label: "dark spots & pigmentation",
  },
  dull: {
    kw: ["glow", "brighten", "radiance", "illuminat", "dull", "bujha", "bejaan", "lifeless"],
    label: "dull skin",
  },
  sensitive: {
    kw: [
      "gentle",
      "mild",
      "sensitive",
      "aloe",
      "soothing",
      "fragrance free",
      "fragrance-free",
      "jalan",
      "laal",
      "redness",
      "irritation",
      "khujli",
    ],
    label: "sensitive skin",
  },
  aging: {
    kw: [
      "anti aging",
      "anti-aging",
      "retinol",
      "wrinkle",
      "firm",
      "collagen",
      "age",
      "jhurriyan",
      "budhapa",
      "umr",
    ],
    label: "ageing concerns",
  },
};

const CONCERN_INFO = {
  oily: {
    word_en: "oiliness",
    word_hi: "oiliness",
    explain_en:
      "Oily skin makes extra sebum, so your face looks shiny and pores can feel bigger — totally manageable though. 💛",
    explain_hi:
      "Oily skin mein extra sebum banta hai, isliye chehra shiny lagta hai aur pores bade feel hote hain — tension mat lo, ye easily manage hota hai. 💛",
    tip_en:
      "Keep it simple: gentle cleanser → lightweight gel moisturizer → sunscreen every morning. Don't over-wash, it actually makes oil worse.",
    tip_hi:
      "Routine simple rakho: gentle cleanser → lightweight gel moisturizer → roz subah sunscreen. Baar-baar face mat dhoona, oil aur badhta hai.",
  },
  dry: {
    word_en: "dryness",
    word_hi: "dryness",
    explain_en:
      "Dry skin lacks moisture, so it can feel tight, flaky or itchy — the goal is to lock hydration in. 💛",
    explain_hi:
      "Dry skin mein moisture ki kami hoti hai, isliye kheencha-kheencha, papdi ya khujli feel hoti hai — hydration lock karna hai. 💛",
    tip_en:
      "Use a creamy (non-foaming) cleanser → a rich moisturizer while skin is still damp → sunscreen in the AM. Avoid very hot water.",
    tip_hi:
      "Creamy (non-foaming) cleanser use karo → skin thodi geeli ho tab rich moisturizer lagao → subah sunscreen. Bahut garam paani avoid karo.",
  },
  acne: {
    word_en: "acne",
    word_hi: "acne",
    explain_en:
      "Acne happens when pores clog with oil + dead skin and bacteria grow — gentle, consistent care beats harsh scrubbing. 💛",
    explain_hi:
      "Acne tab hota hai jab pores oil + dead skin se band ho jaate hain aur bacteria badhte hain — gentle aur regular care hi kaam karti hai, ragadna nahi. 💛",
    tip_en:
      "Gentle cleanser (salicylic/tea tree) → a light oil-free moisturizer → sunscreen. Don't pick at pimples, and go slow with actives.",
    tip_hi:
      "Gentle cleanser (salicylic/tea tree) → light oil-free moisturizer → sunscreen. Pimples ko chhedo mat, aur actives dheere-dheere shuru karo.",
  },
  pigment: {
    word_en: "pigmentation",
    word_hi: "pigmentation",
    explain_en:
      "Dark spots & tan come from extra melanin (often from sun) — sunscreen is the #1 fix, brightening actives help fade them. 💛",
    explain_hi:
      "Dark spots aur tan extra melanin ki wajah se aate hain (aksar dhoop se) — sunscreen sabse zaroori hai, brightening actives dheere-dheere fade karte hain. 💛",
    tip_en:
      "Daily sunscreen is a must → add a vitamin C / niacinamide serum → be patient, fading takes a few weeks.",
    tip_hi:
      "Roz sunscreen must hai → vitamin C / niacinamide serum add karo → thoda patience rakho, fade hone mein kuch hafte lagte hain.",
  },
  dull: {
    word_en: "dullness",
    word_hi: "dullness",
    explain_en: "Dullness is usually dead skin buildup + dehydration hiding your natural glow. 💛",
    explain_hi:
      "Dullness aksar dead skin + dehydration ki wajah se hota hai jo natural glow ko chhupa deta hai. 💛",
    tip_en:
      "Cleanse gently → a vitamin C / brightening serum → hydrate well → sunscreen. Exfoliate 1–2x a week (not daily).",
    tip_hi:
      "Gently cleanse karo → vitamin C / brightening serum → achhe se hydrate → sunscreen. Hafte mein 1–2 baar exfoliate (roz nahi).",
  },
  sensitive: {
    word_en: "sensitivity",
    word_hi: "sensitivity",
    explain_en:
      "Sensitive skin reacts easily (redness, stinging) — fewer, gentler products are better. 💛",
    explain_hi:
      "Sensitive skin jaldi react karti hai (redness, jalan) — kam aur gentle products behtar hote hain. 💛",
    tip_en:
      "Fragrance-free gentle cleanser → soothing moisturizer (aloe) → mineral sunscreen. Always patch-test new products.",
    tip_hi:
      "Fragrance-free gentle cleanser → soothing moisturizer (aloe) → mineral sunscreen. Naya product hamesha patch-test karo.",
  },
  aging: {
    word_en: "fine lines",
    word_hi: "fine lines",
    explain_en:
      "Fine lines come with time + sun damage — hydration, sunscreen and gentle actives keep skin firm and fresh. 💛",
    explain_hi:
      "Fine lines time + sun damage se aate hain — hydration, sunscreen aur gentle actives skin ko firm aur fresh rakhte hain. 💛",
    tip_en:
      "Hydrating cleanser → a serum (vitamin C in AM) → rich moisturizer → daily sunscreen (the biggest anti-ageing step!).",
    tip_hi:
      "Hydrating cleanser → serum (subah vitamin C) → rich moisturizer → roz sunscreen (sabse bada anti-ageing step!).",
  },
};

function concernLabel(c) {
  const en = {
    oily: "oily skin",
    dry: "dry skin",
    acne: "acne-prone skin",
    pigment: "dark spots & pigmentation",
    dull: "dull skin",
    sensitive: "sensitive skin",
    aging: "ageing skin",
  };
  const hi = {
    oily: "oily skin",
    dry: "dry skin",
    acne: "acne-prone skin",
    pigment: "dark spots",
    dull: "dull skin",
    sensitive: "sensitive skin",
    aging: "ageing skin",
  };
  return L(en[c] || "your skin", hi[c] || "tumhari skin");
}

// query word -> subcategory in catalog
const SUBMAP = [
  [["facewash", "face wash", "cleanser", "cleansing"], "Facewash"],
  [["sunscreen", "spf", "sun screen"], "Sunscreen"],
  [["serum"], "Face Serum"],
  [["moisturiser", "moisturizer"], "Moisturizer"],
  [["face cream", "day cream", "night cream"], "Face Cream"],
  [["lipstick", "lip color", "lip colour"], "Lipstick"],
  [["lip balm", "chapstick"], "Lip Balm"],
  [["foundation"], "Foundation"],
  [["primer"], "Primer"],
  [["compact", "powder"], "Compact Powder"],
  [["eyeliner", "liner", "kajal"], "Eyeliner"],
  [["perfume", "fragrance", "scent"], "Perfume"],
  [["shampoo"], "Shampoo"],
  [["hair oil"], "Hair Oil"],
  [["body lotion", "lotion"], "Body Lotion"],
  [["bleach"], "Bleach"],
  [["sheet mask", "face mask", "mask"], "Sheet Mask"],
  [["facial kit", "facial"], "Facial Kit"],
  [["necklace"], "Necklace"],
  [["mangalsutra"], "Mangalsutra"],
  [["bangle"], "Plain Bangles"],
];

function detectLang(q) {
  if (/[\u0900-\u097F]/.test(q)) return "hi";
  if (
    /\b(meri|mera|mere|mujhe|kya|kyu|kyun|karu|karun|karo|krna|krni|kaise|kaisi|batao|bata|chahiye|chaiye|nahi|nhi|haan|kaunsa|konsa|yaar|lagau|lagana|sasta|rukhi|sukhi|muhase|muhaase|daag|dhabbe|chehra|chehre|dikhao|hoti|hota|hote|wala|wali|andar)\b/.test(
      q,
    )
  )
    return "hi";
  if (
    /\b(the|my|for|what|how|please|show|need|want|best|skin|hair|help|routine|with|you|are|which|give|looking|buy|price|good|too|very|makeup|make|recommend|suggest)\b/.test(
      q,
    )
  )
    return "en";
  return "hi";
}
function detectBudget(q) {
  let m = q.match(
    /(?:under|below|less than|upto|up to|within|budget|max|andar|niche|sasta)\s*₹?\s*(\d{2,5})/,
  );
  if (m) return parseInt(m[1]);
  m = q.match(/₹\s*(\d{2,5})/);
  if (m) return parseInt(m[1]);
  m = q.match(/\b(\d{3,4})\b/);
  if (m) return parseInt(m[1]);
  return null;
}
function detectConcern(q) {
  for (const key in CONCERNS) {
    const hit = CONCERNS[key].kw.some((k) => q.includes(k)) || q.includes(key);
    if (hit) return key;
  }
  if (q.includes("combination")) return "oily";
  return null;
}
function detectSub(q) {
  for (const [words, sub] of SUBMAP) {
    if (words.some((w) => q.includes(w))) return sub;
  }
  return null;
}
function isDirectAsk(q, budget) {
  if (budget) return true;
  return (
    /\b(best|recommend|suggest|show|top|good|which|under|below)\b/.test(q) ||
    /(chahiye|chaiye|dikhao|dikha do|kaunsa|konsa|sasta)/.test(q)
  );
}
function recommend({ sub, concern, budget, limit = 3 }) {
  return window.DiaApp
    ? window.DiaApp.engine.searchProducts({
        query: sub || concern || "",
        category: sub,
        concern,
        maxPrice: budget,
        limit,
        profile: window.DiaApp.profile(),
      })
    : [];
}

// ===== rendering =====
function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstChild;
}
function scrollDown() {
  chat.scrollTop = chat.scrollHeight;
}
function addUser(text) {
  chat.appendChild(el('<div class="row user"><div class="bubble"></div></div>'));
  chat.lastChild.querySelector(".bubble").textContent = text;
  scrollDown();
}
function cardHTML(p) {
  return window.DiaApp.cardHTML(p);
}
function addDia(html, products, opts) {
  const row = el('<div class="row dia"><div class="mini" aria-hidden="true">D</div><div class="bubble"></div></div>');
  const bubble = row.querySelector(".bubble");
  bubble.innerHTML = html;
  if (products && products.length) {
    const wrap = el('<div class="cards"></div>');
    products.forEach((p) => wrap.appendChild(el(cardHTML(p))));
    bubble.appendChild(wrap);
  }
  if (opts && opts.options) {
    const o = el('<div class="opts"></div>');
    opts.options.forEach((op) => {
      const b = el('<button type="button" class="opt"></button>');
      b.textContent = op.label;
      b.onclick = () => op.action();
      o.appendChild(b);
    });
    bubble.appendChild(o);
  }
  chat.appendChild(row);
  scrollDown();
}
function typing() {
  const row = el(
    '<div class="row dia" id="typing"><div class="mini" aria-hidden="true">D</div><div class="bubble"><span class="sr-only">Dia is preparing a reply.</span><div class="typing"><span></span><span></span><span></span></div></div></div>',
  );
  chat.appendChild(row);
  scrollDown();
  return row;
}
function showToast() {
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1400);
}
// Shopping actions are managed by app.js and require a confirmed host adapter.
function diaRespond(cb) {
  const t = typing();
  setTimeout(() => {
    t.remove();
    cb();
  }, 650);
}

// ===== conversation brain (help-first) =====
function handle(qraw) {
  return window.DiaApp.respondLocal(qraw);
}

function helpFirst(concern) {
  SESSION.lastConcern = concern;
  const info = CONCERN_INFO[concern] || CONCERN_INFO.oily;
  const explain = L(info.explain_en, info.explain_hi);
  const tip = L(info.tip_en, info.tip_hi);
  let question;
  if (concern !== "acne") {
    question = L(
      "One quick thing — do you also get acne or pimples, or is it mainly " + info.word_en + "?",
      "Ek cheez batao — acne ya pimples bhi hote hain, ya mainly " + info.word_hi + " hi hai?",
    );
    SESSION.pendingQ = "acne";
  } else {
    question = L(
      "Got it. What budget should I keep in mind? (e.g. ₹200–₹500)",
      "Samajh gayi. Budget kya rakhu? (jaise ₹200–₹500)",
    );
    SESSION.pendingQ = "budget";
  }
  SESSION.awaiting = "concern_detail";
  diaRespond(() => addDia(explain + "<br><br>" + tip + "<br><br>" + question));
}

function howTo(q) {
  if (q.includes("sunscreen") || q.includes("spf"))
    return L(
      "☀️ <b>How to use sunscreen:</b><br>1. Last step of your morning routine.<br>2. Two finger-lengths for face + neck.<br>3. Reapply at least every 2 hours outdoors and after swimming or sweating, following the label.<br>Want a Zuli sunscreen for your skin type?",
      "☀️ <b>Sunscreen kaise lagayein:</b><br>1. Subah routine ka last step.<br>2. Face + neck ke liye do finger-length.<br>3. Bahar ho toh har 2 ghante mein dobara.<br>Apni skin ke liye Zuli sunscreen dikhau?",
    );
  if (q.includes("serum"))
    return L(
      "💧 <b>How to use a serum:</b><br>1. Cleanse & pat dry.<br>2. 2–3 drops, press into skin.<br>3. Moisturise (and SPF in AM).<br>Tell me your concern and I'll match a Zuli serum!",
      "💧 <b>Serum kaise use karein:</b><br>1. Face saaf karke thoda dry karo.<br>2. 2–3 boond, gently press karo.<br>3. Upar se moisturizer (subah SPF).<br>Apna concern batao, Zuli serum match kar deti hoon!",
    );
  return howToGeneric();
}
function howToGeneric() {
  return L(
    "Simple order for any routine: <b>cleanse → treat (serum) → moisturise → sunscreen (AM)</b>. Tell me the product and I'll give exact steps! ✨",
    "Kisi bhi routine ka simple order: <b>cleanse → treat (serum) → moisturise → sunscreen (subah)</b>. Product batao, exact steps de deti hoon! ✨",
  );
}

function buildRoutine(concern, budget) {
  return window.DiaApp.showRoutine({ totalBudget: budget });
}
function startQuiz() {
  window.DiaApp.openProfile();
}
// ===== wiring =====
let RESPOND = handle; // swappable: AI connector sets this to the live-brain responder
function send(text) {
  const v = (text || input.value).trim();
  if (!v) return;
  addUser(v);
  input.value = "";
  RESPOND(v);
}
sendBtn.onclick = () => send();
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") send();
});

const QCHIPS = ["Find a product", "Build a routine", "Help with a beauty concern"];
QCHIPS.forEach((c) => {
  const b = el('<button class="qchip" type="button"></button>');
  b.textContent = c;
  b.onclick = () => send(c);
  chipsBar.appendChild(b);
});
setTimeout(() => {
  addDia(
    "Hi, I’m <b>Dia</b>. Tell me what you’re looking for, or choose a suggestion below to get started.",
  );
}, 300);
