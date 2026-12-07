import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { appSettings, dishes, palengkeItems, stockItems } from "@/db/schema";
import { DEFAULT_DISHES, DEFAULT_PALENGKE_ITEMS, DEFAULT_STOCK_ITEMS } from "./defaultData";

const SEED_FLAG_KEY = "has_seeded_v1";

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

  if (existing[0]?.value === "true") return;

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
    if (DEFAULT_STOCK_ITEMS.length > 0) {
      await tx.insert(stockItems).values(DEFAULT_STOCK_ITEMS).onConflictDoNothing();
    }
    if (DEFAULT_PALENGKE_ITEMS.length > 0) {
      await tx.insert(palengkeItems).values(DEFAULT_PALENGKE_ITEMS).onConflictDoNothing();
    }

    await tx
      .insert(appSettings)
      .values({ key: SEED_FLAG_KEY, value: "true" })
      .onConflictDoNothing();
  });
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
    // Re-import missing starter pantry/palengke items too (safe, no overwrite).
    if (DEFAULT_STOCK_ITEMS.length > 0) {
      await tx.insert(stockItems).values(DEFAULT_STOCK_ITEMS).onConflictDoNothing();
    }
    if (DEFAULT_PALENGKE_ITEMS.length > 0) {
      await tx.insert(palengkeItems).values(DEFAULT_PALENGKE_ITEMS).onConflictDoNothing();
    }
  });
}
