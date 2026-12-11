export type MarketSection = "Condiments" | "Gulay" | "Karne" | "Isda" | "Seafood";

export type Entry = {
  id: string;
  name: string;
  amount: number;
  section: MarketSection | "Income" | "Gift" | "Other" | string;
  kind: "expense" | "add";
  date?: string;
  month?: string;
  createdAt?: string | number | Date;
};

export type EntryChange = {
  id: string;
  entryId: string;
  date: string;
  time: string;
  was: number;
  now: number;
};

export type DishCost = {
  id: string;
  name: string;
  cost: number;
  image: string;
  day: string;
  servings: number;
};
