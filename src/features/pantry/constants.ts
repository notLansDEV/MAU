import { LayoutGrid, Package, Refrigerator, UtensilsCrossed } from "lucide-react-native";
import type { PalengkeItem, StockCategory, StockItem, StorageLocation } from "./types";

export const STOCK_CATEGORIES: { key: StockCategory; icon: typeof LayoutGrid }[] = [
  { key: "All", icon: LayoutGrid },
  { key: "Fridge", icon: Refrigerator },
  { key: "Leftover", icon: UtensilsCrossed },
  { key: "Pantry", icon: Package },
];

export const INITIAL_STOCK: StockItem[] = [
  { id: "s1", name: "Chicken Breast", status: "In Stock", count: 2, unit: "pcs", category: "Fridge", location: "Freezer", expiry: "Dec 8, 2026", image: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=300&q=80", amount: 500, amountUnit: "g", plannedDish: "Chicken Adobo" },
  { id: "s2", name: "Kangkong", status: "Low", count: 1, unit: "pack", category: "Fridge", location: "Fridge", expiry: "Dec 5, 2026", image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=300&q=80", amount: 200, amountUnit: "g", plannedDish: "Sinigang" },
  { id: "s3", name: "Soy Sauce", status: "In Stock", count: 1, unit: "bottle", category: "Pantry", location: "Pantry", expiry: "Jan 10, 2027", image: "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=300&q=80", amount: 1, amountUnit: "L", plannedDish: "Adobo" },
  { id: "s4", name: "Leftover Adobo", status: "In Stock", count: 1, unit: "container", category: "Leftover", location: "Fridge", expiry: "Dec 4, 2026", image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=300&q=80", amount: 0, amountUnit: "g", plannedDish: "Chicken Adobo" },
];

export const INITIAL_PALENGKE: PalengkeItem[] = [
  { id: "p1", name: "Pork Belly", price: 120, unit: "kg", quantity: 1, marketSection: "Karne", forDish: "For Pork Sinigang", bought: false },
  { id: "p2", name: "Kangkong", price: 25, unit: "bundle", quantity: 1, marketSection: "Gulay", forDish: "For Pork Sinigang", bought: false },
  { id: "p3", name: "Sinigang Mix", price: 35, unit: "pack", quantity: 1, marketSection: "Condiments", forDish: "For Pork Sinigang", bought: false },
];

export const PREMADE_INGREDIENTS = ["Cooking oil", "Eggs", "Soy Sauce"];
export const DEFAULT_UNITS = ["pcs", "kg", "g", "pack", "bottle", "cup"];
export const STORAGE_OPTIONS: StorageLocation[] = ["Fridge", "Freezer", "Pantry", "Left Over"];
export const DETAIL_STORAGE_OPTIONS: StorageLocation[] = ["Fridge", "Left Over", "Pantry", "Other"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MARKET_SECTIONS = ["Gulay", "Karne", "Isda", "Seafoods", "Condiments"];
