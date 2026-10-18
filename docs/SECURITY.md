# Security changes and remaining deployment duties

## Implemented and tested
- Dedicated `public/` static root. Backend, prompt, root catalog export, package files, environment files, dependency directory and internal modules are not publicly routable. The generated catalog is intentionally public product data.
- Explicit CORS allowlist. Unapproved Origin including `null` is rejected. CORS is NOT authentication: scripts/curl without Origin can still reach this public guide API.
- Only user/assistant roles and role/content keys accepted. No client system/developer/tool messages. Limits: 48KB body, 16 messages, 3,000 characters/message, 16,000 total; final user turn required. Query fields/IDs/prices/types bounded.
- IP-based bounded in-memory rate buckets; X-Forwarded-For ignored by default. Configurable known-proxy hop setting only when infrastructure guarantees it. Rate map capped; expiry cleanup. Global concurrency cap and overall deadline; provider SDK has timeout, no automatic retries. Tool loop <=4 rounds / <=4 calls per round.
- No provider models endpoint. Health discloses configuration/guide status, not secrets or public model enumeration.
- Provider errors/stacks/key details never returned to shoppers. Operational logs include status and a conservative code, not provider error text or conversations. Usage logs are opt-in and limited to the analytics schema.
- Prompt instructions distinguish customer/profile/catalog data from trusted instructions. Strict tool allowlist covers read-only discovery/routines/comparison/look; NO AI tool can add to cart, change price, buy or access arbitrary URLs/files.
- Provider output is escaped as text with restricted bold/line-break formatting. Product strings escaped or assigned via textContent. URLs restricted to http(s). Photo colour swatches require validated hex data. CSP forbids script evaluation/inline script; existing dynamic inline STYLES remain allowed for the retained theme/widget. Security headers set (nosniff, referrer, framing/permissions).
- Keys remain server-side environment variables. Removed browser apiKey/direct-Gemini mode. `.env.example` has placeholders only; real credentials were not supplied or overwritten.
- No raw selfie upload/storage. Explicit optional local shade exploration only. No percentage scores, diagnosis, automatic photo profile writes or silent chat-based profiling.

## Not a guarantee / operational obligations
- Prompt injection can affect language-model prose. Deterministic search constraints and host cart checks are the enforcement boundary; prompts alone are not security. Live provider hallucination/safety evaluation is still required before broad launch. Do not treat free-form AI prose as an authoritative product/inventory or medical claim.
- The guide API is public, not an authenticated customer/admin service. For production paid-model use, add WAF/bot controls, provider spend caps, observability and an appropriate server-side session/auth layer if your threat model needs it. Never embed a shared secret in public JavaScript as “authentication.”
- In-memory rate limits are per process, not distributed. Multi-instance deployment requires an edge/shared rate limiter and concurrency/spend budget. Document proxy topology rather than blindly enabling trust proxy.
- No dependency vulnerability advisory scan against a live registry was performed (no network/credentials required for local work). Original dependency constraints were retained; run your registry's audit and upgrade policy before release. Lockfile is included for reproducible npm ci, not a claim of zero CVEs.
- Serve HTTPS. Keep the provider URL/config under operator control; never expose a config-writing API. Configure CSP/image origins in lib/app.js if hosting approved product images elsewhere. Parent store CSP is owned by the store and must be reviewed separately.
- A real host cart backend must enforce session authorization, CSRF, current stock/price, quote integrity/expiry, idempotency and atomic updates. The browser adapter is not a replacement for those checks.
- HTTPS, physical-device voice/camera permission behavior, store routes, images, actual provider behavior, third-party speech-service policies and merchant product tag accuracy remain external acceptance checks.
