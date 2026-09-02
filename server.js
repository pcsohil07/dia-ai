// Dia's Brain — minimal starter backend
// FREE START: Google Gemini (AI Studio) via its OpenAI-compatible endpoint.
// Shift later: change only AI_BASE_URL, AI_MODEL, AI_API_KEY (Groq / OpenAI are OpenAI-compatible too).

import express from "express"
import OpenAI from "openai"
import fs from "fs"

const PRODUCTS = JSON.parse(fs.readFileSync("./zuli_products.json", "utf8"))
const SYSTEM = fs.readFileSync("./dia_prompt.txt", "utf8")

// ---------- Provider config (the only lines you change to "shift" later) ----------
const client = new OpenAI({
  apiKey: process.env.AI_API_KEY, // your FREE key (Groq: console.groq.com/keys)
  baseURL:
    process.env.AI_BASE_URL ||
    "https://api.groq.com/openai/v1",
  timeout: 30000, // fail fast instead of hanging forever
  maxRetries: 1,
})
// Use the model from AI_MODEL. Optional same-provider fallbacks via AI_MODEL_FALLBACK
// (comma-separated). No cross-provider hardcoding, so a real error is never masked.
const MODEL = process.env.AI_MODEL || "llama-3.3-70b-versatile"
const MODEL_CANDIDATES = [...new Set([
  MODEL,
  ...String(process.env.AI_MODEL_FALLBACK || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
])]
let ACTIVE_MODEL = MODEL_CANDIDATES[0]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Runs a chat completion. Retries transient overloads (429/500/503) with backoff,
// and auto-falls back to the next model if one is missing (404/400).
async function createCompletion(messages) {
  let lastErr
  for (const model of MODEL_CANDIDATES) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await client.chat.completions.create({ model, messages, tools, temperature: 0.7 })
        if (ACTIVE_MODEL !== model) console.log(`Dia switched to model: ${model}`)
        ACTIVE_MODEL = model
        return r
      } catch (e) {
        const status = e && (e.status || e.statusCode)
        lastErr = e
        if (status === 404 || status === 400) {
          console.warn(`Model "${model}" not usable (${status}); trying next...`)
          break // move on to the next candidate model
        }
        if (status === 429 || status === 500 || status === 503) {
          console.warn(`Transient ${status} on "${model}" (attempt ${attempt + 1}); retrying...`)
          await sleep(700 * (attempt + 1))
          continue // retry the same model
        }
        throw e
      }
    }
  }
  throw lastErr
}
// Current: Groq (fast + free).  AI_BASE_URL=https://api.groq.com/openai/v1  AI_MODEL=llama-3.3-70b-versatile
// Gemini:  AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/  AI_MODEL=gemini-flash-latest
// OpenAI:  AI_BASE_URL=https://api.openai.com/v1  AI_MODEL=gpt-4o-mini
// Optional same-provider backups: AI_MODEL_FALLBACK=llama-3.1-8b-instant
// --------------------------------------------------------------------------------

// ---------- Real Zuli product search (grounding) — intent-aware engine ----------
// Ported from Zuli's own smartSearch + recommendationEngine so Dia understands
// price, skin/hair needs, finish, shade & occasion, and can "complete the look".
const ATTR_WORDS = [
  // skin
  "oily", "dry", "combination", "sensitive", "normal", "acne", "acne-prone", "dull",
  "dusky", "fair", "wheatish", "tan", "pigmented", "pigmentation",
  // hair
  "dry hair", "oily hair", "dandruff", "frizzy", "frizz", "hairfall", "hair fall",
  "damaged", "curly", "straight", "thin hair", "greasy",
  // finish
  "matte", "glossy", "shimmer", "satin", "dewy", "waterproof", "long lasting",
  "long-lasting", "transfer proof", "spf", "hydrating", "lightweight", "creamy", "velvet",
  // shades
  "nude", "red", "pink", "maroon", "brown", "coral", "peach", "orange", "purple",
  "wine", "berry", "mauve", "plum", "rose", "beige", "ivory", "gold", "black",
  "blue", "green", "burgundy", "magenta",
  // occasion
  "wedding", "bridal", "festive", "party", "traditional", "daily", "office", "casual",
]
const PRICE_WORDS = {
  cheap: "asc", cheapest: "asc", budget: "asc", affordable: "asc", lowest: "asc",
  economical: "asc", inexpensive: "asc", low: "asc",
  premium: "desc", luxury: "desc", luxe: "desc", expensive: "desc", costly: "desc", highend: "desc",
}

