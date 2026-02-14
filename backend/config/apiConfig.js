/**
 * Central API configuration for Foodoscope (RecipeDB2), FlavorDB, and Gemini.
 * Set base URLs and keys in .env (see .env.example).
 */
require("dotenv").config();

module.exports = {
  foodoscope: {
    baseUrl: process.env.FOODOSCOPE_BASE_URL || "https://api.foodoscope.com",
    apiKey: process.env.FOODOSCOPE_API_KEY,
  },
  flavorDb: {
    baseUrl: process.env.FLAVORDB_BASE_URL || "https://api.cosylab.iiitd.edu.in/flavordb",
    apiKey: process.env.FLAVORDB_API_KEY,
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
  },
};
