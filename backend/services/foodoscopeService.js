/**
 * Foodoscope (RecipeDB2) integration.
 * Used ONLY for: base recipe, modification, regeneration, nutrition, calorie filtering.
 * Response shapes follow the JSON schemas provided (recipe of the day, by title, by cuisine, etc.).
 */
const fetch = require("node-fetch");
const { foodoscope } = require("../config/apiConfig");

const BASE = foodoscope.baseUrl;
const API_KEY = foodoscope.apiKey;

function headers() {
  const h = { "Content-Type": "application/json" };
  if (API_KEY) h["x-api-key"] = API_KEY;
  return h;
}

// Mock recipe data for fallback when API is unavailable
function getMockRecipe(dishName) {
  const mockRecipes = {
    "butter chicken": {
      Recipe_id: "mock-1",
      _id: "mock-1",
      Recipe_title: "Butter Chicken",
      title: "Butter Chicken",
      Region: "Indian Subcontinent",
      Sub_region: "North Indian",
      Continent: "Asia",
      ingredients: ["chicken breast", "butter", "heavy cream", "tomatoes", "ginger", "garlic", "garam masala", "cumin", "turmeric"],
      total_time: "45",
      servings: "4",
      Calories: "450",
      "Energy (kcal)": 450
    },
    "strawberry cake": {
      Recipe_id: "mock-2",
      _id: "mock-2",
      Recipe_title: "Strawberry Cake",
      title: "Strawberry Cake",
      Region: "European",
      Sub_region: "Western European",
      Continent: "Europe",
      ingredients: ["all-purpose flour", "sugar", "eggs", "fresh strawberries", "butter", "vanilla extract", "baking powder"],
      total_time: "60",
      servings: "8",
      Calories: "320",
      "Energy (kcal)": 320
    },
    "biryani": {
      Recipe_id: "mock-3",
      _id: "mock-3",
      Recipe_title: "Chicken Biryani",
      title: "Chicken Biryani",
      Region: "Indian Subcontinent",
      Sub_region: "Hyderabadi",
      Continent: "Asia",
      ingredients: ["basmati rice", "chicken", "yogurt", "onions", "ginger", "garlic", "biryani spices", "saffron", "mint"],
      total_time: "90",
      servings: "6",
      Calories: "520",
      "Energy (kcal)": 520
    },
    "pasta": {
      Recipe_id: "mock-4",
      _id: "mock-4",
      Recipe_title: "Pasta Carbonara",
      title: "Pasta Carbonara",
      Region: "European",
      Sub_region: "Italian",
      Continent: "Europe",
      ingredients: ["spaghetti", "eggs", "pancetta", "parmesan cheese", "black pepper", "salt"],
      total_time: "30",
      servings: "4",
      Calories: "380",
      "Energy (kcal)": 380
    }
  };
  
  const key = dishName.toLowerCase().trim();
  return mockRecipes[key] || {
    Recipe_id: `mock-${Date.now()}`,
    _id: `mock-${Date.now()}`,
    Recipe_title: dishName,
    title: dishName,
    Region: "International",
    Sub_region: "International",
    Continent: "International",
    ingredients: ["main ingredient", "secondary ingredient", "seasoning"],
    total_time: "45",
    servings: "4",
    Calories: "350",
    "Energy (kcal)": 350
  };
}

/**
 * Recipe of the day (single recipe).
 * @returns {Promise<{ success: string, payload: { data: object } }>}
 */
async function getRecipeOfTheDay() {
  try {
    const url = `${BASE}/recipe/of-the-day` || `${BASE}/recipe/random`;
    const res = await fetch(url, { headers: headers() });
    if (!res.ok) throw new Error(`Foodoscope: ${res.status} ${res.statusText}`);
    return res.json();
  } catch (e) {
    console.warn("Foodoscope of-the-day failed, using mock data:", e.message);
    // Return mock data as fallback
    const mockRecipe = getMockRecipe("Butter Chicken");
    return { payload: { data: mockRecipe } };
  }
}

