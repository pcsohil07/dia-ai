# DIA 2.0 initial baseline

Inspection date: 2026-10-18. Source: supplied dia.zip, fully extracted including its dependencies. Original code preserved outside the delivery workspace during development.

## Existing architecture and contracts
- Node ESM (`type: module`), Express 4, OpenAI SDK 4; no framework migration needed.
- `server.js`: GET /health => {ok,model,hasKey}; GET /models => provider model enumeration; POST /chat {messages:[{role,content}]} => {reply,products}.
- Groq defaults in code; README incorrectly describes Gemini defaults. AI_API_KEY, AI_BASE_URL, AI_MODEL, AI_MODEL_FALLBACK, PORT are existing config.
- `index.html`: inline 520-product catalog, help-first bilingual rule engine, chat rendering; appended AI connector, theme, microphone, live talk, waveform, automatic memory, selfie formulas, PWA, shade exploration scripts.
- `site/dia.js`: embedded widget; serverUrl /chat contract, optional legacy client-side Gemini key configuration, offline keyword engine, host product array. Product route `product.html?id=...`.
- Widget calls host `addToCart(id,name,price,mrp,image,quantity)` and optional updateCartUI. Host implementation, cart schema, checkout, inventory API, product page, and source images are NOT included. No safe way to verify actual cart mutations from this ZIP.
- `zuli_products.json`: 520 records, structured skinType/concern, names, prices, images, optional sizes/shades. No authoritative live inventory connection. Includes multiple third-party product brands sold by ZULI; do not describe every item as ZULI-manufactured.
- `build-catalog.js`: hardcoded /data/zuli source paths and /data/out output; CommonJS require in ESM package.
- manifest/sw: install shell; network-first offline UI; never cache chat API. Voice depends on browser SpeechRecognition / speechSynthesis and browser/vendor services.

## Independently confirmed defects (priority order)
P0: Isolated actual backend search returned jewelry for `zzzznonexistent`; facewash query mixed powder/nose strips/sunscreen; generic sensitive-skin query included toothbrush/handkerchiefs/hair remover. Popularity/discount can qualify irrelevant products. Structured skinType/concern unused in backend scoring.
P0: Standalone plus click handler only invokes showToast; no cart writes. Widget assumes a nonthrowing addToCart equals success and does not resolve variants.
P0: Running original backend on loopback with placeholder key: /server.js, /dia_prompt.txt, /package.json each HTTP 200. /health from unapproved Origin returns Access-Control-Allow-Origin: *. No rate limiter; accepts unvalidated message roles/history; repeated provider retries can outlive frontend abort.
P1: Selfie code calculates oil/hydration/redness from RGB/brightness, saves inferred skin type automatically. No validated model or face detection.
P1: Automatic chat substring learning writes localStorage diaMemory without confirmation; inconsistent skin/skinType and concern/lastConcern. AI connector sends recent messages only.
P1: `node build-catalog.js` reproduces ReferenceError: require is not defined in ES module scope.
P1: Standalone and backend embed separate product copies. Catalog is a refreshable snapshot, not live inventory.
P1: Mobile 390px preview: composer crowded with call, mic, shade and camera; input placeholder truncated. Developer key/setup text visible to shoppers.

## Baseline tests and boundaries
- Original demo: local Chromium at 390x844 and 1440x1000; direct facewash <=200 produces facewash cards; no uncaught page errors or page-level horizontal overflow at tested sizes.
- Direct backend search logic exercised separately without provider access.
- Original server probes and builder failure reproduced locally.
- Live provider replies, actual inventory/cart/checkout, device microphone permissions, Hindi speech quality, installed PWA on physical devices NOT tested. No credentials supplied. External product images not verified (local browser test blocked external requests).
