import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(ROOT, "zuli_products.json");

const BRAND_RULES = [
  [/^Swiss Beauty\b/i, "Swiss Beauty"],
  [/^Hilary Rhoda\b/i, "Hilary Rhoda"],
  [/^SUGAR POP\b/i, "SUGAR POP"],
  [/^MARS\b/i, "MARS"],
  [/^Lakm[eé]\b/i, "Lakmé"],
  [/^Dot\s*&\s*Key\b/i, "Dot & Key"],
  [/^WOW(?:\s+Skin\s+Science)?\b/i, "WOW Skin Science"],
  [/^The Derma Co\b/i, "The Derma Co"],
  [/^Nature's Essence\b/i, "Nature's Essence"],
  [/^Lotus Organics\+/i, "Lotus Organics+"],
  [/^Lotus(?:\s+Herbals)?\b/i, "Lotus Herbals"],
  [/^L'Or[eé]al Paris\b/i, "L'Oréal Paris"],
  [/^Clean\s*&\s*Clear\b/i, "Clean & Clear"],
  [/^Glow\s*&\s*Lovely\b/i, "Glow & Lovely"],
  [/^Mama\s*earth\b/i, "Mamaearth"],
  [/^St\.\s*Louis\b/i, "St. Louis"],
  [/^Patanjali\b/i, "Patanjali"],
  [/^Himalaya\b/i, "Himalaya"],
  [/^Garnier\b/i, "Garnier"],
  [/^Pond'?s\b/i, "Pond's"],
  [/^Sotrue\b/i, "Sotrue"],
  [/^VLCC\b/i, "VLCC"],
  [/^Nivea\b/i, "Nivea"],
  [/^Joy\b/i, "Joy"],
  [/^Riya\b/i, "Riya"],
  [/^Vaseline\b/i, "Vaseline"],
  [/^Cetaphil\b/i, "Cetaphil"],
  [/^Minimalist\b/i, "Minimalist"],
  [/^Olay\b/i, "Olay"],
  [/^BoroPlus\b/i, "BoroPlus"],
  [/^Vicco\b/i, "Vicco"],
  [/^AcneStar\b/i, "AcneStar"],
  [/^O3\+/i, "O3+"],
  [/^Blue Heaven\b/i, "Blue Heaven"],
  [/^White Tone\b/i, "White Tone"],
  [/^Elements\b/i, "Elements"],
  [/^Ayur\b/i, "Ayur"],
  [/^Everyuth\b/i, "Everyuth"],
  [/^Fem\b/i, "Fem"],
  [/^Olivia\b/i, "Olivia"],
  [/^Oxylife\b/i, "Oxylife"],
  [/^BIOFRESH\b/i, "Biofresh"],
  [/^Vaidik\b/i, "Vaidik"],
  [/^Vedic Ratna\b/i, "Vedic Ratna"],
  [/^BlackBerry\b/i, "BlackBerry"],
  [/^Logic\b/i, "Logic"],
  [/^Rosila\b/i, "Rosila"],
  [/^Rian\b/i, "Rian"],
  [/^Park Avenue\b/i, "Park Avenue"],
  [/^Armaf\b/i, "Armaf"],
  [/^Hair\s*&\s*Care\b/i, "Hair & Care"],
  [/^Dabur\b/i, "Dabur"],
  [/^Bajaj\b/i, "Bajaj"],
  [/^Keo Karpin\b/i, "Keo Karpin"],
  [/^Kesh King\b/i, "Kesh King"],
  [/^Parachute\b/i, "Parachute"],
  [/^Clinic Plus\b/i, "Clinic Plus"],
  [/^Pantene\b/i, "Pantene"],
  [/^Sunsilk\b/i, "Sunsilk"],
  [/^Dove\b/i, "Dove"],
  [/^Head\s*&\s*Shoulders\b/i, "Head & Shoulders"],
  [/^Livon\b/i, "Livon"],
  [/^Streax Professional\b/i, "Streax Professional"],
  [/^Ikin\b/i, "Ikin"],
  [/^Atisundar Zara\b/i, "Atisundar Zara"],
  [/^Honey Skin\b/i, "Honey Skin"],
  [/^Rica\b/i, "Rica"],
  [/^Sheel\b/i, "Sheel"],
  [/^Ozomax\b/i, "Ozomax"],
  [/^Pro Max\b/i, "Pro Max"],
  [/^Aeries\b/i, "Aeries"],
  [/^Dr\.\s*Care\b/i, "Dr. Care"],
  [/^KiddoCare\b/i, "KiddoCare"],
  [/^Colgate\b/i, "Colgate"],
  [/^Closeup\b/i, "Closeup"],
  [/^Jasmin\b/i, "Jasmin"],
  [/^Neeta\b/i, "Neeta"],
  [/^Whisper\b/i, "Whisper"],
  [/^Sofy\b/i, "Sofy"],
  [/^Oxyactive\b/i, "Oxyactive"],
  [/^Jockey\b/i, "Jockey"],
  [/^Kalyani\b/i, "Kalyani"],
  [/^MAASHIE\b/i, "MAASHIE"],
  [/^K LINGERIE\b/i, "K Lingerie"],
  [/^C9(?:\s+Airwear)?\b/i, "C9 Airwear"],
  [/^Saloni\b/i, "SALONI"],
  [/^J\.P\b/i, "J.P"],
  [/^Jatin\b/i, "Jatin"],
  [/^H\.R\b/i, "H.R"],
];

const COSMETIC_SUBCATS = new Set([
  "Primer",
  "Foundation",
  "Concealer",
  "Compact Powder",
  "Blush",
  "Highlighter",
  "Eyeshadow",
  "Eyeliner",
  "Mascara",
  "Makeup Fixer",
  "Strobe Cream",
  "Kajal",
  "Lipstick",
  "Sindoor",
  "Eyebrow Pencil",
  "Lip Liner",
  "Lip Balm",
  "Face Cream",
  "Sunscreen",
  "Moisturizer",
  "Body Lotion",
]);

const FINISH_RULES = [
  [/\bmatte?\b/i, "Matte"],
  [/\bdewy\b/i, "Dewy"],
  [/\bglossy\b/i, "Glossy"],
  [/\bsatin\b/i, "Satin"],
  [/\bshimmer\b/i, "Shimmer"],
  [/\bvelvet\b/i, "Velvet"],
  [/\bcreamy\b/i, "Creamy"],
];

const catalog = JSON.parse(fs.readFileSync(SOURCE, "utf8"));
let brandsAdded = 0;
let finishesAdded = 0;

for (const item of catalog) {
  if (!item || typeof item !== "object") continue;
  const name = String(item.name || "").trim();
  if (!item.brand || !String(item.brand).trim()) {
    for (const [re, label] of BRAND_RULES) {
      if (re.test(name)) {
        item.brand = label;
        brandsAdded++;
        break;
      }
    }
  }
  if ((!item.finish || !String(item.finish).trim()) && COSMETIC_SUBCATS.has(item.subcategory)) {
    const text = `${name} ${item.desc || ""}`;
    for (const [re, label] of FINISH_RULES) {
      if (re.test(text)) {
        item.finish = label;
        finishesAdded++;
        break;
      }
    }
  }
}

const tmp = `${SOURCE}.tmp`;
fs.writeFileSync(tmp, JSON.stringify(catalog, null, 2) + "\n", "utf8");
fs.renameSync(tmp, SOURCE);
console.log(`Enriched ${catalog.length} products: +${brandsAdded} brands, +${finishesAdded} finishes.`);
