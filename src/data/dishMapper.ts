import type { Dish } from "./dishes";
import type { DishRow } from "@/db/schema";

// Starter pantry names used for initial Pantry Match indicators.
const STARTER_PANTRY_NAMES = new Set([
  "Rice (Bigas)",
  "Cooking Oil",
  "Soy Sauce (Toyo)",
  "Vinegar (Suka)",
  "Fish Sauce (Patis)",
  "Garlic (Bawang)",
  "Red Onion (Sibuyas)",
  "Black Pepper",
  "Salt",
  "Bay Leaves (Dahon ng Laurel)",
  "Oyster Sauce",
  "Coconut Milk (Gata)",
  "Mung Beans (Monggo)",
  "Eggs",
  "Tomatoes (Kamatis)",
  "Calamansi",
  "Ginger (Luya)",
  "Eggplant (Talong)",
  "String Beans (Sitaw)",
  "Water Spinach (Kangkong)",
  "Chicken (Manok)",
  "Pork Belly (Liempo)",
  "Ground Pork (Giniling)",
  "Bangus (Milkfish)",
]);

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

export function mapDishRowToDish(row: DishRow, pantryNames?: Set<string>): Dish {
  let categories: string[] = [];
  let ingredientsRaw: any[] = [];
  let steps: string[] = [];
  try { categories = JSON.parse(row.categoriesJson || "[]"); } catch {}
  try { ingredientsRaw = JSON.parse(row.ingredientsJson || "[]"); } catch {}
  try { steps = JSON.parse(row.stepsJson || "[]"); } catch {}

  const stocked = pantryNames ?? new Set(Array.from(STARTER_PANTRY_NAMES).map(normalizeName));
  const normalizedStocked = new Set(Array.from(stocked).map(normalizeName));

  const ingredients = ingredientsRaw.map((ing: any, idx: number) => {
    const name = String(ing?.name ?? "Ingredient");
    const inStock = typeof ing?.inStock === "boolean"
      ? ing.inStock
      : normalizedStocked.has(normalizeName(name));
    return {
      id: `${row.id}-${idx}`,
      name,
      amount: String(ing?.portion ?? ing?.amount ?? ""),
      price: Number(ing?.price ?? 0) || 0,
      inStock,
    };
  });

  const pantryTotal = ingredients.length;
  const pantryHave = ingredients.filter((i) => i.inStock).length;

  const baseCategory = (categories.includes("Swak P150") ? "Swak P150" : categories.includes("Pantry Match") ? "Pantry Match" : "Ulam") as Dish["category"];
  const category = pantryTotal > 0 && pantryHave / pantryTotal >= 0.7 ? "Pantry Match" : baseCategory;

  return {
    id: row.id,
    title: row.name,
    price: Number(row.budget || 0) || 0,
    description: categories.filter(Boolean).join(" • ") || "Saved family recipe",
    minutes: Number(row.cookTime || 0) || 0,
    prepMinutes: Number(row.prepTime || 0) || 0,
    servings: 4,
    category,
    mealTypes: categories.includes("Almusal") ? ["Breakfast", "Lunch", "Dinner"] : ["Lunch", "Dinner"],
    image: row.coverUri || "",
    pantryHave,
    pantryTotal,
    ingredients,
    steps,
  };
}
