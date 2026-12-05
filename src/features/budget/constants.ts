import {
  Apple, Banknote, Bus, Car, CirclePlus, Clock, Coffee, Coins, CreditCard, Droplet,
  Flame, Fish, Gift, GraduationCap, Heart, Home, Leaf, Lightbulb, Phone, PiggyBank,
  Pill, Pizza, Receipt, ShoppingBag, ShoppingBasket, Smartphone, Target, Utensils, Wallet, Wifi, Wrench,
} from "lucide-react-native";

import type { DishCost, Entry, EntryChange, MarketSection } from "./types";

export const SECTION_META: Record<MarketSection, { color: string; icon: typeof Leaf }> = {
  Condiments: { color: "#D97706", icon: Flame },
  Gulay: { color: "#22A06A", icon: Leaf },
  Karne: { color: "#E07A2F", icon: ShoppingBasket },
  Isda: { color: "#3B82C4", icon: Fish },
  Seafood: { color: "#0EA5A4", icon: Fish },
};

export const INITIAL_ENTRIES: Entry[] = [
  { id: "e1", name: "Oil", amount: 35, section: "Condiments", kind: "expense" },
  { id: "e2", name: "Kangkong", amount: 25, section: "Gulay", kind: "expense" },
  { id: "e3", name: "Pork Belly", amount: 180, section: "Karne", kind: "expense" },
  { id: "e4", name: "Tilapia", amount: 120, section: "Isda", kind: "expense" },
  { id: "e5", name: "Shrimp", amount: 90, section: "Seafood", kind: "expense" },
  { id: "e6", name: "Allowance", amount: 100, section: "Income", kind: "add" },
];

export const TODAY_LABEL = "Sat 5 Dec";

export const INITIAL_CHANGES: EntryChange[] = [
  { id: "c1", entryId: "e1", date: "Sat 5 Dec", time: "2:30 PM", was: 10, now: 35 },
  { id: "c2", entryId: "e2", date: "Sat 5 Dec", time: "1:15 PM", was: 20, now: 25 },
  { id: "c3", entryId: "e3", date: "Fri 4 Dec", time: "5:40 PM", was: 160, now: 180 },
];

export const WEEK_DISHES: DishCost[] = [
  { id: "d1", name: "Pork Sinigang", cost: 180, image: "https://images.unsplash.com/photo-1769396679257-2a34d77f80ce?auto=format&fit=crop&w=200&q=70", day: "Mon", servings: 4 },
  { id: "d2", name: "Chicken Adobo", cost: 150, image: "https://images.unsplash.com/photo-1562967916-eb82221dfb92?auto=format&fit=crop&w=200&q=70", day: "Wed", servings: 3 },
  { id: "d3", name: "Ginisang Kangkong", cost: 45, image: "https://images.unsplash.com/photo-1543339308-43e59d6b73a6?auto=format&fit=crop&w=200&q=70", day: "Fri", servings: 2 },
  { id: "d4", name: "Fried Tilapia", cost: 120, image: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=200&q=70", day: "Sun", servings: 3 },
];

export const WEEKLY_BUDGET = 500;
export const PRESET_LIMITS = [1500, 2000, 2500, 3500];

export const ADD_CATEGORIES = [
  { id: "income", label: "Income", icon: Wallet, color: "#2E7D6B" },
  { id: "gift", label: "Gift", icon: Gift, color: "#E07A2F" },
  { id: "other", label: "Other", icon: Banknote, color: "#3B82C4" },
  { id: "add", label: "Add", icon: CirclePlus, color: "" },
] as const;

export const MINUS_CATEGORIES = [
  { id: "condiments", label: "Condiments", icon: Flame, color: "#D97706" },
  { id: "gulay", label: "Gulay", icon: Leaf, color: "#22A06A" },
  { id: "karne", label: "Karne", icon: ShoppingBasket, color: "#E07A2F" },
  { id: "isda", label: "Isda", icon: Fish, color: "#3B82C4" },
  { id: "seafood", label: "Seafood", icon: Fish, color: "#0EA5A4" },
  { id: "add", label: "Add", icon: CirclePlus, color: "" },
] as const;

export const COLOR_OPTIONS = [
  "#2E7D6B", "#3B82C4", "#E07A2F", "#D97706", "#DC4A4A",
  "#8B5CF6", "#EC4899", "#14B8A6", "#64748B", "#1F2937",
];

export const BUDGET_ICONS = [
  { id: "wallet", icon: Wallet }, { id: "banknote", icon: Banknote }, { id: "coins", icon: Coins }, { id: "piggy", icon: PiggyBank },
  { id: "credit", icon: CreditCard }, { id: "receipt", icon: Receipt }, { id: "cart", icon: ShoppingBasket }, { id: "bag", icon: ShoppingBag },
  { id: "food", icon: Utensils }, { id: "pizza", icon: Pizza }, { id: "coffee", icon: Coffee }, { id: "apple", icon: Apple },
  { id: "fish", icon: Fish }, { id: "leaf", icon: Leaf }, { id: "flame", icon: Flame }, { id: "droplet", icon: Droplet },
  { id: "home", icon: Home }, { id: "car", icon: Car }, { id: "bus", icon: Bus }, { id: "phone", icon: Phone },
  { id: "smartphone", icon: Smartphone }, { id: "wifi", icon: Wifi }, { id: "bulb", icon: Lightbulb }, { id: "wrench", icon: Wrench },
  { id: "pill", icon: Pill }, { id: "school", icon: GraduationCap }, { id: "gift", icon: Gift }, { id: "heart", icon: Heart },
  { id: "target", icon: Target }, { id: "clock", icon: Clock },
];
