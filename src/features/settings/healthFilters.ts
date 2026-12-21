import type { Dish } from "@/data/dishes";
import type { AppSettings } from "./settingsStore";

export type HealthConflictReason =
  | "allergy"
  | "lowSodium"
  | "lowSugar"
  | "lowPurine"
  | "lowCholesterol";

export type HealthConflict = {
  reason: HealthConflictReason;
  label: string;
  matched: string[]; // ingredient/keyword matches
};

const ALLERGY_KEYWORDS: Record<string, string[]> = {
  peanuts: ["peanut", "mani"],
  "tree nuts": ["cashew", "almond", "walnut", "pili", "hazelnut", "nut"],
  shellfish: ["shrimp", "hipon", "crab", "alimango", "mussel", "tahong", "clam", "halaan", "oyster", "talaba", "lobster", "squid", "pusit"],
  seafood: ["fish", "isda", "bangus", "tilapia", "galunggong", "tuna", "shrimp", "hipon", "crab", "alimango", "squid", "pusit", "mussel", "tahong", "dilis", "anchovy", "sardine", "sardinas"],
  eggs: ["egg", "itlog"],
  milk: ["milk", "gatas", "cheese", "butter", "cream", "condensed", "evap"],
  gluten: ["flour", "bread", "pasta", "noodle", "pancit", "soy sauce", "toyo", "breadcrumbs", "breading"],
  soy: ["soy", "toyo", "tofu", "tokwa", "edamame", "miso", "soy sauce"],
  pork: ["pork", "baboy", "liempo", "ham", "bacon", "tocino", "longganisa", "chicharon", "lechon"],
  "spicy food": ["chili", "sili", "chilli", "pepper", "spicy", "labuyo", "bicol express"],
};

function normalize(s: string) {
  return s.toLowerCase().trim();
}

function dishHaystack(dish: Dish) {
  const ingredientNames = dish.ingredients.map((i) => i.name).join(" ");
  return normalize(`${dish.title} ${dish.description} ${ingredientNames}`);
}

function ingredientHaystacks(dish: Dish) {
  return dish.ingredients.map((i) => ({ name: i.name, hay: normalize(i.name) }));
}

function includesKeyword(hay: string, keyword: string) {
  // word-boundary-ish match to avoid silly partials (e.g. "egg" in "veggie" is rare but be safe)
  const k = normalize(keyword);
  if (!k) return false;
  // simple contains is fine for ingredient names in this app
  return hay.includes(k);
}

function unique<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function matchKeywords(hay: string, keywords: string[]): string[] {
  return unique(keywords.filter((k) => includesKeyword(hay, k)));
}

export function getAllergyConflicts(dish: Dish, allergies: string[]): HealthConflict[] {
  if (!allergies || allergies.length === 0) return [];
  const hay = dishHaystack(dish);
  const conflicts: HealthConflict[] = [];

  for (const allergy of allergies) {
    const key = normalize(allergy);
    const keywords = ALLERGY_KEYWORDS[key] ?? [key];
    const matched = matchKeywords(hay, keywords);
    if (matched.length > 0) {
      conflicts.push({ reason: "allergy", label: `Contains ${allergy}`, matched });
    }
  }
  return conflicts;
}

const LOW_SODIUM_KEYWORDS = [
  "soy sauce", "toyo", "fish sauce", "patis", "bagoong", "salt", "asin",
  "broth cube", "bouillon", "cube", "instant noodle", "noodles", "ramen",
  "canned", "spam", "corned beef", "hotdog", "tocino", "longganisa",
  "tuyo", "daing", "dried fish", "salted", "chorizo",
];

const LOW_SUGAR_KEYWORDS = [
  "sugar", "asukal", "condensed", "syrup", "honey", "brown sugar",
  "sweetened", "jam", "jelly", "candy", "caramel", "chocolate",
  "softdrink", "soda", "ice cream", "cake", "dessert", "leche flan",
];

const LOW_PURINE_KEYWORDS = [
  "liver", "atay", "kidney", "bopis", "heart", "gizzard", "balunbalunan",
  "innards", "laman loob", "isaw", "sardines", "sardinas", "anchovy",
  "dilis", "bagoong", "mackerel", "scallop", "mussel", "tahong",
  "bulalo", "bone marrow", "brain", "sweetbread",
];

