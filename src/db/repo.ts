import { desc, eq } from "drizzle-orm";

import { db } from "./client";
import {
  appSettings,
  budgetChanges,
  budgetEntries,
  customCategories,
  dishes,
  palengkeItems,
  plannedMeals,
  stockItems,
  type NewBudgetChangeRow,
  type NewBudgetEntryRow,
  type NewCustomCategoryRow,
  type NewDishRow,
  type NewPalengkeItemRow,
  type NewPlannedMealRow,
  type NewStockItemRow,
} from "./schema";

export async function listDishes() {
  return db.select().from(dishes).orderBy(desc(dishes.createdAt));
}

export async function getDish(id: string) {
  const rows = await db.select().from(dishes).where(eq(dishes.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function createDish(row: NewDishRow) {
  await db.insert(dishes).values(row);
}

export async function updateDish(id: string, row: Partial<NewDishRow>) {
  await db.update(dishes).set(row).where(eq(dishes.id, id));
}

export async function deleteDish(id: string) {
  await db.delete(dishes).where(eq(dishes.id, id));
}

export async function replaceDishes(rows: NewDishRow[]) {
  await db.delete(dishes);
  if (rows.length) await db.insert(dishes).values(rows);
}

export async function listPlannedMeals() {
  return db.select().from(plannedMeals).orderBy(desc(plannedMeals.createdAt));
}

export async function replacePlannedMeals(rows: NewPlannedMealRow[]) {
  await db.delete(plannedMeals);
  if (rows.length) await db.insert(plannedMeals).values(rows);
}

export async function upsertPlannedMeal(row: NewPlannedMealRow) {
  await db.insert(plannedMeals).values(row).onConflictDoUpdate({
    target: plannedMeals.id,
    set: {
      day: row.day,
      dishId: row.dishId,
      dishName: row.dishName,
      cost: row.cost,
      servings: row.servings,
      imageUri: row.imageUri,
      updatedAt: row.updatedAt,
    },
  });
}

export async function deletePlannedMeal(id: string) {
  await db.delete(plannedMeals).where(eq(plannedMeals.id, id));
}

export async function listStockItems() {
  return db.select().from(stockItems).orderBy(desc(stockItems.createdAt));
}

export async function upsertStockItem(row: NewStockItemRow) {
  await db.insert(stockItems).values(row).onConflictDoUpdate({
    target: stockItems.id,
    set: { ...row },
  });
}

export async function deleteStockItem(id: string) {
  await db.delete(stockItems).where(eq(stockItems.id, id));
}

let stockWriteQueue: Promise<void> = Promise.resolve();
export async function replaceStockItems(rows: NewStockItemRow[]) {
  const run = async () => {
    await db.transaction(async (tx) => {
      await tx.delete(stockItems);
      if (rows.length) await tx.insert(stockItems).values(rows);
    });
  };
  stockWriteQueue = stockWriteQueue.then(run, run);
  return stockWriteQueue;
}

export async function listPalengkeItems() {
  return db.select().from(palengkeItems).orderBy(desc(palengkeItems.createdAt));
}

export async function upsertPalengkeItem(row: NewPalengkeItemRow) {
  await db.insert(palengkeItems).values(row).onConflictDoUpdate({
    target: palengkeItems.id,
    set: { ...row },
  });
}

export async function deletePalengkeItem(id: string) {
  await db.delete(palengkeItems).where(eq(palengkeItems.id, id));
}

let palengkeWriteQueue: Promise<void> = Promise.resolve();
export async function replacePalengkeItems(rows: NewPalengkeItemRow[]) {
  const run = async () => {
    await db.transaction(async (tx) => {
      await tx.delete(palengkeItems);
      if (rows.length) await tx.insert(palengkeItems).values(rows);
    });
  };
  palengkeWriteQueue = palengkeWriteQueue.then(run, run);
  return palengkeWriteQueue;
}

export async function listBudgetEntries() {
  return db.select().from(budgetEntries).orderBy(desc(budgetEntries.createdAt));
}

export async function createBudgetEntry(row: NewBudgetEntryRow) {
  await db.insert(budgetEntries).values(row);
}

export async function deleteBudgetEntry(id: string) {
  await db.delete(budgetEntries).where(eq(budgetEntries.id, id));
  await db.delete(budgetChanges).where(eq(budgetChanges.entryId, id));
}

export async function replaceBudgetEntries(rows: NewBudgetEntryRow[]) {
  await db.delete(budgetChanges);
  await db.delete(budgetEntries);
  if (rows.length) await db.insert(budgetEntries).values(rows);
}

export async function listBudgetChanges() {
  return db.select().from(budgetChanges).orderBy(desc(budgetChanges.createdAt));
}

export async function createBudgetChange(row: NewBudgetChangeRow) {
  await db.insert(budgetChanges).values(row);
}

export async function replaceBudgetChanges(rows: NewBudgetChangeRow[]) {
  await db.delete(budgetChanges);
  if (rows.length) await db.insert(budgetChanges).values(rows);
}

export async function listCustomCategories() {
  return db.select().from(customCategories).orderBy(desc(customCategories.createdAt));
}

export async function createCustomCategory(row: NewCustomCategoryRow) {
  await db.insert(customCategories).values(row);
}

export async function replaceCustomCategories(rows: NewCustomCategoryRow[]) {
  await db.delete(customCategories);
  if (rows.length) await db.insert(customCategories).values(rows);
}

export async function getSetting(key: string) {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await db.insert(appSettings).values({ key, value }).onConflictDoUpdate({
    target: appSettings.key,
    set: { value },
  });
}
