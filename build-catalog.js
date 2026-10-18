// ESM catalog refresh/validation. No scraping, evaluating website code, or machine-specific paths.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));
const flag = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
};
try {
  const src = path.resolve(
    root,
    flag("--source") || process.env.CATALOG_SOURCE || "zuli_products.json",
  );
  const dest = path.resolve(
    root,
    flag("--output") || process.env.CATALOG_OUTPUT || "public/catalog.js",
  );
  if (!fs.existsSync(src))
    throw Error(
      "Catalog source missing: " + src + ". Export the complete real catalog as JSON first.",
    );
  const data = JSON.parse(fs.readFileSync(src, "utf8"));
  if (!Array.isArray(data) || !data.length) throw Error("Catalog must be a non-empty array.");
  const ids = new Set();
  for (const [i, p] of data.entries()) {
    if (
      !p ||
      typeof p !== "object" ||
      !["string", "number"].includes(typeof p.id) ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(String(p.id)) ||
      ids.has(String(p.id))
    )
      throw Error("Invalid or duplicate product ID at record " + i);
    ids.add(String(p.id));
    if (
      typeof p.name !== "string" ||
      !p.name.trim() ||
      typeof p.category !== "string" ||
      typeof p.subcategory !== "string" ||
      typeof p.price !== "number" ||
      !Number.isFinite(p.price) ||
      p.price <= 0
    )
      throw Error("Missing name/category/subcategory or invalid price for " + p.id);
    for (const key of ["keywords", "tags", "skinType", "concern"])
      if (p[key] != null && (!Array.isArray(p[key]) || p[key].some((x) => typeof x !== "string")))
        throw Error("Invalid " + key + " for " + p.id);
    for (const key of ["sizes", "shades"])
      if (
        p[key] != null &&
        (!Array.isArray(p[key]) ||
          p[key].some(
            (v) =>
              !v ||
              (typeof v !== "object" && typeof v !== "string") ||
              (typeof v === "object" &&
                v.price != null &&
                (typeof v.price !== "number" || !Number.isFinite(v.price) || v.price <= 0)),
          ))
      )
        throw Error("Invalid variants for " + p.id);
  }
  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  const output = dest.endsWith(".json")
    ? JSON.stringify(data, null, 2) + "\n"
    : "/* Generated from verified catalog export; snapshot, not live inventory. */\nconst PRODUCTS = " +
      json +
      ";\n";
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest + ".tmp", output);
  fs.renameSync(dest + ".tmp", dest);
  console.log("Validated " + data.length + " products; wrote " + path.relative(root, dest));
} catch (e) {
  console.error("Catalog build failed: " + e.message);
  process.exitCode = 1;
}
