import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { appSettings, dishes, palengkeItems, stockItems } from "@/db/schema";
import { DEFAULT_DISHES, DEFAULT_PALENGKE_ITEMS, DEFAULT_STOCK_ITEMS } from "./defaultData";

const SEED_FLAG_KEY = "has_seeded_v1";
const INGREDIENT_PRICE_BACKFILL_KEY = "has_backfilled_ingredient_prices_v1";
const STEP_DURATION_BACKFILL_KEY = "has_backfilled_step_durations_v1";
const DISH_SYNC_V3_KEY = "has_synced_dishes_v3";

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

function buildDefaultStepDurationMap() {
  const map = new Map<string, Array<number | undefined>>();
  for (const d of DEFAULT_DISHES) {
    try {
      const steps = JSON.parse(d.stepsJson || "[]") as Array<any>;
      map.set(
        d.id,
        steps.map((s) => {
          const n = typeof s === "object" ? Number(s?.durationMinutes) : NaN;
          return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
        }),
      );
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

async function backfillStepDurations() {
  const flag = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, STEP_DURATION_BACKFILL_KEY))
    .limit(1);
  if (flag[0]?.value === "true") return;

  const durationMap = buildDefaultStepDurationMap();
  const rows = await db.select().from(dishes);

  for (const row of rows) {
    try {
      const steps = JSON.parse(row.stepsJson || "[]") as Array<any>;
      if (!Array.isArray(steps) || steps.length === 0) continue;

      const knownDurations = durationMap.get(row.id);
      const cookMinutes = Math.max(1, Number(row.cookTime || 0) || 0);
      const fallbackPerStep = Math.max(1, Math.round((cookMinutes || steps.length * 5) / Math.max(1, steps.length)));

      let changed = false;
      const next = steps.map((s: any, index: number) => {
        const text = typeof s === "string" ? s.trim() : String(s?.text ?? s?.description ?? "").trim();
        if (!text) {
          changed = true;
          return null;
        }

        const existingDurationRaw = typeof s === "object" ? (s?.durationMinutes ?? s?.duration ?? s?.minutes) : undefined;
        const existingDuration =
          typeof existingDurationRaw === "number" && Number.isFinite(existingDurationRaw) && existingDurationRaw > 0
            ? Math.round(existingDurationRaw)
            : undefined;

        const mappedDuration = knownDurations?.[index];
        const durationMinutes = existingDuration ?? mappedDuration ?? fallbackPerStep;

        const normalized = { text, durationMinutes };
        const wasString = typeof s === "string";
        const same =
          !wasString &&
          String(s?.text ?? "") === normalized.text &&
          Number(s?.durationMinutes) === normalized.durationMinutes;
        if (!same) changed = true;
        return normalized;
      }).filter(Boolean);

      if (changed) {
        await db
          .update(dishes)
          .set({ stepsJson: JSON.stringify(next), updatedAt: new Date() })
          .where(eq(dishes.id, row.id));
      }
    } catch {}
  }

  await db
    .insert(appSettings)
    .values({ key: STEP_DURATION_BACKFILL_KEY, value: "true" })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: "true" } });
}

async function syncDefaultDishesV3() {
  const flag = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, DISH_SYNC_V3_KEY))
    .limit(1);
  if (flag[0]?.value === "true") return;

  if (DEFAULT_DISHES.length > 0) {
    await db.insert(dishes).values(DEFAULT_DISHES).onConflictDoNothing();
  }

  for (const d of DEFAULT_DISHES) {
    await db
      .update(dishes)
      .set({
        name: d.name,
        coverUri: d.coverUri,
        categoriesJson: d.categoriesJson,
        budget: d.budget,
        prepTime: d.prepTime,
        cookTime: d.cookTime,
        ingredientsJson: d.ingredientsJson,
        stepsJson: d.stepsJson,
        updatedAt: new Date(),
      })
      .where(eq(dishes.id, d.id));
  }

  const rows = await db.select().from(dishes);
  const keep = new Map<string, string>();
  const dupIds: string[] = [];
  for (const row of rows) {
    const key = row.name.trim().toLowerCase();
    const prev = keep.get(key);
    if (!prev) {
      keep.set(key, row.id);
      continue;
    }
    const prevIsSeed = prev.startsWith("seed-dish-");
    const curIsSeed = row.id.startsWith("seed-dish-");
    if (!prevIsSeed && curIsSeed) {
      dupIds.push(prev);
      keep.set(key, row.id);
    } else {
      dupIds.push(row.id);
    }
  }
  for (const id of dupIds) {
    await db.delete(dishes).where(eq(dishes.id, id));
  }

  await db
    .insert(appSettings)
    .values({ key: DISH_SYNC_V3_KEY, value: "true" })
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
    await backfillStepDurations();
    await syncDefaultDishesV3();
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
  await backfillStepDurations();
  await syncDefaultDishesV3();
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
