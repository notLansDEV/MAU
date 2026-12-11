import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { appSettings, dishes, palengkeItems, stockItems } from "@/db/schema";
import { DEFAULT_DISHES, DEFAULT_PALENGKE_ITEMS, DEFAULT_STOCK_ITEMS } from "./defaultData";

const SEED_FLAG_KEY = "has_seeded_v1";
const INGREDIENT_PRICE_BACKFILL_KEY = "has_backfilled_ingredient_prices_v1";

function buildDefaultIngredientPriceMap() {
  const map = new Map<string, number>();
  for (const dish of DEFAULT_DISHES) {
    try {
      const ingredients = JSON.parse(dish.ingredientsJson || "[]") as Array<{ name?: string; price?: number }>;
      for (const ing of ingredients) {
        const name = String(ing?.name ?? "").trim().toLowerCase();
        const price = Number(ing?.price ?? 0);
        if (name && price > 0 && !map.has(name)) map.set(name, price);
      }
    } catch {}
  }
  return map;
}

async function backfillIngredientPrices() {
  const flag = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, INGREDIENT_PRICE_BACKFILL_KEY))
    .limit(1);
  if (flag[0]?.value === "true") return;

  const priceMap = buildDefaultIngredientPriceMap();
  const rows = await db.select().from(dishes);

  for (const row of rows) {
    try {
      const ingredients = JSON.parse(row.ingredientsJson || "[]") as Array<Record<string, unknown>>;
      if (!Array.isArray(ingredients) || ingredients.length === 0) continue;
      let changed = false;
      const next = ingredients.map((ing) => {
        const name = String(ing?.name ?? "").trim().toLowerCase();
        const current = Number(ing?.price ?? 0);
        const fallback = priceMap.get(name) ?? 0;
        if ((!(Number.isFinite(current)) || current <= 0) && fallback > 0) {
          changed = true;
          return { ...ing, price: fallback };
        }
        if (typeof ing?.price === "undefined") {
          // keep explicit 0 only when no fallback; otherwise set fallback
          if (fallback > 0) {
            changed = true;
            return { ...ing, price: fallback };
          }
          changed = true;
          return { ...ing, price: 0 };
        }
        return ing;
      });
      if (changed) {
        await db.update(dishes).set({ ingredientsJson: JSON.stringify(next), updatedAt: new Date() }).where(eq(dishes.id, row.id));
      }
    } catch {}
  }

  await db
    .insert(appSettings)
    .values({ key: INGREDIENT_PRICE_BACKFILL_KEY, value: "true" })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: "true" } });
}

/**
 * Seeds starter data once on first launch.
 * Idempotent: guarded by app_settings flag and safe to call on every startup.
 */
export async function seedDatabase() {
  const existing = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, SEED_FLAG_KEY))
    .limit(1);

  if (existing[0]?.value === "true") {
    await backfillIngredientPrices();
    return;
  }

  await db.transaction(async (tx) => {
    // Re-check inside transaction to avoid race/double-run.
    const flag = await tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, SEED_FLAG_KEY))
      .limit(1);
    if (flag[0]?.value === "true") return;

    if (DEFAULT_DISHES.length > 0) {
      await tx.insert(dishes).values(DEFAULT_DISHES).onConflictDoNothing();
    }
    // Pantry and palengke start empty by default.

    await tx
      .insert(appSettings)
      .values({ key: SEED_FLAG_KEY, value: "true" })
      .onConflictDoNothing();
  });

  await backfillIngredientPrices();
}

/**
 * Restores missing starter recipes only (does not wipe user data).
 * Can be wired to a Settings action later.
 */
export async function restoreDefaultData() {
  await db.transaction(async (tx) => {
    if (DEFAULT_DISHES.length > 0) {
      await tx.insert(dishes).values(DEFAULT_DISHES).onConflictDoNothing();
    }
    // Pantry and palengke remain user-managed (no static seed restore).
  });
}
