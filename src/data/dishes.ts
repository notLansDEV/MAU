export type Category = "All Ulam" | "Swak P150" | "Pantry Match";
export type DishCategory = "Ulam" | "Swak P150" | "Pantry Match";
export type MealSlot = "Breakfast" | "Lunch" | "Merienda" | "Dinner";

export type Ingredient = {
  id: string;
  name: string;
  amount: string;
  pieces?: string;
  price: number;
  inStock: boolean;
};

export type DishStep = {
  text: string;
  durationMinutes?: number;
};

export type Dish = {
  id: string;
  title: string;
  price: number;
  description: string;
  minutes: number;
  prepMinutes: number;
  servings: number;
  category: DishCategory;
  mealTypes: MealSlot[];
  image: string;
  pantryHave: number;
  pantryTotal: number;
  ingredients: Ingredient[];
  steps: DishStep[];
};

export const CATEGORIES: Category[] = ["All Ulam", "Swak P150", "Pantry Match"];

export const DISHES: Dish[] = [
  {
    id: "1",
    title: "Chicken Adobo",
    price: 180,
    description: "Classic soy-vinegar braised chicken with garlic and peppercorns.",
    minutes: 35,
    prepMinutes: 10,
    servings: 4,
    category: "Ulam",
    mealTypes: ["Breakfast", "Lunch", "Dinner"],
    image:
      "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&q=80",
    pantryHave: 6,
    pantryTotal: 6,
    ingredients: [
      { id: "1-1", name: "Chicken", amount: "1 kg", pieces: "8 pcs", price: 140, inStock: true },
      { id: "1-2", name: "Soy Sauce", amount: "1/2 cup", price: 15, inStock: true },
      { id: "1-3", name: "Vinegar", amount: "1/3 cup", price: 10, inStock: true },
      { id: "1-4", name: "Garlic", amount: "30 g", pieces: "6 cloves", price: 5, inStock: true },
      { id: "1-5", name: "Peppercorns", amount: "5 g", price: 5, inStock: true },
      { id: "1-6", name: "Bay Leaves", amount: "2 g", pieces: "3 pcs", price: 5, inStock: true },
    ],
    steps: [
      { text: "Combine chicken, soy sauce, garlic, peppercorns, and bay leaves in a bowl. Marinate for 10 minutes.", durationMinutes: 10 },
      { text: "Transfer to a pot and simmer over medium heat until the chicken starts to tenderize.", durationMinutes: 15 },
      { text: "Pour in vinegar, let it boil uncovered for a few minutes, then cover and simmer.", durationMinutes: 10 },
      { text: "Reduce sauce until slightly thick, then serve hot with rice.", durationMinutes: 5 },
    ],
  },
  {
    id: "2",
    title: "Ginisang Monggo",
    price: 120,
    description: "Hearty mung bean stew with leafy greens and savory aromatics.",
    minutes: 40,
    prepMinutes: 10,
    servings: 4,
    category: "Swak P150",
    mealTypes: ["Lunch", "Dinner"],
    image:
      "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
    pantryHave: 5,
    pantryTotal: 7,
    ingredients: [
      { id: "2-1", name: "Mung Beans", amount: "250 g", price: 35, inStock: true },
      { id: "2-2", name: "Garlic", amount: "20 g", pieces: "4 cloves", price: 5, inStock: true },
      { id: "2-3", name: "Onion", amount: "80 g", pieces: "1 pc", price: 10, inStock: true },
      { id: "2-4", name: "Tomato", amount: "100 g", pieces: "2 pcs", price: 15, inStock: true },
      { id: "2-5", name: "Malunggay Leaves", amount: "50 g", price: 20, inStock: false },
      { id: "2-6", name: "Pork Bits", amount: "100 g", price: 30, inStock: true },
      { id: "2-7", name: "Fish Sauce", amount: "2 tbsp", price: 5, inStock: false },
    ],
    steps: [
      { text: "Boil mung beans until soft and tender.", durationMinutes: 25 },
      { text: "Saute garlic, onion, and tomato in a pot.", durationMinutes: 5 },
      { text: "Add pork bits and cooked mung beans, then pour in water or broth.", durationMinutes: 8 },
      { text: "Season with fish sauce and add malunggay leaves before serving.", durationMinutes: 2 },
    ],
  },
  {
    id: "3",
    title: "Tokwat Baboy",
    price: 145,
    description: "Crispy tofu and pork bites tossed in a tangy soy-vinegar sauce.",
    minutes: 25,
    prepMinutes: 15,
    servings: 3,
    category: "Pantry Match",
    mealTypes: ["Lunch", "Dinner"],
    image:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
    pantryHave: 6,
    pantryTotal: 6,
    ingredients: [
      { id: "3-1", name: "Tofu", amount: "500 g", pieces: "2 blocks", price: 50, inStock: true },
      { id: "3-2", name: "Pork Belly", amount: "300 g", price: 75, inStock: true },
      { id: "3-3", name: "Soy Sauce", amount: "1/4 cup", price: 8, inStock: true },
      { id: "3-4", name: "Vinegar", amount: "1/4 cup", price: 5, inStock: true },
      { id: "3-5", name: "Onion", amount: "80 g", pieces: "1 pc", price: 5, inStock: true },
      { id: "3-6", name: "Chili", amount: "10 g", pieces: "2 pcs", price: 2, inStock: true },
    ],
    steps: [
      { text: "Fry tofu until golden and crispy, then set aside.", durationMinutes: 10 },
      { text: "Boil and slice pork belly into bite-sized pieces.", durationMinutes: 15 },
      { text: "Mix soy sauce, vinegar, onion, and chili for the dipping sauce.", durationMinutes: 5 },
      { text: "Combine tofu and pork, then serve with sauce.", durationMinutes: 2 },
    ],
  },
  {
    id: "4",
    title: "Pinakbet",
    price: 130,
    description: "Mixed local vegetables simmered in savory shrimp paste.",
    minutes: 30,
    prepMinutes: 15,
    servings: 4,
    category: "Swak P150",
    mealTypes: ["Lunch", "Dinner"],
    image:
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
    pantryHave: 4,
    pantryTotal: 8,
    ingredients: [
      { id: "4-1", name: "Squash", amount: "250 g", price: 20, inStock: true },
      { id: "4-2", name: "Eggplant", amount: "200 g", pieces: "2 pcs", price: 25, inStock: true },
      { id: "4-3", name: "Okra", amount: "100 g", pieces: "8 pcs", price: 15, inStock: false },
      { id: "4-4", name: "Sitaw", amount: "150 g", price: 20, inStock: true },
      { id: "4-5", name: "Ampalaya", amount: "100 g", pieces: "1 pc", price: 20, inStock: false },
      { id: "4-6", name: "Shrimp Paste", amount: "2 tbsp", price: 10, inStock: true },
      { id: "4-7", name: "Pork", amount: "150 g", price: 15, inStock: false },
      { id: "4-8", name: "Tomato", amount: "80 g", pieces: "1 pc", price: 5, inStock: false },
    ],
    steps: [
      { text: "Saute garlic, onion, tomato, and pork in a pot.", durationMinutes: 5 },
      { text: "Add shrimp paste and a small amount of water.", durationMinutes: 2 },
      { text: "Layer in squash, eggplant, sitaw, okra, and ampalaya.", durationMinutes: 3 },
      { text: "Cover and simmer until vegetables are tender but not mushy.", durationMinutes: 12 },
    ],
  },
  {
    id: "5",
    title: "Turon",
    price: 60,
    description: "Crispy banana spring rolls with caramelized sugar.",
    minutes: 10,
    prepMinutes: 10,
    servings: 4,
    category: "Swak P150",
    mealTypes: ["Merienda"],
    image:
      "https://images.unsplash.com/photo-1505253758473-96b7015fcd40?auto=format&fit=crop&w=900&q=80",
    pantryHave: 4,
    pantryTotal: 4,
    ingredients: [
      { id: "5-1", name: "Saba Banana", amount: "400 g", pieces: "4 pcs", price: 30, inStock: true },
      { id: "5-2", name: "Lumpia Wrapper", amount: "200 g", pieces: "8 pcs", price: 20, inStock: true },
      { id: "5-3", name: "Brown Sugar", amount: "50 g", price: 5, inStock: true },
      { id: "5-4", name: "Cooking Oil", amount: "250 ml", price: 5, inStock: true },
    ],
    steps: [
      { text: "Slice bananas and coat with brown sugar.", durationMinutes: 3 },
      { text: "Wrap bananas in lumpia wrappers.", durationMinutes: 5 },
      { text: "Fry until golden and caramelized.", durationMinutes: 8 },
      { text: "Drain excess oil and serve warm.", durationMinutes: 1 },
    ],
  },
];

export function getDishById(id: string) {
  return DISHES.find((dish) => dish.id === id);
}
