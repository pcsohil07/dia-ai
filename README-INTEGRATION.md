# DIA × ZULI website integration (2.0 migration)

Keep the existing widget script location if desired. Copy `site/dia.js`, `public/core.js`, and `public/cart.js` to the SAME public widget directory on the store. Alternatively serve the widget at your DIA backend `/dia-widget.js` and dependencies from that backend's root.

Set configuration BEFORE loading the widget (prefer a separate same-origin config JS file under a strict CSP):

```js
window.DIA_AI = {
  serverUrl: 'https://your-dia-domain.example',
  dependenciesBaseUrl: 'https://your-dia-domain.example/',
  productBaseUrl: 'https://your-store-domain.example/',
  imageBaseUrl: 'https://your-store-domain.example/',
  // Optional: store-owned confirmed preferences; not automatic cross-domain memory.
  getConfirmedProfile: () => ({version:2, confirmed:true, skinType:'oily'})
};
```

Then load `https://your-dia-domain.example/dia-widget.js` once. Configure the backend ALLOWED_ORIGINS with the EXACT store origin (scheme + host + port, no trailing slash). Store CSP must allow the backend's scripts and API connection. Do not loosen unrelated store CSP rules. Host product arrays (`window.products` or existing `products`) support local fallback using the shared engine. Without them or a reachable backend, the widget tells users guidance is unavailable; no catalog is invented.

Existing `POST /chat {messages}` -> `{reply,products}` still works; confirmed `profile` is optional. Direct provider `apiKey` and legacy `proxyUrl` modes were removed because they exposed credentials or used separate ungrounded ranking. Move those deployments to the serverUrl contract. Model auto-fallback is replaced by a bounded single configured model plus honest local fallback.

## Cart boundary
The original ZIP called `window.addToCart(id,name,price,mrp,image,1)` but did not supply the function's implementation, persistence schema, inventory check or variant contract. Calling it without throwing did NOT prove success. The upgrade therefore does not blindly call it. Default action is View product. Install `window.DIA_CART_ADAPTER` only after implementing and verifying the quote/add contract in `docs/CART-INTEGRATION.md`. No second cart is created.

Variant products in the widget go to their real product page for selection; the standalone adapter UI supports explicit shade and size selection. If no trusted adapter is present, no Add button is shown.

Validate your live product routes and assets with a staging storefront before production. This ZIP tests the widget script in a local host fixture with REAL catalog records; it does not include or test the live ZULI site. Standalone profiles are device/origin-local and do not automatically transfer to the widget's origin.
