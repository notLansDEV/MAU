import { getSetting, setSetting } from "@/db/repo";

export { getSetting, setSetting };

export type ThemeMode = "system" | "light" | "dark";

export type AppSettings = {
  kusinaName: string;
  themeMode: ThemeMode;
  autoRotate: boolean;
  weeklyBudget: number;
  budgetCap: number;
  defaultServings: number;
  budgetAlert: boolean;
  pantryFirst: boolean;
  strictAllergens: boolean;
  allergies: string[];
  customAllergies: string[];
  lowSodium: boolean;
  lowSugar: boolean;
  lowPurine: boolean;
  lowCholesterol: boolean;
  autoDeductPantry: boolean;
  expiryAlerts: boolean;
  autoSyncPalengke: boolean;
  includeCoverPhotos: boolean;
  lastBackupAt: string | null;
  backupSizeMb: number;
  showIngredientWarnings: boolean;
  timerSoundUri: string | null;
  timerSoundName: string | null;
  notificationSoundUri: string | null;
  notificationSoundName: string | null;
  vibrateOnAlert: boolean;
  hasOnboarded: boolean;
  hasSeenSetupPrompt: boolean;
};

export const ALLERGY_OPTIONS = [
  "Peanuts",
  "Tree nuts",
  "Shellfish",
  "Seafood",
  "Eggs",
  "Milk",
  "Gluten",
  "Soy",
  "Pork",
  "Spicy food",
  "Diabetes",
  "Hypertension",
  "High cholesterol",
  "Kidney issues",
] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  kusinaName: "Kusina ni Mau",
  themeMode: "system",
  autoRotate: true,
  weeklyBudget: 2500,
  budgetCap: 150,
  defaultServings: 4,
  budgetAlert: true,
  pantryFirst: true,
  strictAllergens: false,
  allergies: [],
  customAllergies: [],
  lowSodium: false,
  lowSugar: false,
  lowPurine: false,
  lowCholesterol: false,
  autoDeductPantry: true,
  expiryAlerts: true,
  autoSyncPalengke: true,
  includeCoverPhotos: true,
  lastBackupAt: "2026-12-01T08:00:00.000Z",
  backupSizeMb: 18.5,
  showIngredientWarnings: false,
  timerSoundUri: null,
  timerSoundName: null,
  notificationSoundUri: null,
  notificationSoundName: null,
  vibrateOnAlert: true,
  hasOnboarded: false,
  hasSeenSetupPrompt: false,
};

const SETTINGS_KEY = "app.settings";

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await getSetting(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch (error) {
    console.warn("Failed to load settings", error);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings) {
  try {
    await setSetting(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn("Failed to save settings", error);
  }
}
