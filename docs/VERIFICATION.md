# DIA 2.0 release verification and known limitations

## Final local acceptance (2026-10-18)
- **45/45 Node automated tests passed, 0 failed.** Actual real catalog + adversarial fixtures, actual loopback HTTP server, dependency-injected provider tests and reference host-cart tests.
- **22/22 Chromium browser checks passed.** Mobile 390×844, desktop 1440×1000, browser forms and persistence, shared-engine widget host fixture, reference adapter dialog, simulated microphone denial, real service-worker offline catalog mode.
- Visual inspection: mobile product result, profile dialog, expanded desktop tools/comparison/shade disclosure, and mobile website widget. Original character artwork, chocolate/cream/gold palette retained. Secondary tools do not crowd typing. Relevant text/control colors checked separately; this is not a full WCAG or assistive-technology certification.
- Final logs: docs/qa/node-results.txt, docs/qa/browser-results.txt, docs/qa/browser-results.json. QA screenshots are included. No real customer data used.

## Verification checklist
| Capability | Status | Evidence / boundary |
|---|---|---|
| Baseline audit and prioritized defects | Verified | docs/BASELINE.md, reproduced original routes/search/builder, inspected actual handlers/formulas |
| Search category, budget, brand/name, attributes, no-match | Verified locally | Real 520-record catalog and adversarial fixtures; conservative lexical matching |
| AI cannot loosen detected customer category/budget in tools | Verified locally | Adversarial provider test; server derives customer constraints independently |
| Unknown inventory is never asserted in stock | Verified locally | Explicit unavailable fixtures excluded; absent stock remains unknown |
| Standalone shopping is honest | Verified locally | View-only without adapter, no toast-only cart success |
| Product URL contract | Locally verified only | Existing product.html?id path built safely; actual live ZULI route not provided/tested |
| Variant/quantity/price/cart validation | Reference adapter verified | Browser and unit tests; **not a real ZULI cart integration** |
| Backend static isolation, validation, CORS, limiting, timeouts/errors | Verified locally | Loopback HTTP tests, adversarial/timeout/concurrency provider doubles |
| Optional profile save/load/edit/forget and AI serialization | Verified locally | Browser storage and request interception plus server context tests |
| No stored selfie diagnosis / percentages | Verified in source/UI flows | Original scoring path removed; no photo writes or uploads; local appearance estimates only |
| Routines and total budget | Verified locally | Exact price sums; no overbudget set; face routine chooses explicit SPF30+ non-body label; store variant final price still needs validation |
| Comparisons / lower-cost options / Complete the Look | Implemented, shared-core tested | Missing fields unavailable; look total includes base; complementary category map intentionally limited |
| Mobile/desktop controls and keyboard tools | Verified in tested Chromium states | Not an exhaustive screen-reader audit |
| Consent-off analytics and schema minimization | Verified locally | No events without opt-in; purchase assertions rejected; client metrics untrusted |
| Voice permission-error fallback | Simulated boundary verified | Browser recognition test double; no claim of real speech accuracy |
| Offline PWA catalog discovery | Verified in Chromium | Actual service worker/cache; physical install/update on iOS/Android not tested |
| Live AI provider replies, Hindi/Hinglish quality/safety | **External acceptance required** | No valid key supplied; tests use explicit provider doubles only |
| Live ZULI cart, inventory, checkout, purchase attribution | **Blocked: integration absent** | Host/cart schemas, authoritative API, staging credentials not supplied |
| Product image hosting | **Unverified external assets** | Images not included; browser tests block external requests and use fallback |
| Photo shade accuracy across people/devices | **Not validated / no accuracy claim** | Approximate sampled image color can be affected by background, lighting and camera; not face detection, diagnosis or measurement |
| Physical-device voice/microphone/speech vendor privacy | **Untested externally** | Browser/device support and third-party recognition behavior vary |
| Dependency advisory / live registry audit | **Not performed** | Original dependency constraints preserved; run release security review with your registry |

## Known limitations and deliberate scope boundaries
1. No live price/stock API or actual ZULI cart implementation is present. Keep default View-only mode until staging integration is implemented and verified. No payment or checkout code was invented.
2. Catalog skin/concern tags are seller enrichment, not clinical proof. Some existing tags are questionable. Merchant review is required before treating them as strong suitability evidence. No ingredient-safety/pregnancy/allergy guarantees.
3. Product search is conservative lexical/structured matching, not semantic search. Unknown spellings or unsupported languages/categories may return no match. Local catalog mode is not a general AI model. Live provider language quality still needs testing.
4. Free-form model prose can still be wrong. Tool eligibility and cart checks are deterministic, but this is not a claim of solved prompt injection or hallucination. Do real model red-team/beauty-safety testing before broad deployment.
5. Preferences live only on the current device/origin. No accounts, cloud storage or cross-device memory. Old unconfirmed automatic/photo-derived aliases are cleared rather than silently confirmed. No conversations are persisted.
6. Analytics is an opt-in minimal event log, not a revenue dashboard. No reliable purchase event exists. No increased-sales claim.
7. Rate limits are per-process; public API is not customer authentication. Edge/shared abuse protection, HTTPS, spend caps, trusted proxy configuration and operational monitoring are production responsibilities.
8. The original framework/identity and practical components were retained; browser-side provider keys, fake cart success, clinical-looking photo scores, unsafe static serving, brittle builder paths, duplicate ranking, and uncontrolled retries were removed intentionally. Root file-open usage now gives HTTP startup instructions; offline use is through the installed/cached PWA.
9. No clean registry download or live dependency advisory audit was required/performed here; supplied installed dependencies ran all tests. package-lock is included and kept in sync with package metadata. Confirm npm ci in your deployment environment.

## Fixed issues observed during development
The first keyboard-menu test failed (focus remained outside tools), and an intermediate orchestration test failed when a greeting accidentally triggered a product-query override. Both defects were repaired and the full suite rerun. Visual QA removed duplicate shade entry points and raised secondary type sizes. No final failing/untested external behavior is relabelled as verified.
