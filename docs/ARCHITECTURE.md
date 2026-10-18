# Architecture, configuration and compatibility

## Preserved stack
Node ESM, Express and the existing OpenAI SDK. No React/Next/framework migration. The original renderer, avatar artwork, Chocolate Luxe layout, theme, voice and waveform components were extracted rather than replaced. Existing catalog records were not fabricated or replaced. `core.js` is a dependency-free shared module loaded by Node for server tools and by both browser surfaces for local discovery.

## API contracts
| Route | Input | Output / compatibility |
|---|---|---|
| GET / | — | public/index.html only |
| POST /chat | `{messages:[{role:'user'|'assistant',content}],profile?}` | Compatible `{reply,products}`; optional `structured` for routine/look/comparison tools |
| GET /health | — | `{ok,hasKey,mode,catalogVersion,inventory}`; hasKey means configured, NOT provider verified. Public model name removed. |
| GET /models | — | Intentionally 404; provider enumeration removed |
| GET /search | q, optional category/brand/maxPrice/limit | `{confidence,products,reason}` |
| GET /products/:id | conservative alphanumeric/underscore/hyphen ID | `{product,inventory:'not-live',priceSource:'catalog-snapshot',cartIntegrationRequired:true}` |
| POST /routine | type? ('skincare'/'makeup'), totalBudget?, profile? | products, steps, total, complete, reason; no overbudget set |
| POST /compare | ids (2–3 distinct real IDs), profile? | product comparisons; missing values null/empty |
| POST /complete-look | productId or exact productName, totalBudget?, limit?, profile? | baseProduct, products, total (including base), reason |
| POST /events | documented privacy-limited schema | `{accepted}`; false when analytics disabled/no sink |
| GET /dia-widget.js | — | maintained site/dia.js |

Legacy clients posting messages continue working. System/developer/tool roles and unsupported keys now return 400 intentionally. At most 16 messages; content <=3,000 characters each; total <=16,000; JSON body <=48KB. Browser clients retain at most 10 turns / 14,000 characters and keep chats in memory only. Provider reply is bounded and treated as untrusted text.

## Discovery pipeline
1. Normalize query and known catalog category aliases; parse numeric min/max, structured preferences, finish, shade, brand/name tokens.
2. Hard gate category, explicit brand, price, explicit unavailable flags, requested supported attributes. Reject malformed/missing/nonpositive prices.
3. Skin-only discovery stays within skincare subcategories. Sensitive requests require explicit catalog sensitive tags (not proof of allergy safety). Structured concerns must match catalog concerns.
4. Non-stop query tokens must match real product text. Popularity adds a small tie-break ONLY after relevance eligibility.
5. Return strong / alternative / none. Never fill with random bestsellers. Conservative matching favors honesty over recall; no embeddings or language-model guessing of absent attributes.
6. Routines choose lowest-price eligible items in distinct required steps. No complete budget fit => no selected set and an explicit minimum/limitation. Existing products can be retained; makeup steps are optional. Whole selected basket respects the total budget.
7. Complete-the-look reuses discovery, uses a bounded category map, never repeats base category, includes base in total, returns no random same-category substitutions.

`brand` is missing for many cosmetics in the source. Explicit query brand tokens must match the name; a brand property is not fabricated. Size/shade variants are retained verbatim. Prices for other variants can differ; cart quote validation remains authoritative.

## Confirmed profile schema
```
version: 2
languagePreference: null | en | hi | hinglish
skinType: null | oily | dry | normal | combination | sensitive
skinConcerns: allowed catalog concerns[]
sensitivityPreference: null | yes | no | unsure
budgetPreference: null | positive number
preferredBrands: string[] (sanitized; available to host integration)
confirmed: boolean
updatedAt: ISO string or null
```
Only voluntary profile-form submission sets `confirmed:true`. Legacy `diaMemory` aliases and photo guesses are cleared, not silently promoted. Saved only on current device/origin as `diaProfileV2`. Edit, Skip, Forget controls present. Forget removes profile, legacy memory and metrics consent; clears live history/temporary context. Existing visible chat is not erased. History is not persisted. No raw photo is stored. Non-skincare requests do not receive unrelated saved skin fields.

## Environment
See `.env.example`. Existing AI_API_KEY / AI_BASE_URL / AI_MODEL / PORT preserved. AI_MODEL_FALLBACK was removed: bounded single-provider execution avoids layered retries; failure leads to honest catalog fallback. New config: ALLOWED_ORIGINS, AI_PROVIDER_TIMEOUT_MS, REQUEST_DEADLINE_MS, AI_MAX_CONCURRENT, AI_RATE_LIMIT, RATE_WINDOW_MS, optional TRUST_PROXY_HOPS, ANALYTICS_ENABLED. Catalog CLI uses CATALOG_SOURCE and CATALOG_OUTPUT. No browser credential configuration remains.
