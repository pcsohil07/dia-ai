# Dia's Brain Kit (Free Start) — now with the full connected app 💄🧠

Run ONE command and you get the complete Dia app, powered by a real AI brain + your real 520 Zuli products.
Starts 100% FREE on Google Gemini. Switch to a paid model later by changing 3 env vars.

## What's inside
- `index.html` — the full Dia app (beautiful chat UI). Served automatically by the backend.
- `server.js` — the backend (AI chat + real Zuli product search via "function calling")
- `dia_prompt.txt` — Dia's personality + rules (edit her voice here)
- `zuli_products.json` — your real 520-product catalog
- `package.json` — dependencies

## Step 1 — Get a FREE AI key (no credit card)
1. Go to https://aistudio.google.com
2. Sign in with Google → click "Get API key" → create a key.
3. Copy it.

## Step 2 — Run it
```bash
npm install
# Mac/Linux:
AI_API_KEY=YOUR_FREE_KEY npm start
# Windows (PowerShell):
$env:AI_API_KEY="YOUR_FREE_KEY"; npm start
```

## Step 3 — Open the app 🎉
Open **http://localhost:3000** in your browser.
That's it — the full Dia app loads and the header shows **“AI Live · Dia's Brain”**.
Now Dia can answer *any* question in English or Hinglish, help first, and recommend real Zuli products.

> The app auto-detects the brain. If the backend isn't running, the same app still works in **Demo mode** (fast built-in rules) — so it never breaks in front of a customer.

## (Optional) Talk to the brain directly
```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"meri skin oily hai, kya karu?"}]}'
```
You get back `{ reply, products }` — `reply` is Dia's message, `products` are real Zuli items shown as cards.

## Shifting to another model later (one line each)
| Provider | AI_BASE_URL | AI_MODEL |
| --- | --- | --- |
| Google Gemini (free) | https://generativelanguage.googleapis.com/v1beta/openai/ | gemini-2.5-flash |
| Groq (free, fast) | https://api.groq.com/openai/v1 | llama-3.3-70b-versatile |
| OpenAI (paid) | https://api.openai.com/v1 | gpt-4o-mini |

All are OpenAI-compatible, so only the key + these two values change. Example:
```bash
AI_API_KEY=YOUR_GROQ_KEY AI_BASE_URL=https://api.groq.com/openai/v1 AI_MODEL=llama-3.3-70b-versatile npm start
```

## Going live on your Zuli website/app later
- Host `server.js` (Render, Railway, a small VPS, etc.) and keep the API key on the server — never in the frontend.
- Point the app's chat at your hosted `/chat` URL (or just serve `index.html` from the same server, like it does now).
- Add rate limiting, caching, and analytics before a big launch.

## Notes
- Keep your API key on the server only — never inside index.html or any public page.
- This is a starter you can grow into the real thing.
