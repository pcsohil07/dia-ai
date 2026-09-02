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

// ---------- Real Zuli product search (grounding) ----------
const CONCERN_KW = {
  oily: ["oil", "oily", "oil-control", "oil control", "sebum", "matte", "mattifying"],
  dry: ["dry", "hydrat", "moistur", "nourish", "cream"],
  acne: ["acne", "pimple", "blemish", "salicylic", "tea tree", "anti-acne", "neem"],
  pigmentation: ["pigment", "dark spot", "spot", "tan", "vitamin c", "brighten"],
  dull: ["dull", "glow", "radiance", "brighten"],
  sensitive: ["sensitive", "gentle", "soothing", "aloe", "mild"],
  aging: ["aging", "ageing", "wrinkle", "fine line", "retinol", "firm"],
}

function scoreProduct(p, { concern, query }) {
  const hay = `${p.name || ""} ${p.desc || ""} ${p.subcategory || ""} ${p.category || ""}`.toLowerCase()
  let s = 0
  if (p.bestseller) s += 2
  const disc = p.mrp && p.price ? (p.mrp - p.price) / p.mrp : 0
  s += disc * 2
  if (concern && CONCERN_KW[concern]) for (const kw of CONCERN_KW[concern]) if (hay.includes(kw)) s += 3
  if (query) for (const w of query.toLowerCase().split(/\s+/)) if (w.length > 2 && hay.includes(w)) s += 1
  return s
}

function searchProducts({ query = "", category, concern, maxPrice, limit = 5 }) {
  let list = PRODUCTS.slice()
  if (maxPrice) list = list.filter((p) => Number(p.price) <= Number(maxPrice))
  if (category) {
    const c = category.toLowerCase()
    list = list.filter((p) =>
      `${p.subcategory || ""} ${p.category || ""} ${p.name || ""}`.toLowerCase().includes(c)
    )
  }
  list.sort((a, b) => scoreProduct(b, { concern, query }) - scoreProduct(a, { concern, query }))
  return list.slice(0, Math.min(limit, 8)).map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    mrp: p.mrp,
    discountPct: p.mrp && p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0,
    category: p.category,
    subcategory: p.subcategory,
    bestseller: !!p.bestseller,
    shades: p.shades && p.shades.length ? p.shades : undefined,
  }))
}

const tools = [
  {
    type: "function",
    function: {
      name: "searchProducts",
      description:
        "Search the real Zuli catalog for products matching a concern, category, and budget. ALWAYS call this before recommending any product.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "what the customer wants, e.g. 'oil control facewash'" },
          category: { type: "string", description: "optional: facewash, sunscreen, serum, moisturiser, lipstick, etc." },
          concern: {
            type: "string",
            description: "optional skin concern",
            enum: ["oily", "dry", "acne", "pigmentation", "dull", "sensitive", "aging"],
          },
          maxPrice: { type: "number", description: "optional max price in INR" },
          limit: { type: "number", description: "max results (default 5)" },
        },
        required: ["query"],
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
          const result = tc.function.name === "searchProducts" ? searchProducts(args) : { error: "unknown tool" }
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
