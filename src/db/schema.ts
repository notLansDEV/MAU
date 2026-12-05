import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const stockItems = sqliteTable("stock_items", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  status: text("status").notNull(), // In Stock | Low | Out of Stock
  count: real("count").notNull().default(0),
  unit: text("unit").notNull().default("pcs"),
  category: text("category").notNull(), // Fridge | Leftover | Pantry
  location: text("location").notNull(),
  expiry: text("expiry").notNull().default(""),
  imageUri: text("image_uri").notNull().default(""),
  amount: real("amount").notNull().default(0),
  amountUnit: text("amount_unit").notNull().default("g"),
  plannedDish: text("planned_dish").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const palengkeItems = sqliteTable("palengke_items", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  price: real("price").notNull().default(0),
  unit: text("unit").notNull().default("kg"),
  quantity: real("quantity").notNull().default(1),
  marketSection: text("market_section").notNull().default("Gulay & Herbs"),
  forDish: text("for_dish").notNull().default(""),
  bought: integer("bought", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const budgetEntries = sqliteTable("budget_entries", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  amount: real("amount").notNull(),
  section: text("section").notNull(), // category name
  kind: text("kind").notNull(), // expense | add
  date: text("date").notNull(), // display/group date
  month: text("month").notNull(), // e.g. December 2026
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const budgetChanges = sqliteTable("budget_changes", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull().references(() => budgetEntries.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  time: text("time").notNull(),
  was: real("was").notNull(),
  now: real("now").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const customCategories = sqliteTable("custom_categories", {
  id: text("id").primaryKey(),
  scope: text("scope").notNull(), // add | minus
  label: text("label").notNull(),
  color: text("color").notNull(),
  iconId: text("icon_id").notNull().default("wallet"),
  emoji: text("emoji"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const dishes = sqliteTable("dishes", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  coverUri: text("cover_uri").notNull().default(""),
  categoriesJson: text("categories_json").notNull().default("[]"),
  budget: text("budget").notNull().default(""),
  prepTime: text("prep_time").notNull().default(""),
  cookTime: text("cook_time").notNull().default(""),
  ingredientsJson: text("ingredients_json").notNull().default("[]"),
  stepsJson: text("steps_json").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const plannedMeals = sqliteTable("planned_meals", {
  id: text("id").primaryKey(),
  day: text("day").notNull(),
  dishId: text("dish_id").notNull(),
  dishName: text("dish_name").notNull(),
  cost: real("cost").notNull().default(0),
  servings: integer("servings").notNull().default(1),
  imageUri: text("image_uri").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type StockItemRow = typeof stockItems.$inferSelect;
export type NewStockItemRow = typeof stockItems.$inferInsert;
export type PalengkeItemRow = typeof palengkeItems.$inferSelect;
export type NewPalengkeItemRow = typeof palengkeItems.$inferInsert;
export type BudgetEntryRow = typeof budgetEntries.$inferSelect;
export type NewBudgetEntryRow = typeof budgetEntries.$inferInsert;
export type BudgetChangeRow = typeof budgetChanges.$inferSelect;
export type NewBudgetChangeRow = typeof budgetChanges.$inferInsert;
export type CustomCategoryRow = typeof customCategories.$inferSelect;
export type NewCustomCategoryRow = typeof customCategories.$inferInsert;

export type DishRow = typeof dishes.$inferSelect;
export type NewDishRow = typeof dishes.$inferInsert;

export type PlannedMealRow = typeof plannedMeals.$inferSelect;
export type NewPlannedMealRow = typeof plannedMeals.$inferInsert;
