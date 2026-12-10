import { Colors, type AppColors } from "@/constants/colors";
import type { StockCategory, StockStatus, StorageLocation } from "./types";

export function getAmountStep(unit: string) {
  switch (unit.toLowerCase()) {
    case "kg":
    case "l":
      return 0.5;
    case "g":
      return 50;
    default:
      return 1;
  }
}

export function getPremadeAmountOptions(unit: string) {
  switch (unit.toLowerCase()) {
    case "kg":
      return [
        { label: "-0.5kg", delta: -0.5 },
        { label: "+1kg", delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
    case "g":
      return [
        { label: "-100g", delta: -100 },
        { label: "+250g", delta: 250 },
        { label: "Used All", delta: null as number | null },
      ];
    case "pcs":
      return [
        { label: "-1pc", delta: -1 },
        { label: "+1pc", delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
    case "pack":
      return [
        { label: "-1pack", delta: -1 },
        { label: "+1pack", delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
    case "bottle":
      return [
        { label: "-1bottle", delta: -1 },
        { label: "+1bottle", delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
    case "cup":
      return [
        { label: "-1cup", delta: -1 },
        { label: "+1cup", delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
    case "l":
      return [
        { label: "-0.5L", delta: -0.5 },
        { label: "+1L", delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
    default:
      return [
        { label: `-1${unit}`, delta: -1 },
        { label: `+1${unit}`, delta: 1 },
        { label: "Used All", delta: null as number | null },
      ];
  }
}

export function statusStyle(status: StockStatus, colors: AppColors = Colors) {
  if (status === "In Stock") return { bg: "#E6F2F2", border: "#BFDCDD", text: colors.primary };
  if (status === "Low") return { bg: "#FFF7ED", border: "#F0DEC8", text: colors.secondary };
  return { bg: "#FEE2E2", border: "#FECACA", text: "#DC2626" };
}

export function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

export function mapStorageToCategory(location: StorageLocation): Exclude<StockCategory, "All"> {
  if (location === "Freezer") return "Fridge";
  if (location === "Left Over") return "Leftover";
  if (location === "Other") return "Pantry";
  return location;
}
