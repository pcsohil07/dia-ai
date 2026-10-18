# Catalog and inventory source of truth

`zuli_products.json` is the supplied real 520-record product export. It is a snapshot, not a live inventory API. No supplied file established an authoritative stock service, refresh webhook, cart server or checkout API. The upgrade makes no in-stock or real-time price claims. Explicit unavailable/inStock/stock flags are excluded IF present; absent flags remain unknown.

## Rebuild
```
npm run build
node build-catalog.js --source ./exports/products.json --output ./public/catalog.js
```

Environment alternatives: CATALOG_SOURCE, CATALOG_OUTPUT; CLI flags take precedence. Paths resolve relative to the project directory, not a machine-specific /data path. Output may be `.json` for validated JSON exports; frontend normally needs `.js`. The builder is ESM and does not evaluate arbitrary products.js code. Export the complete authoritative source to JSON before building. Missing source, empty arrays, invalid/duplicate IDs, invalid required fields/prices, bad structured arrays, or malformed variants cause a nonzero exit without replacing the last good output. String size variants and object variants in the REAL source are supported.

## Refresh process
1. Obtain a complete store-owned JSON export; never scrape or invent stock/ingredients.
2. Review counts/removed records and merchant tags before accepting it. This catalog includes questionable enrichment (for example an innerwear record tagged anti-aging). Tags are discovery hints, not clinical validation. Merchant verification of skin/concern tags is a release requirement for sensitive recommendations.
3. Replace `zuli_products.json` with the validated export (keep a private versioned backup). Run build and tests.
4. Deploy source + generated `public/catalog.js` together. Restart backend to load new source.
5. Bump the service-worker cache version for each frontend/catalog release. Online shell requests use network-first; offline clients use the last cached snapshot. Tell shoppers to confirm store prices/variants.
6. Check staging product IDs, routes, images, price/variant differences and removed products.

Server and both browser surfaces share the same engine. Standalone catalog.js is generated from the root snapshot; tests assert exact equality. Website fallback uses the host's product array, so deploy the refreshed website export at the same time. Do not claim instant synchronization. Discovery does not validate current stock; cart quote/add must query the store's authoritative backend separately.

Ingredient lists, finishes, packSize and verified safety attributes are frequently missing. Comparisons mark these unavailable. Many brands appear in names but have empty brand fields; this does not justify inventing brand metadata. Product image assets are not included. Their URLs are based on the established store route and must be confirmed on staging.