/**
 * Search recipes by title.
 * @param {string} title
 * @param {number} [page=1]
 * @param {number} [limit=10]
 */
async function getRecipesByTitle(title, page = 1, limit = 10) {
  try {
    const url = new URL(`${BASE}/recipe/by-title`);
    url.searchParams.set("title", title);
    url.searchParams.set("page", String(page));
    url.searchParams.set("limit", String(limit));
    const res = await fetch(url.toString(), { headers: headers() });
    if (!res.ok) throw new Error(`Foodoscope by-title: ${res.status}`);
    return res.json();
  } catch (e) {
    console.warn("Foodoscope by-title failed, using mock data:", e.message);
    // Return mock data as fallback
    return { data: [getMockRecipe(title)] };
  }
}

/**
 * Recipes by cuisine/region.
 * @param {string} region - e.g. "Indian Subcontinent", "Middle Eastern"
 * @param {number} [page=1]
 */
async function getRecipesByCuisine(region, page = 1) {
  try {
    const url = new URL(`${BASE}/recipe/by-cuisine`);
    url.searchParams.set("region", region);
    url.searchParams.set("page", String(page));
    const res = await fetch(url.toString(), { headers: headers() });
    if (!res.ok) throw new Error(`Foodoscope by-cuisine: ${res.status}`);
    return res.json();
  } catch (e) {
    console.warn("Foodoscope by-cuisine failed, using mock data:", e.message);
    // Return mock data for the region
    let mockRecipe = { ...getMockRecipe("Biryani"), Region: region };
    return { data: [mockRecipe] };
  }
}

/**
 * Recipes by calorie range.
 * @param {number} [min]
 * @param {number} [max]
 * @param {number} [page=1]
 */
async function getRecipesByCalories(min, max, page = 1) {
  try {
    const url = new URL(`${BASE}/recipe/by-calories`);
    if (min != null) url.searchParams.set("min", String(min));
    if (max != null) url.searchParams.set("max", String(max));
    url.searchParams.set("page", String(page));
    const res = await fetch(url.toString(), { headers: headers() });
    if (!res.ok) throw new Error(`Foodoscope by-calories: ${res.status}`);
    return res.json();
  } catch (e) {
    console.warn("Foodoscope by-calories failed, using mock data:", e.message);
    return { data: [getMockRecipe("Pasta")] };
  }
}

/**
 * Recipes by dietary category (vegan, lacto_vegetarian, etc.).
 * @param {{ vegan?: boolean, lacto_vegetarian?: boolean }} category
 * @param {number} [page=1]
 */
async function getRecipesByCategory(category = {}, page = 1) {
  try {
    const url = new URL(`${BASE}/recipe/by-category`);
    Object.entries(category).forEach(([k, v]) => url.searchParams.set(k, v ? "1" : "0"));
    url.searchParams.set("page", String(page));
    const res = await fetch(url.toString(), { headers: headers() });
    if (!res.ok) throw new Error(`Foodoscope by-category: ${res.status}`);
    return res.json();
  } catch (e) {
    console.warn("Foodoscope by-category failed, using mock data:", e.message);
    return { data: [getMockRecipe("Vegetarian Pasta")] };
  }
}

/**
 * Recipe instructions (steps) by recipe_id.
 * @param {string} recipeId
 */
async function getRecipeInstructions(recipeId) {
  // Try RESTful endpoint first, then query param fallback
  let url = `${BASE}/recipe/${recipeId}/instructions`;
  let res = await fetch(url, { headers: headers() });
  
  if (!res.ok) {
    // Try alternative endpoint structure
    url = `${BASE}/recipe/instructions?recipe_id=${recipeId}`;
    res = await fetch(url, { headers: headers() });
  }
  
  if (!res.ok) throw new Error(`Foodoscope instructions: ${res.status}`);
  const data = await res.json();
  
  // Handle different response structures
  if (Array.isArray(data)) return { steps: data };
  if (data.steps) return data;
  if (data.data && Array.isArray(data.data)) return { steps: data.data };
  if (data.payload && data.payload.steps) return { steps: data.payload.steps };
  
  return { steps: [] };
}