function num(s) {
  const m = String(s).replace(/,/g, "").match(/\d+/)
  return m ? parseInt(m[0], 10) : null
}

function parseIntent(raw) {
  const q = " " + String(raw || "").toLowerCase().trim() + " "
  const intent = { max: null, min: null, priceSort: null, attrs: [], core: "" }
  const mBetween = q.match(/between\s*(?:rs\.?|₹)?\s*(\d[\d,]*)\s*(?:and|to|-)\s*(?:rs\.?|₹)?\s*(\d[\d,]*)/)
  if (mBetween) { intent.min = num(mBetween[1]); intent.max = num(mBetween[2]) }
  if (intent.max == null) { const m = q.match(/(?:under|below|less than|upto|up to|within|max|maximum|only|<=?)\s*(?:rs\.?|₹)?\s*(\d[\d,]*)/); if (m) intent.max = num(m[1]) }
  if (intent.min == null) { const m = q.match(/(?:over|above|more than|min|minimum|starting|>=?)\s*(?:rs\.?|₹)?\s*(\d[\d,]*)/); if (m) intent.min = num(m[1]) }
  if (intent.max == null && intent.min == null) { const m = q.match(/(?:rs\.?|₹)\s*(\d[\d,]*)/) || q.match(/(\d[\d,]*)\s*(?:rs|rupees|inr)\b/); if (m) intent.max = num(m[1]) }
  for (const w in PRICE_WORDS) { if (q.indexOf(" " + w + " ") >= 0) intent.priceSort = PRICE_WORDS[w] }
  const attrs = new Set()
  ATTR_WORDS.forEach((a) => { if (q.indexOf(a) >= 0) attrs.add(a) })
  intent.attrs = [...attrs]
  intent.core = q.replace(/[₹<>=]/g, " ").replace(/\d[\d,]*/g, " ").split(/\s+/).filter(Boolean).join(" ").trim()
  return intent
}

function textOf(p) {
  return [
    p.name, p.brand, p.category, p.subcategory, p.badge, p.color, p.desc,
    (p.keywords || []).join(" "), (p.tags || []).join(" "),
    (p.shades || []).map((s) => (typeof s === "string" ? s : s && s.name)).join(" "),
  ].filter(Boolean).join(" ").toLowerCase()
}

function shape(p) {
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    mrp: p.mrp,
    discountPct: p.mrp && p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0,
    category: p.category,
    subcategory: p.subcategory,
    brand: p.brand || undefined,
    badge: p.badge || undefined,
    bestseller: !!p.bestseller,
    image: p.image || undefined,
    shades: p.shades && p.shades.length ? p.shades : undefined,
  }
}

function searchProducts({ query = "", category, concern, maxPrice, minPrice, limit = 5 }) {
  const intent = parseIntent([query, concern].filter(Boolean).join(" "))
  const max = maxPrice != null ? Number(maxPrice) : intent.max
  const min = minPrice != null ? Number(minPrice) : intent.min
  const cat = category ? String(category).toLowerCase() : ""
  const coreTokens = intent.core.split(/\s+/).filter((t) => t.length > 2)
  const attrs = concern ? [...new Set([...intent.attrs, String(concern).toLowerCase()])] : intent.attrs

  const scored = []
  for (const p of PRODUCTS) {
    const price = Number(p.price)
    if (max != null && price > max) continue
    if (min != null && price < min) continue
    if (cat && !`${p.subcategory || ""} ${p.category || ""} ${p.name || ""}`.toLowerCase().includes(cat)) continue
    const hay = textOf(p)
    let s = 0
    for (const a of attrs) {
      if (hay.includes(a)) s += 120
      else { const head = a.split(/[\s-]/)[0]; if (head.length > 3 && hay.includes(head)) s += 60 }
    }
    for (const w of coreTokens) if (hay.includes(w)) s += 8
    if (p.bestseller) s += 20
    if (p.mrp && price && p.mrp > price) s += Math.min(30, Math.round((1 - price / p.mrp) * 60))
    if (attrs.length === 0 && coreTokens.length === 0 && (max != null || min != null)) s += 10 // pure price browse
    if (s > 0) scored.push({ p, s, price })
  }
  scored.sort((a, b) => {
    if (intent.priceSort === "asc" && a.price !== b.price) return a.price - b.price
    if (intent.priceSort === "desc" && a.price !== b.price) return b.price - a.price
    return b.s - a.s
  })
  return scored.slice(0, Math.min(limit, 8)).map(({ p }) => shape(p))
}

