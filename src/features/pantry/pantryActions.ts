import { listDishes, listPalengkeItems, listPlannedMeals, listStockItems, upsertPalengkeItem, upsertStockItem } from "@/db/repo";
import { loadSettings } from "@/features/settings/settingsStore";
import type { Ingredient } from "@/data/dishes";

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

export function getDaysUntilExpiry(expiry: string): number | null {
  if (!expiry || !expiry.trim()) return null;
  const parsed = new Date(expiry);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const end = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
}

export async function deductPantryForIngredients(ingredients: Ingredient[]) {
  const settings = await loadSettings();
  if (!settings.autoDeductPantry) {
    return { deducted: 0, skipped: "disabled" as const };
  }

  const stock = await listStockItems();
  let deducted = 0;

  for (const ing of ingredients) {
    const ingName = normalizeName(ing.name);
    if (!ingName) continue;

    const match = stock.find((s) => normalizeName(s.name) === ingName && s.status !== "Out of Stock");
    if (!match) continue;

    const nextCount = Math.max(0, Number(match.count) - 1);
    const nextStatus = nextCount <= 0 ? "Out of Stock" : (nextCount <= 1 ? "Low" : "In Stock");
    await upsertStockItem({
      id: match.id,
      name: match.name,
      status: nextStatus,
      count: nextCount,
      unit: match.unit,
      category: match.category as any,
      location: match.location as any,
      expiry: match.expiry,
      imageUri: match.imageUri,
      amount: nextCount <= 0 ? 0 : match.amount,
      amountUnit: match.amountUnit,
      plannedDish: match.plannedDish,
      createdAt: match.createdAt ?? new Date(),
      updatedAt: new Date(),
    });
    // update in-memory for subsequent ingredient matches
    (match as any).count = nextCount;
    (match as any).status = nextStatus;
    if (nextCount <= 0) (match as any).amount = 0;
    deducted++;
  }

  return { deducted, skipped: null as null };
}

export async function syncMissingIngredientsToPalengke(
  ingredients: Ingredient[],
  dishTitle: string,
  options?: { force?: boolean },
) {
  const settings = await loadSettings();
  if (!settings.autoSyncPalengke && !options?.force) {
    return { added: 0, skipped: "disabled" as const };
  }

  const [stock, palengke] = await Promise.all([listStockItems(), listPalengkeItems()]);
  const stockNames = new Set(stock.filter((s) => s.status !== "Out of Stock").map((s) => normalizeName(s.name)));
  const palengkeNames = new Set(palengke.map((p) => normalizeName(p.name)));
  let added = 0;
  const now = new Date();

  for (const ing of ingredients) {
    const n = normalizeName(ing.name);
    if (!n) continue;
    if (stockNames.has(n)) continue;
    if (palengkeNames.has(n)) continue;

    await upsertPalengkeItem({
      id: `auto-pal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: ing.name,
      price: Number(ing.price) || 0,
      unit: "pc",
      quantity: 1,
      marketSection: "Pantry",
      forDish: dishTitle,
      bought: false,
      createdAt: now,
      updatedAt: now,
    });
    palengkeNames.add(n);
    added++;
  }

  return { added, skipped: null as null };
}

export async function syncMissingIngredientsForPlannedMeals(options?: { force?: boolean }) {
  const settings = await loadSettings();
  if (!settings.autoSyncPalengke && !options?.force) {
    return { added: 0, skipped: "disabled" as const };
  }

  const [plannedRows, dishRows] = await Promise.all([listPlannedMeals(), listDishes()]);
  const dishById = new Map(dishRows.map((d) => [d.id, d]));
  let added = 0;

  for (const meal of plannedRows) {
    if (!meal.dishId) continue;
    const dish = dishById.get(meal.dishId);
    if (!dish) continue;

    let ingredients: Ingredient[] = [];
    try {
      const parsed = JSON.parse(dish.ingredients);
      ingredients = Array.isArray(parsed) ? (parsed as Ingredient[]) : [];
    } catch {
      ingredients = [];
    }

    const result = await syncMissingIngredientsToPalengke(ingredients, dish.name, { force: !!options?.force });
    added += result.added;
  }

  return { added, skipped: null as null };
}
