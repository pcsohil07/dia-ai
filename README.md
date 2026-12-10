# DIA 2.0 — Digital Intelligence Assistant
## ZULI Beauty Guide · Chocolate Luxe

A mobile-first visual refresh of the supplied DIA project, using the existing Chocolate Luxe palette as a starting point. The welcome, standalone chat, composer, suggestions, tools, product cards and light theme have been polished; the separate website widget retains its original styling. The original character, interface structure, theme switch, voice components, shade exploration, website widget and PWA remain. Search is now shared, security hardened, and shopping states honest.

## Quick start
Requires Node.js 20+ and npm.

```sh
npm ci
npm run build
npm test
npm start
```
Open http://localhost:3000. Without a key, real catalog discovery, optional profile, budget routines, comparisons, complete-the-look and offline catalog guide work. This mode is not a general-purpose AI model.

For live AI, copy `.env.example` to a private `.env`, replace placeholders, and run:

```sh
node --env-file=.env server.js
```

`npm start` uses environment variables already supplied by your shell/host; it does not automatically load `.env`. Never publish `.env`. Default provider: Groq OpenAI-compatible endpoint, `llama-3.3-70b-versatile`. Other compatible providers require their own AI_BASE_URL, AI_MODEL and key. No provider credentials were supplied or live provider replies tested during this upgrade.

## Shopping and inventory — important
This ZIP does not include the ZULI cart implementation, product page, checkout, image assets, or authoritative inventory API. Standalone cards default to **View product**, using the existing route contract `product.html?id=...`. The actual live route and image hosting must be confirmed by the store owner. No fake success notification remains. No duplicate local cart or payment implementation was added.

A real cart can be connected with the explicit host-owned adapter in [docs/CART-INTEGRATION.md](docs/CART-INTEGRATION.md). Adapter behavior is tested using a reference test double, **not a live store cart**.

## Documentation
- [Initial audit and confirmed defects](docs/BASELINE.md)
- [Architecture, route compatibility and configuration](docs/ARCHITECTURE.md)
- [Cart integration contract](docs/CART-INTEGRATION.md)
- [Catalog source / refresh process](docs/CATALOG.md)
- [Security changes and remaining operational requirements](docs/SECURITY.md)
- [Testing and verification boundaries](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Privacy-conscious analytics](docs/ANALYTICS.md)
- [Known limitations / verification checklist](docs/VERIFICATION.md)
- [Changed files and rationale](docs/CHANGES.md)

## Structure
```
server.js             Provider/environment wiring; compatible /chat API
lib/app.js            Express app, validation, public routes, tool orchestration
public/               ONLY web-served app files
  core.js             One search/profile/routine/comparison/look engine (Node + browser)
  cart.js             Verified host adapter boundary; never a separate cart
  catalog.js          Generated snapshot of the real 520-product catalog
  legacy.js           Original renderer, concern guidance, bilingual helpers, wiring
  app.js              Profile controls, safe AI connection, shopping UI, analytics consent
  voice.js / mic.js    Retained browser voice implementation with safer lifecycle
  shade.js            Approximate local colour exploration; no clinical scores or saved guesses
  index.html          Original layout and character artwork, extracted scripts
site/dia.js           Updated drop-in website widget; shared core dependencies
zuli_products.json    Product source export (snapshot; not live inventory)
build-catalog.js      ESM catalog validator/generator, configurable paths
tests/               Built-in Node tests + optional Playwright browser QA
```

Do not open the root index file as the application; run the server. The root file now gives explicit startup instructions. Installed PWA offline mode retains catalog discovery but never claims live AI, current prices or stock.
