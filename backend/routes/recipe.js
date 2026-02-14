const express = require("express");
const router = express.Router();
const { extractFromRequest } = require("../services/nlpExtract");
const foodoscopeService = require("../services/foodoscopeService");
const flavorDbService = require("../services/flavorDbService");
const geminiService = require("../services/geminiService");
const apiConfig = require("../config/apiConfig");
const authMiddleware = require("../middleware/authmiddleware");

/**
 * POST /api/recipe/generate
 *
 * Flow: User Input → NLP extraction → Foodoscope (base recipe) → FlavorDB (flavor + replacements) → Gemini (final recipe).
 * Frontend sends: dishName, dietaryConstraints, allergies, availableIngredients.
 * Response shape unchanged: { message, recipe } with recipe: { id, title, description, totalTime, servings, ingredients, steps }.
 * Requires authentication.
 */
router.post("/generate", authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.dishName || !String(body.dishName).trim()) {
      return res.status(400).json({ message: "Please provide a dish name" });
    }

    const extracted = extractFromRequest(body);

    if (!apiConfig.foodoscope.baseUrl) {
      return res.status(503).json({
        message: "Recipe service not configured. Set FOODOSCOPE_BASE_URL in .env",
      });
    }

    let baseRecipePayload;
    let recipeId;
    let instructions;

    try {
      const base = await foodoscopeService.fetchBaseRecipe({
        dishName: extracted.dishName,
        regionHint: extracted.regionHint,
        calorieMax: extracted.calorieMax,
        calorieMin: extracted.calorieMin,
        constraints: extracted.constraints,
      });
      baseRecipePayload = base.recipe;
      recipeId = base.recipeId;
      instructions = base.instructions;
    } catch (e) {
      console.error("Foodoscope fetchBaseRecipe:", e.message);
      return res.status(502).json({
        message: "Could not fetch base recipe. Check FOODOSCOPE_BASE_URL and FOODOSCOPE_API_KEY.",
      });
    }

    let flavorData = { molecules: [] };
    let replacementCandidates = [];

    if (apiConfig.flavorDb.baseUrl) {
      try {
        const ingredientNames = baseRecipePayload.ingredients
          ? baseRecipePayload.ingredients.slice(0, 10)
          : [];
        const names = Array.isArray(ingredientNames)
          ? ingredientNames.map((i) => (typeof i === "string" ? i : i.name || i.ingredient || ""))
          : [];
        
        if (names.length > 0) {
          flavorData = await flavorDbService.getFlavorDataForIngredients(names);
          replacementCandidates = await flavorDbService.getReplacementCandidates(names[0]);
          console.log(`✓ FlavorDB: Found ${flavorData.molecules.length} molecules, ${replacementCandidates.length} replacements`);
        }
      } catch (e) {
        console.warn("⚠ FlavorDB failed (continuing with base recipe):", e.message);
      }
    } else {
      console.log("ℹ FlavorDB not configured, skipping flavor analysis");
    }

    let finalRecipe;

    if (apiConfig.gemini.apiKey) {
      try {
        console.log("🤖 Calling Gemini for recipe refinement...");
        finalRecipe = await geminiService.refineRecipe(
          baseRecipePayload,
          flavorData,
          replacementCandidates,
          {
            constraints: extracted.constraints,
            allergies: extracted.allergies,
            calorieMax: extracted.calorieMax,
          }
        );
        console.log("✓ Gemini refinement completed");
      } catch (e) {
        console.error("⚠ Gemini refinement failed (falling back to base recipe):", e.message);
      }
    } else {
      console.log("ℹ Gemini not configured, using base recipe format");
    }

    if (!finalRecipe) {
      finalRecipe = formatRecipeFromFoodoscope(baseRecipePayload, instructions, recipeId);
    }

    const recipe = {
      id: recipeId || baseRecipePayload._id || "generated",
      title: finalRecipe.title,
      description: finalRecipe.description,
      totalTime: finalRecipe.totalTime,
      servings: finalRecipe.servings,
      ingredients: finalRecipe.ingredients.map((ing) => ({
        name: typeof ing === "string" ? ing : ing.name || "",
        amount: typeof ing === "object" && ing.amount ? ing.amount : "",
        note: typeof ing === "object" ? ing.note : undefined,
        isRegenerated: typeof ing === "object" ? !!ing.isRegenerated : false,
      })),
      steps: finalRecipe.steps.map((step, i) => {
        if (typeof step === "string") {
          return { number: i + 1, text: step };
        }
        return {
          number: step.id ?? step.number ?? i + 1,
          text: step.instruction || step.text,
          instruction: step.instruction || step.text,
          duration: step.duration,
          isCritical: step.isCritical || false,
        };
      }),
    };

    return res.status(200).json({
      message: "Recipe generated successfully",
      recipe,
    });
  } catch (error) {
    console.error("Recipe generate error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate recipe",
    });
  }
});

function formatRecipeFromFoodoscope(payload, instructions, recipeId) {
  const title = payload.Recipe_title || payload.title || "Recipe";
  const totalTime = parseInt(payload.total_time, 10) || 45;
  const servings = parseInt(payload.servings, 10) || 4;
  const ingredients = payload.ingredients || [];
  const steps = Array.isArray(instructions)
    ? instructions.map((s, i) => ({ id: i + 1, instruction: s, duration: null, isCritical: false }))
    : [{ id: 1, instruction: "Follow recipe instructions.", duration: null, isCritical: false }];

  return {
    title,
    description: `${title} from ${payload.Region || payload.Continent || ""}.`,
    totalTime,
    servings,
    ingredients: ingredients.map((i) =>
      typeof i === "string" ? { name: i, amount: "", note: undefined, isRegenerated: false } : { ...i, isRegenerated: false }
    ),
    steps,
  };
}

module.exports = router;
