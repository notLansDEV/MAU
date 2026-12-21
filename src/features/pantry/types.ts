export type StockStatus = "In Stock" | "Low" | "Out of Stock";
export type StockCategory = "All" | "Fridge" | "Leftover" | "Pantry";
export type StorageLocation = "Fridge" | "Freezer" | "Pantry" | "Left Over" | "Other";

export type StockItem = {
  id: string;
  name: string;
  status: StockStatus;
  count: number;
  unit: string;
  category: Exclude<StockCategory, "All">;
  location: StorageLocation;
  expiry: string;
  image: string;
  amount: number;
  amountUnit: string;
  plannedDish: string;
};

export type PalengkeItem = {
  id: string;
  name: string;
  price: number;
  unit: string;
  quantity: number;
  marketSection: string;
  forDish: string;
  bought: boolean;
};
