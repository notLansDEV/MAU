import type { Dish, DishStep } from "./dishes";
import type { DishRow } from "@/db/schema";

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

function normalizeStep(raw: unknown): DishStep | null {
  if (typeof raw === "string") {
    const text = raw.trim();
    return text ? { text } : null;
  }
  if (raw && typeof raw === "object") {
    const obj = raw as any;
    const text = String(obj.text ?? obj.description ?? "").trim();
    if (!text) return null;
    const durationRaw = obj.durationMinutes ?? obj.duration ?? obj.minutes;
    const durationMinutes =
      typeof durationRaw === "number" && Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.round(durationRaw)
        : undefined;
    return durationMinutes ? { text, durationMinutes } : { text };
  }
  return null;
}

export function applyPantryToDish(dish: Dish, pantryNames: Set<string>): Dish {
  const normalizedStocked = new Set(Array.from(pantryNames).map(normalizeName));
  const ingredients = dish.ingredients.map((ing) => ({
    ...ing,
    inStock: normalizedStocked.has(normalizeName(ing.name)),
  }));
  const pantryTotal = ingredients.length;
  const pantryHave = ingredients.filter((i) => i.inStock).length;
  return { ...dish, ingredients, pantryTotal, pantryHave };
}

export function mapDishRowToDish(row: DishRow, pantryNames?: Set<string>): Dish {
  let categories: string[] = [];
  let ingredientsRaw: any[] = [];
  let stepsRaw: unknown[] = [];
  try { categories = JSON.parse(row.categoriesJson || "[]"); } catch {}
  try { ingredientsRaw = JSON.parse(row.ingredientsJson || "[]"); } catch {}
  try { stepsRaw = JSON.parse(row.stepsJson || "[]"); } catch {}

  const steps = Array.isArray(stepsRaw)
    ? stepsRaw.map(normalizeStep).filter((s): s is DishStep => s !== null)
    : [];

  const stocked = pantryNames ?? new Set<string>();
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

  const mealTypes: Dish["mealTypes"] = categories.includes("Merienda")
    ? ["Merienda"]
    : categories.includes("Almusal")
      ? ["Breakfast", "Lunch", "Dinner"]
      : ["Lunch", "Dinner"];

  return {
    id: row.id,
    title: row.name,
    price: Number(row.budget || 0) || 0,
    description: categories.filter(Boolean).join(" • ") || "Saved family recipe",
    minutes: Number(row.cookTime || 0) || 0,
    prepMinutes: Number(row.prepTime || 0) || 0,
    servings: 4,
    category,
    mealTypes,
    image: row.coverUri || "",
    pantryHave,
    pantryTotal,
    ingredients,
    steps,
  };
}
