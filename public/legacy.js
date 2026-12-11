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
  lastCategory: null,
  lastProducts: [],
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
    explain_en: "<b>Oily skin</b> makes extra sebum — easy to control with light products:",
    explain_hi: "<b>Oily skin</b> mein extra oil banta hai — light routine se control ho jaata hai:",
    tip_en:
      "• <b>Wash 2x daily:</b> Gentle cleanser (over-washing increases oil)<br>• <b>Light gel:</b> Oil-free moisturizer keeps pores calm<br>• <b>AM Sunscreen:</b> Non-greasy SPF 30+ every morning",
    tip_hi:
      "• <b>Wash 2x daily:</b> Gentle cleanser (baar-baar dhone se oil badhta hai)<br>• <b>Light gel:</b> Oil-free moisturizer lagayein<br>• <b>Subah SPF:</b> Lightweight sunscreen roz lagayein",
  },
  dry: {
    word_en: "dryness",
    word_hi: "dryness",
    explain_en: "<b>Dry skin</b> needs moisture locked in — keep it gentle & creamy:",
    explain_hi: "<b>Dry skin</b> mein moisture ki kami hoti hai — hydration lock karna zaroori hai:",
    tip_en:
      "• <b>Creamy wash:</b> Non-foaming cleanser, skip hot water<br>• <b>Damp skin:</b> Apply rich moisturizer within 1 min of washing<br>• <b>AM Sunscreen:</b> Hydrating SPF 30+ daily",
    tip_hi:
      "• <b>Creamy cleanser:</b> Garam paani avoid karein<br>• <b>Geeli skin par:</b> Dhone ke turant baad moisturizer lagayein<br>• <b>Subah SPF:</b> Hydrating sunscreen roz use karein",
  },
  acne: {
    word_en: "acne",
    word_hi: "acne",
    explain_en: "<b>Breakouts</b> happen when pores clog — gentle daily care beats scrubbing:",
    explain_hi: "<b>Pimples</b> pores band hone se hote hain — ragadna band karein, gentle care karein:",
    tip_en:
      "• <b>Cleanser:</b> Salicylic acid or tea tree facewash (unclogs pores)<br>• <b>Moisturizer:</b> Light oil-free gel (never skip it)<br>• <b>Hands off:</b> Don't pop pimples; add 1 active slowly",
    tip_hi:
      "• <b>Cleanser:</b> Salicylic acid ya tea tree facewash (pores saaf rakhe)<br>• <b>Moisturizer:</b> Light oil-free gel zaroor lagayein<br>• <b>Care:</b> Pimples mat phodein, naye actives dheere shuru karein",
  },
  pigment: {
    word_en: "pigmentation",
    word_hi: "pigmentation",
    explain_en: "<b>Dark spots & tan</b> come from excess melanin — sun protection is key:",
    explain_hi: "<b>Dark spots aur tan</b> dhoop se badhte hain — sunscreen sabse bada fix hai:",
    tip_en:
      "• <b>Daily SPF 30+:</b> #1 step so spots don't darken again<br>• <b>Vitamin C / Niacinamide:</b> Brightens & fades uneven tone<br>• <b>Timeline:</b> Visible fading takes 4–8 weeks of regular use",
    tip_hi:
      "• <b>Roz SPF 30+:</b> Bina sunscreen ke daag wapas aate hain<br>• <b>Vitamin C / Niacinamide:</b> Tone bright aur even banata hai<br>• <b>Patience:</b> Result dikhne mein 4–8 hafte lagte hain",
  },
  dull: {
    word_en: "dullness",
    word_hi: "dullness",
    explain_en: "<b>Dull skin</b> is usually dehydration + dead skin buildup:",
    explain_hi: "<b>Dull skin</b> aksar dehydration aur dead skin ki wajah se hoti hai:",
    tip_en:
      "• <b>Brightening serum:</b> Vitamin C in the morning boosts glow<br>• <b>Hydrate well:</b> Don't skip moisturizer<br>• <b>Sunscreen:</b> Protects fresh glow from UV dullness",
    tip_hi:
      "• <b>Brightening serum:</b> Subah Vitamin C glow lata hai<br>• <b>Hydration:</b> Moisturizer kabhi skip na karein<br>• <b>Sunscreen:</b> UV se glow kharab hone se bachata hai",
  },
  sensitive: {
    word_en: "sensitivity",
    word_hi: "sensitivity",
    explain_en: "<b>Sensitive skin</b> reacts easily — fewer, gentler steps work best:",
    explain_hi: "<b>Sensitive skin</b> jaldi react karti hai — kam aur mild products best hote hain:",
    tip_en:
      "• <b>Mild cleanser:</b> Gentle, fragrance-free wash only<br>• <b>Soothing care:</b> Aloe / barrier moisturizer calms redness<br>• <b>Patch test:</b> Test every new product on jawline for 24h",
    tip_hi:
      "• <b>Mild cleanser:</b> Fragrance-free gentle wash use karein<br>• <b>Soothing care:</b> Aloe ya barrier cream jalan kam karti hai<br>• <b>Patch test:</b> Naya product pehle jawline par check karein",
  },
  aging: {
    word_en: "fine lines",
    word_hi: "fine lines",
    explain_en: "<b>Fine lines</b> come from sun + moisture loss — prevention is simple:",
    explain_hi: "<b>Fine lines</b> dhoop aur dryness se aati hain — basic care se smooth rehta hai:",
    tip_en:
      "• <b>Daily SPF:</b> #1 anti-ageing step against UV damage<br>• <b>AM Vitamin C:</b> Supports firmness and glow<br>• <b>PM Moisture:</b> Rich cream keeps skin plump overnight",
    tip_hi:
      "• <b>Roz Sunscreen:</b> UV damage rokne ka sabse bada step<br>• <b>Subah Vitamin C:</b> Skin ko firm aur fresh rakhta hai<br>• <b>Raat Moisturizer:</b> Rich cream skin ko plump rakhti hai",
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
function showToast(msg) {
  if (msg && window.DiaApp?.notice) return window.DiaApp.notice(msg);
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
  let opts;
  if (concern !== "acne") {
    question = L(
      "Do you also get pimples/acne, or mainly " + info.word_en + "?",
      "Kya aapko pimples bhi hote hain, ya sirf " + info.word_hi + "?",
    );
    SESSION.pendingQ = "acne";
    opts = [
      { label: L("Yes, pimples too", "Haan, pimples bhi"), action: () => send("yes") },
      { label: L("No, just " + info.word_en, "Nahi, sirf " + info.word_hi), action: () => send("no") },
      { label: L("Show budget options (₹300)", "₹300 ke andar dikhao"), action: () => send("facewash under 300") },
    ];
  } else {
    question = L(
      "What budget works best? (e.g. under ₹300 or ₹500)",
      "Budget kya rakhu? (jaise ₹300 ya ₹500 ke andar)",
    );
    SESSION.pendingQ = "budget";
    opts = [
      { label: L("Acne facewash under ₹250", "₹250 ke andar"), action: () => send("acne facewash under 250") },
      { label: L("Acne routine under ₹600", "Routine ₹600 ke andar"), action: () => send("skincare routine under 600") },
    ];
  }
  SESSION.awaiting = "concern_detail";
  diaRespond(() => addDia(explain + "<br>" + tip + "<br><br>" + question, null, { options: opts }));
}

function howTo(q) {
  if (q.includes("sunscreen") || q.includes("spf"))
    return L(
      "<b>☀️ Sunscreen — 3 simple rules:</b><br>• <b>When:</b> Last step of morning skincare (before makeup)<br>• <b>How much:</b> 2 finger-lengths for face + neck<br>• <b>Reapply:</b> Every 2–3 hrs in sun/sweat (check label)",
      "<b>☀️ Sunscreen — 3 simple rules:</b><br>• <b>Kab:</b> Subah skincare ka last step (makeup se pehle)<br>• <b>Kitna:</b> Face + neck ke liye 2 finger-length<br>• <b>Dobara:</b> Dhoop mein har 2–3 ghante mein lagayein",
    );
  if (q.includes("serum"))
    return L(
      "<b>💧 Serum — 3 simple steps:</b><br>• <b>1. Cleanse:</b> Wash face & pat slightly damp<br>• <b>2. Apply:</b> 2–3 drops pressed gently (don't rub hard)<br>• <b>3. Seal:</b> Moisturizer + AM sunscreen",
      "<b>💧 Serum — 3 simple steps:</b><br>• <b>1. Cleanse:</b> Face dho kar halka geela rakhein<br>• <b>2. Lagayein:</b> 2–3 boond gently press karein<br>• <b>3. Seal:</b> Upar moisturizer + subah SPF",
    );
  return howToGeneric();
}
function howToGeneric() {
  return L(
    "<b>✨ Easy 4-step order:</b><br>• <b>1. Cleanse:</b> Facewash<br>• <b>2. Treat:</b> Serum (optional)<br>• <b>3. Hydrate:</b> Moisturizer<br>• <b>4. Protect:</b> Sunscreen (morning only)",
    "<b>✨ Easy 4-step order:</b><br>• <b>1. Cleanse:</b> Facewash<br>• <b>2. Treat:</b> Serum (optional)<br>• <b>3. Hydrate:</b> Moisturizer<br>• <b>4. Protect:</b> Sunscreen (sirf subah)",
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
