# Deployment

1. Use Node >=20. Upload this project WITHOUT node_modules or private environment files.
2. `npm ci && npm run build && npm test`.
3. Set the host's environment variables from `.env.example`; keep real AI_API_KEY server-only. To run catalog-only, omit it. A placeholder key will show AI configured but is not a valid live test.
4. Set exact production/development origins in ALLOWED_ORIGINS; HTTPS origins, no wildcard or trailing slash. Confirm TRUST_PROXY_HOPS only for a known reverse proxy chain. Use an edge/shared limiter for multiple replicas. Bind through your platform's assigned PORT.
5. Start with `npm start`. Health `/health` should show ok; mode is guide or ai-configured. The latter is not proof the provider can answer; perform a real authorized staging chat.
6. Serve the backend through HTTPS. No additional static root or directory listing should be configured in your reverse proxy; it must not bypass Express and expose the project directory. /models stays unavailable.
7. For website widget follow README-INTEGRATION.md; approve only expected store origins and dependency/API sources in the store's CSP. Confirm product.html?id routes and images. Keep View-only mode until actual cart quote/add integration is verified.
8. For custom frontend link/image configuration load a same-origin `config.js` BEFORE app.js (and before widget) setting window.DIA_CONFIG or window.DIA_AI. Do not add credentials. The supplied default product store base is https://zulicosmetics.com/ based on the pre-existing project; live routes/images remain unverified. If image hosting changes, adjust the server's explicit CSP image origin too.
9. Provider selection uses AI_BASE_URL and AI_MODEL. Original Groq defaults preserved; Gemini/OpenAI require their own compatible endpoint and model. Do not assume a provider is free or a model exists; verify your account.
10. Deploy catalog source and generated snapshot together, restart server, bump public/sw.js cache version for new releases. sw.js at root is a distribution mirror; keep it consistent. Installed offline shell serves a snapshot, never claims live stock/AI.
11. Monitor sanitized error counts, latency, rate limits, provider spend and no-match rate. Keep analytics off until consent/log retention is configured. Keep rollback artifact and last good catalog.
12. Release acceptance: actual provider quality/safety tests in English/Hindi/Hinglish; staging cart/stock tests if enabled; physical Android/iOS microphone/permissions; PWA install/update; product images; merchant review of concern/sensitive tags; accessibility testing with real assistive technology. None of those external tests are replaced by local mocks.

No checkout/payments, live inventory sync, cross-device memory or recurring external-service integration was introduced.