const LOW_CHOLESTEROL_KEYWORDS = [
  "pork belly", "liempo", "lechon", "chicharon", "crispy pata", "pata",
  "butter", "cream", "lard", "mantika", "fatty", "innards", "laman loob",
  "brain", "egg yolk", "chicken skin", "balat",
];

function getHealthConflicts(dish: Dish, settings: Pick<AppSettings, "lowSodium" | "lowSugar" | "lowPurine" | "lowCholesterol">): HealthConflict[] {
  const hay = dishHaystack(dish);
  const conflicts: HealthConflict[] = [];

  if (settings.lowSodium) {
    const matched = matchKeywords(hay, LOW_SODIUM_KEYWORDS);
    if (matched.length > 0) conflicts.push({ reason: "lowSodium", label: "High sodium", matched });
  }
  if (settings.lowSugar) {
    const matched = matchKeywords(hay, LOW_SUGAR_KEYWORDS);
    if (matched.length > 0) conflicts.push({ reason: "lowSugar", label: "High sugar", matched });
  }
  if (settings.lowPurine) {
    const matched = matchKeywords(hay, LOW_PURINE_KEYWORDS);
    if (matched.length > 0) conflicts.push({ reason: "lowPurine", label: "High purine", matched });
  }
  if (settings.lowCholesterol) {
    const matched = matchKeywords(hay, LOW_CHOLESTEROL_KEYWORDS);
    if (matched.length > 0) conflicts.push({ reason: "lowCholesterol", label: "High cholesterol", matched });
  }

  return conflicts;
}

export function getDishHealthConflicts(
  dish: Dish,
  settings: Pick<
    AppSettings,
    "allergies" | "lowSodium" | "lowSugar" | "lowPurine" | "lowCholesterol"
  >
): HealthConflict[] {
  return [
    ...getAllergyConflicts(dish, settings.allergies ?? []),
    ...getHealthConflicts(dish, settings),
  ];
}

export function isDishExcludedByHealth(
  dish: Dish,
  settings: Pick<
    AppSettings,
    "allergies" | "lowSodium" | "lowSugar" | "lowPurine" | "lowCholesterol" | "strictAllergens"
  >
): boolean {
  const conflicts = getDishHealthConflicts(dish, settings);
  if (conflicts.length === 0) return false;

  // Health-condition toggles (the 4) are explicit user preferences: treat as hard filters when enabled.
  const hasHealthConflict = conflicts.some((c) => c.reason !== "allergy");
  const hasAllergyConflict = conflicts.some((c) => c.reason === "allergy");

  if (hasHealthConflict) return true;
  if (hasAllergyConflict && settings.strictAllergens) return true;
  return false;
}

export function getFlaggedIngredientNames(
  dish: Dish,
  settings: Pick<
    AppSettings,
    "allergies" | "lowSodium" | "lowSugar" | "lowPurine" | "lowCholesterol" | "showIngredientWarnings"
  >
): Set<string> {
  if (!settings.showIngredientWarnings) return new Set();
  const haystacks = ingredientHaystacks(dish);
  const flagged = new Set<string>();

  const allergyKeywords = (settings.allergies ?? []).flatMap((a) => {
    const key = normalize(a);
    return ALLERGY_KEYWORDS[key] ?? [key];
  });

  const healthKeywords = [
    ...(settings.lowSodium ? LOW_SODIUM_KEYWORDS : []),
    ...(settings.lowSugar ? LOW_SUGAR_KEYWORDS : []),
    ...(settings.lowPurine ? LOW_PURINE_KEYWORDS : []),
    ...(settings.lowCholesterol ? LOW_CHOLESTEROL_KEYWORDS : []),
  ];

  const allKeywords = [...allergyKeywords, ...healthKeywords].map(normalize);
  for (const ing of haystacks) {
    if (allKeywords.some((k) => includesKeyword(ing.hay, k))) {
      flagged.add(normalize(ing.name));
    }
  }
  return flagged;
}

export function formatConflictSummary(conflicts: HealthConflict[]): string {
  const labels = unique(conflicts.map((c) => c.label));
  return labels.join(" · ");
}