// "Complete the look" cross-sell — ported from Zuli's recommendationEngine
const RECO_MAP = {
  Primer: ["Foundation", "Concealer", "Compact Powder", "Makeup Fixer", "Blush"],
  Foundation: ["Primer", "Concealer", "Compact Powder", "Blush", "Makeup Fixer"],
  Concealer: ["Foundation", "Primer", "Compact Powder", "Blush"],
  "Compact Powder": ["Foundation", "Primer", "Concealer", "Blush", "Makeup Fixer"],
  Blush: ["Highlighter", "Compact Powder", "Makeup Fixer"],
  Highlighter: ["Blush", "Compact Powder"],
  Eyeshadow: ["Eyeliner", "Mascara", "Kajal"],
  Eyeliner: ["Mascara", "Kajal", "Eyeshadow"],
  Mascara: ["Eyeliner", "Kajal", "Eyeshadow"],
  Kajal: ["Mascara", "Eyeliner", "Eyeshadow"],
  "Makeup Fixer": ["Foundation", "Compact Powder", "Primer"],
  Necklace: ["Bhaubali Earrings", "Kaan Chain", "Hair Accessories", "Maang Tikka"],
  "Rani Haar": ["Bhaubali Earrings", "Hair Accessories", "Kalire", "Nath"],
  Kalire: ["Necklace", "Hair Accessories"],
  "Bhaubali Earrings": ["Necklace", "Kaan Chain"],
  "Hair Accessories": ["Necklace", "Bhaubali Earrings"],
  Facewash: ["Sunscreen", "Face Serum", "Moisturizer", "Face Cream"],
  "Face Serum": ["Facewash", "Sunscreen", "Moisturizer"],
  Sunscreen: ["Facewash", "Face Serum", "Moisturizer"],
  Moisturizer: ["Facewash", "Sunscreen", "Face Serum"],
}

