import { LayoutGrid, Package, Refrigerator, UtensilsCrossed } from "lucide-react-native";
import type { PalengkeItem, StockCategory, StockItem, StorageLocation } from "./types";

export const STOCK_CATEGORIES: { key: StockCategory; icon: typeof LayoutGrid }[] = [
  { key: "All", icon: LayoutGrid },
  { key: "Fridge", icon: Refrigerator },
  { key: "Leftover", icon: UtensilsCrossed },
  { key: "Pantry", icon: Package },
];

export const INITIAL_STOCK: StockItem[] = [];

export const INITIAL_PALENGKE: PalengkeItem[] = [];

export const PREMADE_INGREDIENTS = ["Cooking oil", "Eggs", "Soy Sauce"];
export const DEFAULT_UNITS = ["pcs", "kg", "g", "pack", "bottle", "cup"];
export const STORAGE_OPTIONS: StorageLocation[] = ["Fridge", "Freezer", "Pantry", "Left Over"];
export const DETAIL_STORAGE_OPTIONS: StorageLocation[] = ["Fridge", "Left Over", "Pantry", "Other"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MARKET_SECTIONS = ["Gulay", "Karne", "Isda", "Seafoods", "Condiments"];
