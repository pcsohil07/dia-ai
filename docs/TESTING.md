# Reproducible tests and boundaries

## Node suite (no external services)
```
npm ci
npm run build
npm test
```
Built-in node:test, no new runtime dependencies. Uses the actual 520-record catalog and small adversarial fixtures. Runs shared engine, pricing/availability/variants, routine totals, comparison/look, profile sanitization/context relevance, quote/add adapter validation, real loopback Express HTTP security/routes and ESM builder checks. AI functions are dependency-injected test doubles for orchestration, timeout and failure checks—not real model results. Cart adapter is a reference test double—not actual ZULI cart persistence.

## Optional browser suite
Requires Playwright (development-only test tool) and a local Chromium binary. It is not needed for production. In this review the environment already supplied both; no dependency download was required. On your development machine, install the development-only tool with `npm install --no-save --package-lock=false playwright@1.63.0`, then use your approved Chromium binary via CHROMIUM_PATH. The reviewed environment used Playwright 1.63.0. This is optional test tooling, not a production dependency.

Terminal 1:
```
PORT=8770 ALLOWED_ORIGINS=http://127.0.0.1:8770 node server.js
```
Terminal 2:
```
DIA_TEST_URL=http://127.0.0.1:8770 CHROMIUM_PATH=/path/to/chromium npm run test:ui
```

Optional environment DIA_QA_OUTPUT selects screenshot/results directory; default docs/qa. Tests exercise 390x844 mobile and 1440x1000 desktop, real browser form persistence/edit/forget, category results, routines, comparison, keyboard menu/Escape, photo disclosures, consent-off tracking, escaped provider text, fallback, website widget and real service-worker offline catalog mode. Provider/voice/cart boundary doubles are clearly labelled. External product image requests are blocked so there is no unsupported live-assets claim. Source artwork/emoji fallbacks remain visible.

Early regression runs found a keyboard focus issue (fixed by focusing menu tools after keyboard open). Visual QA found redundant shade entry points, small secondary text, and transient screenshot animation clipping; removed duplication, raised type sizes and used reduced-motion captures. No final critical test failures may be hidden; final counts and release boundaries are in docs/VERIFICATION.md and docs/qa results.

The mobile static DOM snapshot is only a temporary QA capture input, NOT an alternate application. It is not served by Express and is excluded from the release ZIP; actual application screenshots are included. Screenshots are evidence for reviewed states, not exhaustive accessibility certification. No assertions of Android/iOS voice quality, live inventory, checkout, real provider accuracy or real cart success are made.
