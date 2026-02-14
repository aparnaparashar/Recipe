/**
 * FlavorDB integration.
 * Used ONLY for: flavor molecules, taste/aroma thresholds, ingredient similarity, food pairing.
 * Applied BEFORE calling Gemini. Response shapes follow FlavorDB JSON (content array, Taste_threshold_values, etc.).
 */
const fetch = require("node-fetch");
const { flavorDb } = require("../config/apiConfig");

const BASE = flavorDb.baseUrl;
const API_KEY = flavorDb.apiKey;

function headers() {
  const h = { "Content-Type": "application/json" };
  if (API_KEY) h["x-api-key"] = API_KEY;
  return h;
}

/**
 * Fetch flavor molecules by taste threshold (paginated).
 * Returns list with Name, Taste_threshold_values, Aroma_threshold_values, FEMA_No, etc.
 * @param {number} [page=0]
 * @param {number} [size=20]
 */
async function getMoleculesByTasteThreshold(page = 0, size = 20) {
  const url = new URL(`${BASE}/flavor/taste-threshold`);
  url.searchParams.set("page", String(page));
  url.searchParams.set("size", String(size));
  const res = await fetch(url.toString(), { headers: headers() });
  if (!res.ok) throw new Error(`FlavorDB taste-threshold: ${res.status}`);
  return res.json();
}

/**
 * Search molecules by name or common name (for replacement candidates).
 * @param {string} query
 * @param {number} [page=0]
 */
async function searchMolecules(query, page = 0) {
  const url = new URL(`${BASE}/molecule/search`);
  url.searchParams.set("name", query);
  url.searchParams.set("page", String(page));
  const res = await fetch(url.toString(), { headers: headers() });
  if (!res.ok) throw new Error(`FlavorDB molecule search: ${res.status}`);
  return res.json();
}

/**
 * Food pairing / replacement candidates by ingredients (recipe by ingredient flavor).
 * @param {string[]} ingredientNames
 * @param {number} [limit=10]
 */
async function getRecipesByIngredientFlavor(ingredientNames, limit = 10) {
  if (!ingredientNames || ingredientNames.length === 0) return { data: [], pagination: {} };
  const url = new URL(`${BASE}/recipe/by-ingredient-flavor`);
  url.searchParams.set("ingredient", ingredientNames[0]);
  url.searchParams.set("limit", String(limit));
  const res = await fetch(url.toString(), { headers: headers() });
  if (!res.ok) throw new Error(`FlavorDB by-ingredient-flavor: ${res.status}`);
  return res.json();
}

/**
 * Get flavor profile / molecules for a set of ingredients to inform replacements.
 * Returns simplified list of flavor-relevant data for Gemini.
 * @param {string[]} ingredientNames - From base recipe
 * @returns {Promise<{ molecules: Array<{ name: string, taste?: string, aroma?: string }> }>}
 */
async function getFlavorDataForIngredients(ingredientNames) {
  const result = { molecules: [] };
  if (!ingredientNames || ingredientNames.length === 0) return result;

  try {
    const page = await getMoleculesByTasteThreshold(0, 50);
    const content = page.content || page.data || [];
    const lower = ingredientNames.map((i) => i.toLowerCase());

    for (const item of content.slice(0, 30)) {
      const name = (item.Name || item.name || "").toLowerCase();
      const matches = lower.some((ing) => name.includes(ing) || ing.includes(name));
      if (matches || result.molecules.length < 15) {
        result.molecules.push({
          name: item.Name || item.name,
          taste: item.Taste_threshold_values || item.taste_threshold_values,
          aroma: item.Aroma_threshold_values || item.aroma_threshold_values,
          FEMA_No: item.FEMA_No,
        });
      }
    }
    
    console.log(`✓ FlavorDB: Retrieved ${result.molecules.length} flavor molecules`);
  } catch (e) {
    console.warn("FlavorDB getFlavorDataForIngredients error:", e.message);
  }
  return result;
}

/**
 * Replacement candidates for an ingredient using FlavorDB (food pairing / same category).
 * @param {string} ingredientName
 * @returns {Promise<Array<{ ingredient: string, generic_name?: string, FlavorDB_Category?: string }>>}
 */
async function getReplacementCandidates(ingredientName) {
  try {
    const res = await getRecipesByIngredientFlavor([ingredientName], 20);
    const data = res.data || [];
    console.log(`✓ FlavorDB: Found ${data.length} replacement candidates for '${ingredientName}'`);
    return data.map((d) => ({
      ingredient: d.ingredient || d.generic_name,
      generic_name: d.generic_name,
      FlavorDB_Category: d.FlavorDB_Category,
    }));
  } catch (e) {
    console.warn(`FlavorDB getReplacementCandidates error for '${ingredientName}':`, e.message);
    return [];
  }
}

module.exports = {
  getMoleculesByTasteThreshold,
  searchMolecules,
  getRecipesByIngredientFlavor,
  getFlavorDataForIngredients,
  getReplacementCandidates,
};
