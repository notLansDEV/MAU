import { sqlite } from "./client";

/**
 * Minimal bootstrap for local-only storage.
 * This keeps the app usable before generated Drizzle migrations are added.
 */
export function initDatabase() {
  sqlite.execSync(`
    CREATE TABLE IF NOT EXISTS stock_items (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      count REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'pcs',
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      expiry TEXT NOT NULL DEFAULT '',
      image_uri TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      amount_unit TEXT NOT NULL DEFAULT 'g',
      planned_dish TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS palengke_items (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'kg',
      quantity REAL NOT NULL DEFAULT 1,
      market_section TEXT NOT NULL DEFAULT 'Gulay & Herbs',
      for_dish TEXT NOT NULL DEFAULT '',
      bought INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budget_entries (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      section TEXT NOT NULL,
      kind TEXT NOT NULL,
      date TEXT NOT NULL,
      month TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budget_changes (
      id TEXT PRIMARY KEY NOT NULL,
      entry_id TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      was REAL NOT NULL,
      now REAL NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (entry_id) REFERENCES budget_entries(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS custom_categories (
      id TEXT PRIMARY KEY NOT NULL,
      scope TEXT NOT NULL,
      label TEXT NOT NULL,
      color TEXT NOT NULL,
      icon_id TEXT NOT NULL DEFAULT 'wallet',
      emoji TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dishes (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      cover_uri TEXT NOT NULL DEFAULT '',
      categories_json TEXT NOT NULL DEFAULT '[]',
      budget TEXT NOT NULL DEFAULT '',
      prep_time TEXT NOT NULL DEFAULT '',
      cook_time TEXT NOT NULL DEFAULT '',
      ingredients_json TEXT NOT NULL DEFAULT '[]',
      steps_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS planned_meals (
      id TEXT PRIMARY KEY NOT NULL,
      day TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      cost REAL NOT NULL DEFAULT 0,
      servings INTEGER NOT NULL DEFAULT 1,
      image_uri TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
}
