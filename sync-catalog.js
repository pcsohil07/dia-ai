/* Sync Zuli storefront products.js (products + under99Products) into dia/zuli_products.json
   while preserving existing Dia enrichment fields (brand, finish, skinType, concern, tags). */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const zuliProductsPath = process.argv[2] || path.resolve("../zuli/products.js");
const diaJsonPath = process.argv[3] || path.resolve("./zuli_products.json");

const jsCode = fs.readFileSync(zuliProductsPath, "utf8");
const ctx = {
  window: {},
  document: {
    getElementById: () => null,
    addEventListener: () => {},
    querySelector: () => null,
    createElement: () => ({}),
  },
};
vm.runInNewContext(jsCode + "\nthis.__products = products; this.__under99 = typeof under99Products !== 'undefined' ? under99Products : [];", ctx);

const existing = JSON.parse(fs.readFileSync(diaJsonPath, "utf8"));
const existingById = new Map(existing.map((p) => [String(p.id), p]));

const merged = [];
const seen = new Set();

for (const raw of [...ctx.__products, ...ctx.__under99]) {
  if (!raw || raw.id == null || !raw.name) continue;
  const k = String(raw.id);
  if (seen.has(k)) continue;
  seen.add(k);
  const prev = existingById.get(k) || {};
  merged.push({
    ...prev,
    id: raw.id,
    name: raw.name,
    price: raw.price,
    ...(raw.mrp != null ? { mrp: raw.mrp } : {}),
    category: raw.category || prev.category,
    subcategory: raw.subcategory || prev.subcategory,
    ...(raw.desc ? { desc: raw.desc } : {}),
    ...(raw.bestseller != null ? { bestseller: raw.bestseller } : {}),
    ...(raw.badge ? { badge: raw.badge } : {}),
    ...(raw.image ? { image: raw.image } : {}),
    ...(Array.isArray(raw.shades) && raw.shades.length ? { shades: raw.shades } : {}),
    ...(Array.isArray(raw.sizes) && raw.sizes.length ? { sizes: raw.sizes } : {}),
    ...(raw.inStock !== undefined ? { inStock: raw.inStock } : {}),
  });
}

fs.writeFileSync(diaJsonPath, JSON.stringify(merged, null, 2) + "\n", "utf8");
console.log(`Synced ${merged.length} products (was ${existing.length}) into ${diaJsonPath}`);
