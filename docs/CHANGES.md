# Files changed and why

The existing project was upgraded incrementally; original source catalog and character/image assets are retained. No new runtime dependency or framework was added. Exact added/modified paths are in FILES-CHANGED.txt (compared with the supplied ZIP; node_modules excluded).

| File / group | Meaningful change and reason |
|---|---|
| server.js | Existing provider/env wiring retained; imports testable Express factory; no-key startup works; no nested retries; bounded provider/server timeouts |
| lib/app.js (new) | Explicit public root, CORS, validated routes/roles/history/body, IP/concurrency limits, safe errors, bounded read-only AI tools, independently enforced customer constraints, minimal analytics |
| public/core.js (new shared module) | One relevance-first implementation for Node, standalone and widget; structured constraints, confidence/no-match, routines, comparisons, complementary items and profile sanitization |
| public/cart.js (new boundary) | Host quote/add contract; no parallel cart; exact variants, quantities, authoritative price/availability confirmation, duplicate lines and subtotal validation, safe errors/time limits |
| public/index.html | Original layout, avatar artwork, style foundation and identity preserved; inline application scripts extracted; labelled input/log, semantic send, Chocolate Luxe detail cleanup |
| public/legacy.js | Original renderer, concern education, English/Hinglish helpers and chat wiring extracted. Dead duplicate ranking/routine/quiz paths replaced with shared orchestration; fake cart handler removed; accessible options/loading announcements |
| public/app.js | Confirmed optional profile/editor/forget; safe AI serialization/context minimization; routine/compare/look/alternatives UI; real-adapter cart dialog or honest View action; accessible tools menu; opt-in feedback/events |
| public/upgrade.css | Additive Chocolate Luxe styling, mobile input space, 44px controls, keyboard focus, native dialogs, readable cards/comparisons, reduced motion |
| public/theme.js, mic.js, voice.js, wave.js | Retained original components, extracted for maintenance. Voice error/text fallback, visible/listening state, stop/end, page lifecycle cleanup, bounded restart behavior. Physical device compatibility not claimed |
| public/shade.js | Retained appearance-only shade exploration with local-only disclosures, input size/type bounds and no saved photo guesses. Skin-score script removed entirely |
| public/pwa.js, public/sw.js, root sw.js | Original install UX retained, accessible dismiss; shell assets updated/versioned; API/events excluded; namespace-scoped cache cleanup; offline catalog tested |
| public/catalog.js | Generated exact catalog snapshot; replaces separate embedded standalone copy; equality tested |
| public/manifest.json, root manifest.json | DIA acronym/guide metadata; original artwork/icons retained |
| public/*.png | Original supplied icons copied into dedicated web-served directory; not regenerated/rebranded |
| site/dia.js | Existing widget panel/layout/launcher reused, Chocolate Luxe styles; same serverUrl chat contract; shared engine/dependencies; honest host-cart boundary; no browser API key; deadlines and safe fallbacks |
| build-catalog.js | CommonJS/ESM bug and machine paths fixed; complete JSON export validation, configurable paths, atomic output, explicit failure |
| index.html (root) | Explicit development/startup entry, not another disconnected prototype. Actual app is public/index.html behind server |
| dia_prompt.txt | Existing personality/help-first language retained; reliability overrides for inventory, medical claims, confirmed context, third-party brands, structured tools and total budgets |
| package.json, package-lock.json | Version/scripts/Node engine metadata updated; original runtime dependency constraints preserved |
| .env.example (new), .gitignore | Server-only placeholder configuration documented, real env ignored, example explicitly allowed |
| tests/core.test.js, server.test.js, build.test.js | Automated real-catalog, adversarial, HTTP security, orchestration, pricing/adapter/profile/budget and ESM build regressions |
| tests/browser.cjs | Optional Chromium acceptance suite with explicit provider/cart/voice boundary doubles and actual service-worker offline check; no live-service success invented |
| README.md, README-INTEGRATION.md, docs/* | Baseline, confirmed bugs, architecture/API migration, external blocks, security, privacy, setup, deployment, catalog refresh, test results and release checklist |

Unchanged source of truth: zuli_products.json (all 520 supplied records preserved). Root artwork/icons remain for compatibility/distribution; web runtime serves copies only under public. node_modules excluded from delivery; install from the included lockfile.
