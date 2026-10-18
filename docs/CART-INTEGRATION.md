# Real cart integration boundary — BLOCKED pending host code

## What was supplied
Widget code calls `addToCart(id,name,price,mrp,image,1)` and optionally `updateCartUI()`. The actual implementation, localStorage/server cart shape, product route implementation, inventory and checkout are NOT in the ZIP. A nonthrowing call is not evidence of a successful cart update. No second cart was created.

Default behavior: View product on existing `product.html?id=...` contract. Configure `DIA_CONFIG.productBaseUrl` / productUrlBuilder for standalone, or `DIA_AI.productBaseUrl` / productUrlBuilder for widget. A generated URL is locally tested; the live store route itself remains unverified.

## Required host adapter (server-owned authority)
Define `window.DIA_CART_ADAPTER` BEFORE app/widget use, in a separate approved JS integration file. It must adapt the EXISTING store cart—not a parallel cart. Its API:

```js
window.DIA_CART_ADAPTER = {
  async quote({ productId, selection, quantity }) {
    // Call YOUR existing authenticated store backend, with CSRF protection if cookies are used.
    // Do NOT accept client prices or fabricate availability.
    // Return an expiring, server-signed/single-use quote for this exact variant and quantity.
    // {authoritative:true, available:true, productId, selection, quantity,
    //  currency:'INR', unitPrice:<current number>, token:<opaque string>}
  },
  async confirmPrice({ previousPrice, quote }) {
    // Optional explicit customer confirmation of price/variant change; return true/false.
    // Never silently return true without showing the changed price.
  },
  async addItem({ quoteToken, productId, selection, quantity }) {
    // Existing store backend must revalidate quote expiry, price, stock, variant, session and quantity.
    // Use the quote token as an idempotency key; merge matching variants in the existing cart.
    // Update host cart UI only after successful backend confirmation.
    // {success:true, cart:{items:[{productId, selection, quantity, unitPrice}], total:<number>}}
  }
};
```

`selection` uses canonical ordered fields `{shade?,size?}`. Both must be chosen where the catalog lists them, including one-option variants; quantity 1–10. Names must equal catalog variant names. Quote must echo the canonical selection and exact requested quantity. `cart.total` is the merchandise subtotal (sum of quantity × unitPrice), excluding taxes, shipping and coupons; adapt the store's response explicitly if it represents totals differently. Never reinterpret a grand total as a merchandise subtotal.

Standalone shows the variant/quantity dialog only when an adapter exists. Widget directs variant products to the real product page, preserving host variant UI. Simple widget products can use the adapter. Changed prices require explicit confirmPrice; otherwise an honest failure points to the store. Duplicate product/variant lines, invalid totals and missing confirmation are rejected. Success appears only after the adapter confirms the item and totals. This is a CLIENT boundary: actual authorization and atomic stock updates MUST be enforced by the host server.

Automated tests exercise a reference adapter with quantities, subtotal, variant checks, duplicate lines, unavailable quotes, price changes and malformed responses. Browser tests exercise the adapter dialog with a test double. Those tests are NOT proof of a live ZULI cart integration. No payment/checkout was added.

## To finish the actual integration
Provide the existing store addToCart implementation, backend routes/authentication/CSRF contract, product variant IDs, authoritative inventory/price endpoint and staging credentials. Verify product URL and image base. Then run staging end-to-end tests: size/shade selection, existing-line quantity increment, price changes, stock races, auth errors, refresh persistence, cart UI totals, idempotent retries. Until then remain in View product mode.