function completeTheLook({ productId, productName, limit = 4 }) {
  let base = null
  if (productId != null) base = PRODUCTS.find((p) => String(p.id) === String(productId))
  if (!base && productName) base = PRODUCTS.find((p) => String(p.name).toLowerCase().includes(String(productName).toLowerCase()))
  if (!base) return []
  const wanted = RECO_MAP[base.subcategory] || []
  const scoreC = (c) => {
    if (c.id === base.id) return -1
    let s = 0
    if (wanted.includes(c.subcategory)) s += 100
    else if (c.subcategory === base.subcategory) s += 50
    else if (c.category === base.category) s += 30
    else return 0
    if (base.brand && c.brand && base.brand === c.brand) s += 20
    if (Math.abs(Number(c.price) - Number(base.price)) <= Number(base.price) * 0.3) s += 15
    if (c.bestseller) s += 10
    return s
  }
  const ranked = PRODUCTS.map((c) => ({ c, s: scoreC(c) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
  const seen = new Set(), out = []
  for (const { c } of ranked) {
    if (seen.has(c.subcategory)) continue
    seen.add(c.subcategory)
    out.push(shape(c))
    if (out.length >= Math.min(limit, 6)) break
  }
  return out
}

const tools = [
  {
    type: "function",
    function: {
      name: "searchProducts",
      description:
        "Search the real Zuli catalog for products matching what the customer wants — concern/skin type, category, finish, shade, occasion, and budget. ALWAYS call this before recommending any product. Returns real items with image, price & discount.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "what the customer wants in natural language, e.g. 'matte lipstick for wedding under 300' or 'oil control facewash'" },
          category: { type: "string", description: "optional category/subcategory filter: facewash, sunscreen, serum, moisturiser, lipstick, necklace, bra, etc." },
          concern: { type: "string", description: "optional skin/hair concern or attribute, e.g. oily, dry, acne, pigmentation, dandruff, matte, waterproof, bridal" },
          maxPrice: { type: "number", description: "optional max price in INR" },
          minPrice: { type: "number", description: "optional min price in INR" },
          limit: { type: "number", description: "max results (default 5)" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "completeTheLook",
      description:
        "Given a product the customer likes or added, suggest matching Zuli products to complete the look (e.g. foundation -> primer, concealer, compact; necklace -> earrings, maang tikka). Use for cross-sell or 'what goes with this'.",
      parameters: {
        type: "object",
        properties: {
          productId: { type: "number", description: "id of the base product if known" },
          productName: { type: "string", description: "name (or part) of the base product if id unknown" },
          limit: { type: "number", description: "max suggestions (default 4)" },
        },
      },
    },
  },
]

// ---------- Chat endpoint ----------
const app = express()
app.use(express.json())
app.use(express.static(".")) // serves index.html (the full Dia app) at /

// Allow the app (even opened from a file://) to reach this backend
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*")
  res.header("Access-Control-Allow-Headers", "Content-Type")
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
  if (req.method === "OPTIONS") return res.sendStatus(200)
  next()
})

// Health check so the app can auto-detect that Dia's brain is live
app.get("/health", (req, res) => res.json({ ok: true, model: ACTIVE_MODEL, hasKey: !!process.env.AI_API_KEY }))

// Lists the model IDs your API key can actually use (handy for debugging a 404)
app.get("/models", async (req, res) => {
  try {
    const list = await client.models.list()
    const ids = (list && list.data ? list.data : []).map((m) => m.id).sort()
    res.json({ count: ids.length, models: ids })
  } catch (e) {
    res.status(500).json({ error: String(e && e.message ? e.message : e) })
  }
})

app.post("/chat", async (req, res) => {
  if (!process.env.AI_API_KEY) {
    return res.status(500).json({
      error: "AI_API_KEY is not set on the server. Add it in your host's Environment settings and redeploy.",
      code: "NO_KEY",
    })
  }
  try {
    const history = Array.isArray(req.body.messages) ? req.body.messages : []
    const messages = [{ role: "system", content: SYSTEM }, ...history]
    let lastProducts = []

    for (let step = 0; step < 4; step++) {
      const r = await createCompletion(messages)
      const m = r.choices[0].message
      messages.push(m)

      if (m.tool_calls && m.tool_calls.length) {
        for (const tc of m.tool_calls) {
          let args = {}
          try { args = JSON.parse(tc.function.arguments || "{}") } catch {}
          let result
          if (tc.function.name === "searchProducts") result = searchProducts(args)
          else if (tc.function.name === "completeTheLook") result = completeTheLook(args)
          else result = { error: "unknown tool" }
          if (Array.isArray(result)) lastProducts = result
          messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(result) })
        }
        continue // let the model read tool results and reply
      }
      return res.json({ reply: m.content, products: lastProducts })
    }
    res.json({ reply: "Sorry bestie, please try that again 💖", products: [] })
  } catch (e) {
    console.error(e)
    const status = e && (e.status || e.statusCode)
    const retryable = status === 429 || status === 500 || status === 503
    res.status(retryable ? 503 : 500).json({
      error: retryable
        ? "Dia's AI is a bit busy right now (server overloaded) \u2014 please try again in a moment."
        : String(e && e.message ? e.message : e),
      retryable,
    })
  }
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`Dia's brain running on http://localhost:${PORT}`)
  if (!process.env.AI_API_KEY) {
    console.warn("\u26a0\ufe0f  AI_API_KEY is NOT set \u2014 Dia will stay in demo mode. Set it in your host's environment variables to go AI Live.")
  }
})