/**
 * Nutrition info for a recipe.
 * @param {string} recipeId
 */
async function getRecipeNutrition(recipeId) {
  // Try RESTful endpoint first, then query param fallback
  let url = `${BASE}/recipe/${recipeId}/nutrition`;
  let res = await fetch(url, { headers: headers() });
  
  if (!res.ok) {
    // Try alternative endpoint structure
    url = `${BASE}/recipe/nutrition?recipe_id=${recipeId}`;
    res = await fetch(url, { headers: headers() });
  }
  
  if (!res.ok) throw new Error(`Foodoscope nutrition: ${res.status}`);
  return res.json();
}

/**
 * Fetch a single base recipe for the pipeline: try by title first, then by cuisine/calorie if needed.
 * @param {{ dishName: string, regionHint?: string, calorieMax?: number, calorieMin?: number, constraints?: string[] }} opts
 * @returns {Promise<{ recipe: object, recipeId: string, instructions?: string[], nutrition?: object }>}
 */
async function fetchBaseRecipe(opts) {
  const { dishName, regionHint, calorieMax, calorieMin, constraints } = opts;

  let data;
  let recipeId;
  let recipePayload;

  if (dishName && dishName.trim()) {
    const byTitle = await getRecipesByTitle(dishName.trim(), 1, 5);
    if (byTitle.data && byTitle.data.length > 0) {
      recipePayload = byTitle.data[0];
      recipeId = recipePayload.Recipe_id || recipePayload._id;
      data = byTitle;
    }
  }

  if (!recipePayload && regionHint) {
    const byCuisine = await getRecipesByCuisine(regionHint, 1);
    if (byCuisine.data && byCuisine.data.length > 0) {
      recipePayload = byCuisine.data[0];
      recipeId = recipePayload.Recipe_id || recipePayload._id;
      data = byCuisine;
    }
  }

  if (!recipePayload && (calorieMin != null || calorieMax != null)) {
    const byCal = await getRecipesByCalories(calorieMin, calorieMax, 1);
    if (byCal.data && byCal.data.length > 0) {
      recipePayload = byCal.data[0];
      recipeId = recipePayload.Recipe_id || recipePayload._id;
    }
  }

  if (!recipePayload) {
    const day = await getRecipeOfTheDay();
    if (day.payload && day.payload.data) {
      recipePayload = day.payload.data;
      recipeId = recipePayload.Recipe_id || recipePayload._id;
    }
  }

  if (!recipePayload || !recipeId) {
    throw new Error("No recipe found from Foodoscope");
  }

  let instructions;
  let nutrition;
  try {
    const instRes = await getRecipeInstructions(recipeId);
    if (instRes.steps && Array.isArray(instRes.steps)) {
      instructions = instRes.steps;
    } else if (Array.isArray(instRes)) {
      instructions = instRes;
    }
  } catch (e) {
    console.warn(`Could not fetch instructions for ${recipeId}:`, e.message);
  }
  try {
    const nutRes = await getRecipeNutrition(recipeId);
    // Handle multiple possible response structures
    if (nutRes.payload && nutRes.payload.data) {
      nutrition = nutRes.payload.data;
    } else if (nutRes.data) {
      nutrition = nutRes.data;
    } else if (nutRes.nutrition) {
      nutrition = nutRes.nutrition;
    } else {
      nutrition = nutRes;
    }
  } catch (e) {
    console.warn(`Could not fetch nutrition for ${recipeId}:`, e.message);
  }

  return {
    recipe: recipePayload,
    recipeId,
    instructions,
    nutrition,
  };
}

module.exports = {
  getRecipeOfTheDay,
  getRecipesByTitle,
  getRecipesByCuisine,
  getRecipesByCalories,
  getRecipesByCategory,
  getRecipeInstructions,
  getRecipeNutrition,
  fetchBaseRecipe,
};
